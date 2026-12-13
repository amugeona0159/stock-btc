"""방치형 공장 — 들고 있는 동안 부품을 만드는 규칙을 고정한다(`factory/idle.py`, 설계 `docs/PLAN-IDLE.md`)."""
from __future__ import annotations

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from marketlens.alerts import store as alerts
from marketlens.api import factory as factory_api
from marketlens.api.app import app
from marketlens.factory import game, idle

NOW = int(pd.Timestamp("2026-12-10 12:00", tz="UTC").timestamp() * 1000)   # 목요일 — 코인만 쓰는 시험엔 상관없다
H = 3_600_000


def bars5(end_ms=NOW, n=400, vol=100.0, busy_from=None, busy_vol=400.0, forming=False):
    """`end_ms` 에서 끝나는 확정 5분봉 n개. `busy_from` 뒤로는 거래량이 `busy_vol`."""
    ts = end_ms - (n - np.arange(n)) * 300_000
    price = np.full(n, 100.0)
    volume = np.full(n, vol)
    if busy_from is not None:
        volume[ts >= busy_from] = busy_vol
    df = pd.DataFrame({"ts": ts, "open": price, "high": price * 1.001, "low": price * 0.999,
                       "close": price, "volume": volume, "closed": True})
    if forming:
        extra = df.iloc[[-1]].copy()
        extra["ts"] += 300_000
        extra["volume"] = 1e9
        extra["closed"] = False
        df = pd.concat([df, extra], ignore_index=True)
    return df


def test_a_week_makes_the_same_for_coins_and_stocks():
    """코인은 주 7일 24시간, 주식은 주 5일 6.5시간 — 한 주 생산이 같아야 한다."""
    assert idle.week_minutes("crypto") == 7 * 24 * 60
    assert idle.week_minutes("kr") == 5 * 390
    assert idle.rate("crypto") * idle.week_minutes("crypto") == pytest.approx(idle.rate("kr") * idle.week_minutes("kr"))


def test_busy_hours_make_more_parts():
    quiet = idle.produce(bars5(), NOW - 4 * H, NOW, "crypto")
    busy = idle.produce(bars5(busy_from=NOW - 2 * H), NOW - 4 * H, NOW, "crypto")
    assert busy["parts"] > quiet["parts"] > 0
    assert busy["busiest"]["workers"] > quiet["busiest"]["workers"]
    assert quiet["minutes"] == 4 * 60


def test_the_forming_bar_is_not_counted():
    a = idle.produce(bars5(), NOW - 2 * H, NOW + 300_000, "crypto")
    b = idle.produce(bars5(forming=True), NOW - 2 * H, NOW + 300_000, "crypto")
    assert a["parts"] == b["parts"]


def test_shut_hours_make_nothing():
    """주식 봉이 장 밖(야후 장외 등)에 있어도 셔터가 내려가 있던 때라 세지 않는다."""
    sunday = int(pd.Timestamp("2026-12-13 12:00", tz="UTC").timestamp() * 1000)
    made = idle.produce(bars5(end_ms=sunday), sunday - 4 * H, sunday, "kr")
    assert made["parts"] == 0 and made["minutes"] == 0


def test_dust_lines_make_only_their_share():
    assert idle.dust(10_000_000 * 0.01, 10_000_000) == 1.0
    assert idle.dust(10_000_000 * 0.5, 10_000_000) == 1.0          # 크게 건다고 더 주지 않는다
    assert idle.dust(10_000_000 * 0.001, 10_000_000) == pytest.approx(0.1)
    full = idle.produce(bars5(), NOW - H, NOW, "crypto", 1.0)["parts"]
    tenth = idle.produce(bars5(), NOW - H, NOW, "crypto", 0.1)["parts"]
    assert tenth == pytest.approx(full * 0.1)


def test_the_store_caps_time_away():
    start, end, dropped = idle.window(NOW - 10 * H, NOW, 0)
    assert end - start == idle.STORE_HOURS[0] * H
    assert dropped == (10 - idle.STORE_HOURS[0]) * 60
    assert idle.window(None, NOW, 0) == (NOW, NOW, 0)            # 처음은 소급하지 않는다


def test_store_upgrade_spends_parts():
    w = game.Wallet(parts=10)
    with pytest.raises(game.TradeError):
        game.upgrade_store(w)
    w.parts = idle.STORE_COST[0] + 5
    assert game.upgrade_store(w)["hours"] == idle.STORE_HOURS[1]
    assert w.parts == pytest.approx(5) and w.store == 1


@pytest.fixture
def api(monkeypatch, tmp_path):
    monkeypatch.setattr(alerts, "FOLDER", tmp_path)
    monkeypatch.setattr(factory_api, "_idle_bars", {})
    clock = {"now": NOW}
    monkeypatch.setattr(factory_api, "_now_ms", lambda: clock["now"])
    calls = {"5m": 0}

    class Fake:
        class info:
            market = "crypto"

        async def history(self, symbol, timeframe, limit):
            calls[timeframe] = calls.get(timeframe, 0) + 1
            return bars5(end_ms=clock["now"], n=limit)

    monkeypatch.setattr(factory_api, "get_provider", lambda key: Fake())
    monkeypatch.setattr(factory_api, "_standing", _fake_standing)
    return TestClient(app), clock, calls


async def _fake_standing(wallet):
    return {"grade": 1, "growth": 0.0, "step": 5.0, "max": 10, "byCurrency": {}}


def _seed(avg: float, settled_h_ago: float, shares=1.0):
    w = game.Wallet()
    w.holdings.append(game.Holding("upbit", "KRW-XRP", shares, avg, settled=int(NOW - settled_h_ago * H)))
    game.save(w)


def test_settle_counts_once(api):
    client, clock, _ = api
    _seed(avg=1_000_000, settled_h_ago=2)
    first = client.post("/api/factory/settle").json()
    assert first["gained"] > 0
    again = client.post("/api/factory/settle").json()
    assert again["gained"] == 0                                    # 같은 시간을 두 번 세지 않는다
    clock["now"] += H
    # 묵은 봉(캐시)으로는 새 시간을 셀 수 없다 — 0 이지만 정산 끝도 안 옮긴다(잃지 않고 다음에 센다).
    stale = client.post("/api/factory/settle").json()
    assert stale["gained"] == 0
    factory_api._idle_bars.clear()
    later = client.post("/api/factory/settle").json()
    assert later["gained"] == pytest.approx(first["gained"] / 2, rel=0.05)
    assert game.load().parts == pytest.approx(first["gained"] + later["gained"])


def test_parts_do_not_care_about_profit(api):
    """평단이 달라도(=손익이 달라도) 같은 시간 들고 있었으면 같은 부품."""
    client, _, _ = api
    _seed(avg=500_000, settled_h_ago=3)
    cheap = client.post("/api/factory/settle").json()["gained"]
    _seed(avg=5_000_000, settled_h_ago=3)
    dear = client.post("/api/factory/settle").json()["gained"]
    assert cheap == pytest.approx(dear) and cheap > 0


def test_settle_report_says_what_was_dropped(api):
    client, _, _ = api
    _seed(avg=1_000_000, settled_h_ago=9)
    body = client.post("/api/factory/settle").json()
    line = body["lines"][0]
    assert line["dropped"] == (9 - idle.STORE_HOURS[0]) * 60
    assert body["capHours"] == idle.STORE_HOURS[0]
    assert line["minutes"] == idle.STORE_HOURS[0] * 60


def test_perks_spend_parts_and_touch_nothing_else():
    w = game.Wallet(parts=game.PERKS[0]["cost"] - 1)
    with pytest.raises(game.TradeError):
        game.buy_perk(w, "helmets")
    w.parts += 1
    cash, grade_input = dict(w.cash), game.decor_value(w)
    game.buy_perk(w, "helmets")
    assert w.parts == pytest.approx(0) and w.perks == ["helmets"]
    # 보이는 것만 바뀐다 — 현금·꾸미기 가치(등급 입력)·장부가 그대로
    assert w.cash == cash and game.decor_value(w) == grade_input and w.log == []
    with pytest.raises(game.TradeError):
        game.buy_perk(w, "helmets")                     # 두 번은 못 산다
    with pytest.raises(game.TradeError):
        game.buy_perk(w, "nope")


def test_perk_endpoint_keeps_the_purchase(api):
    client, _, _ = api
    w = game.load()
    w.parts = 1000
    game.save(w)
    body = client.post("/api/factory/perk", json={"id": "lamps"}).json()["wallet"]
    assert next(p for p in body["perks"] if p["id"] == "lamps")["owned"]
    assert body["parts"] == pytest.approx(1000 - 200)
    assert game.load().perks == ["lamps"]
    assert client.post("/api/factory/perk", json={"id": "lamps"}).status_code == 400
