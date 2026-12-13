"""살아있는 공장(목표 4) — 1분봉을 공장 모습으로 옮기는 규칙을 고정한다(`factory/pulse.py`)."""
from __future__ import annotations

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from marketlens.alerts import store as alerts
from marketlens.api import factory as factory_api
from marketlens.api.app import app
from marketlens.factory import pulse


def bars(n=120, vol=100.0, recent_vol=None, where=0.5, jump=0.0, noise=0.0005, seed=1, forming_vol=None):
    """1분봉 n개. 끝 15개는 `recent_vol` 거래량, 종가가 봉 안 `where`(0=저가, 1=고가)에서 닫힌다.
    `jump` 는 끝 15분 동안 오른 합(%)."""
    rng = np.random.default_rng(seed)
    price = 100.0 * np.exp(np.cumsum(rng.normal(0, noise, n)))
    if jump:
        price[-15:] *= np.linspace(1 + jump / 100 / 15, 1 + jump / 100, 15)
    high, low = price * 1.001, price * 0.999
    close = low + (high - low) * where
    volume = np.full(n, vol)
    if recent_vol is not None:
        volume[-15:] = recent_vol
    ts = 1_700_000_000_000 + np.arange(n) * 60_000
    df = pd.DataFrame({"ts": ts, "open": price, "high": high, "low": low, "close": close,
                       "volume": volume, "closed": True})
    if forming_vol is not None:                       # 진행 중인 봉 하나
        extra = df.iloc[[-1]].copy()
        extra["ts"] += 60_000
        extra["volume"] = forming_vol
        extra["closed"] = False
        df = pd.concat([df, extra], ignore_index=True)
    return df


def test_closed_market_is_a_shut_factory():
    p = pulse.pulse(None, is_open=False)
    assert p["workers"] == 0 and p["level"] == 0 and p["open"] is False


@pytest.mark.parametrize("rvol,workers", [(0.3, 1), (0.7, 2), (1.0, 3), (2.0, 4), (6.0, 5)])
def test_volume_multiple_sets_the_crew(rvol, workers):
    p = pulse.pulse(bars(recent_vol=100.0 * rvol), is_open=True)
    assert p["rvol"] == pytest.approx(rvol)
    assert p["workers"] == workers


def test_buyers_in_a_hurry_bring_trucks_in_and_sellers_ship_out():
    up = pulse.pulse(bars(where=0.9), is_open=True)
    down = pulse.pulse(bars(where=0.1), is_open=True)
    even = pulse.pulse(bars(where=0.5), is_open=True)
    assert up["flow"] == "in" and up["buyShare"] == pytest.approx(0.9)
    assert down["flow"] == "out" and down["buyShare"] == pytest.approx(0.1)
    assert even["flow"] == "even"
    # 추정이라는 사실이 화면까지 간다
    assert up["estimate"] is True


def test_forming_bar_is_left_out():
    # 진행 중인 봉의 거래량은 덜 찼다 — 넣으면 매분 첫 몇 초마다 공장이 한산해진다.
    quiet = pulse.pulse(bars(forming_vol=0.0), is_open=True)
    assert quiet["rvol"] == pytest.approx(1.0)


def test_sudden_move_lights_the_alarm_with_a_sentence():
    calm = pulse.pulse(bars(), is_open=True)
    jump = pulse.pulse(bars(jump=3.0), is_open=True)
    assert calm["alarm"] is False and not [e for e in calm["events"] if e["kind"] == "move"]
    assert jump["alarm"] is True
    move = next(e for e in jump["events"] if e["kind"] == "move")
    assert "15분 사이 +" in move["title"] and "배" in move["note"]


def test_volume_spike_is_an_event():
    p = pulse.pulse(bars(recent_vol=600.0), is_open=True)
    spike = next(e for e in p["events"] if e["kind"] == "volume")
    assert "평소의 6.0배" in spike["title"]


def test_words_never_command():
    # 알림과 같은 규칙 — 일어난 일만 말한다. 사라·팔아라 금지.
    p = pulse.pulse(bars(recent_vol=600.0, jump=3.0), is_open=True)
    text = " ".join(e["title"] + e["note"] for e in p["events"])
    for word in ("사세요", "파세요", "사라", "팔아라", "매수하", "매도하"):
        assert word not in text


def test_pulse_api_caches_each_symbol(monkeypatch, tmp_path):
    monkeypatch.setattr(alerts, "FOLDER", tmp_path)
    monkeypatch.setattr(factory_api, "_pulse", {})
    monkeypatch.setattr(factory_api, "_daily", {})
    calls = {"1m": 0, "1d": 0}

    class Fake:
        class info:
            market = "crypto"

        async def history(self, symbol, timeframe, limit):
            calls[timeframe] += 1
            return bars(recent_vol=300.0) if timeframe == "1m" else bars(n=150)

    monkeypatch.setattr(factory_api, "get_provider", lambda key: Fake())
    client = TestClient(app)
    first = client.get("/api/factory/pulse", params={"items": "upbit:KRW-BTC"}).json()["pulse"][0]
    client.get("/api/factory/pulse", params={"items": "upbit:KRW-BTC"})
    assert calls["1m"] == 1, "같은 종목은 30초에 한 번만 받는다"
    assert first["open"] is True and first["workers"] == 5 and first["symbol"] == "KRW-BTC"


def test_pulse_api_skips_minutes_when_market_is_shut(monkeypatch, tmp_path):
    monkeypatch.setattr(alerts, "FOLDER", tmp_path)
    monkeypatch.setattr(factory_api, "_pulse", {})
    monkeypatch.setattr(factory_api, "_daily", {})
    # 일요일 — 국내 장 닫힘
    monkeypatch.setattr(factory_api, "_now_ms", lambda: int(pd.Timestamp("2026-12-13 12:00+09:00").timestamp() * 1000))
    calls = {"1m": 0, "1d": 0}

    class Fake:
        class info:
            market = "kr"

        async def history(self, symbol, timeframe, limit):
            calls[timeframe] += 1
            return bars(n=150)

    monkeypatch.setattr(factory_api, "get_provider", lambda key: Fake())
    row = TestClient(app).get("/api/factory/pulse", params={"items": "toss_kr:005930"}).json()["pulse"][0]
    assert row["open"] is False and row["workers"] == 0 and row["nextOpen"]
    assert calls["1m"] == 0, "닫힌 장은 새 1분봉이 없다 — 받지 않는다"


def test_replay_frames_are_the_pulse_of_each_minute():
    """다시 보기의 분마다 값 = 그 분까지만 잘라 잰 pulse — 미래를 안 본다."""
    df = bars(n=200, recent_vol=400.0)
    r = pulse.replay(df, "crypto")
    assert r["session"] == "recent" and len(r["frames"]) == 200
    last = r["frames"][-1]
    assert last["workers"] == pulse.pulse(df, True)["workers"]
    mid = r["frames"][150]
    assert mid["workers"] == pulse.pulse(df.iloc[:151], True)["workers"]


def test_replay_of_stocks_keeps_only_the_regular_session():
    """토스는 장외 봉도 준다 — 셔터가 내려가 있던 때라 다시 틀지 않는다. 마지막 정규장 하루만."""
    start = int(pd.Timestamp("2026-12-11 08:00", tz="Asia/Seoul").timestamp() * 1000)   # 금요일 08:00(장 전)
    df = bars(n=600)
    df["ts"] = start + np.arange(600) * 60_000                                      # 08:00 ~ 17:59
    r = pulse.replay(df, "kr")
    first = pd.Timestamp(r["frames"][0]["at"], unit="ms", tz="UTC").tz_convert("Asia/Seoul")
    last = pd.Timestamp(r["frames"][-1]["at"], unit="ms", tz="UTC").tz_convert("Asia/Seoul")
    assert (first.hour, first.minute) == (9, 0) and (last.hour, last.minute) == (15, 29)
    assert len(r["frames"]) == 390
