"""타임머신 — 미래를 못 보는지, 다음 봉 시가에 체결하는지, 게임·장부와 안 섞이는지."""
from __future__ import annotations

from datetime import date

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from marketlens.alerts import store as alerts
from marketlens.api import factory as factory_api
from marketlens.api.app import app
from marketlens.factory import game
from marketlens.factory import timemachine as tm
from marketlens.positions import store as positions

TODAY = date(2024, 2, 1)


def bars(first: str, n: int, step: float = 1.0) -> pd.DataFrame:
    """저장소 약속대로 현지 날짜를 UTC 자정으로 찍은 일봉. 시가 = 종가 − 0.5."""
    days = pd.date_range(first, periods=n, freq="D", tz="UTC")
    close = [100.0 + i * step for i in range(n)]
    return pd.DataFrame({"ts": [int(d.timestamp() * 1000) for d in days], "open": [c - 0.5 for c in close],
                         "high": close, "low": close, "close": close,
                         "volume": 1.0, "closed": True})


@pytest.fixture(autouse=True)
def _isolated(tmp_path, monkeypatch):
    monkeypatch.setattr(alerts, "FOLDER", tmp_path)
    monkeypatch.setattr(tm, "today_kst", lambda: TODAY)
    factory_api._hist.clear()


def test_the_clock_day_is_the_last_thing_you_see():
    frame = bars("2024-01-01", 31)
    q = tm.quote(frame, "2024-01-10", 30)
    assert q["asOf"] == "2024-01-10" and q["price"] == 109.0 and q["prevClose"] == 108.0


def test_shaking_the_future_does_not_change_the_past():
    frame = bars("2024-01-01", 31)
    shaken = frame.copy()
    after = tm.days_of(shaken) > "2024-01-10"
    shaken.loc[after, ["open", "close"]] *= 3
    assert tm.quote(frame, "2024-01-10", 30) == tm.quote(shaken, "2024-01-10", 30)


def test_orders_fill_at_the_next_open_not_the_close_you_saw():
    s = tm.start("2024-01-10", TODAY)
    tm.order(s, "yahoo", "AAPL", "buy", 10)
    assert not s.wallet.holdings                      # 접수만 — 아직 안 샀다
    done = tm.step(s, {("yahoo", "AAPL"): bars("2024-01-01", 31)}, 1, TODAY)
    assert s.clock == "2024-01-11" and not s.pending
    assert done[0]["at"] == "2024-01-11" and done[0]["price"] == 109.5   # 1/11 시가
    assert s.wallet.find("yahoo", "AAPL").shares == 10


def test_no_bar_in_between_means_the_order_waits():
    # 1/13·1/14 가 주말인 주식처럼 봉을 빼 둔다.
    frame = bars("2024-01-01", 31)
    frame = frame[~tm.days_of(frame).isin(["2024-01-13", "2024-01-14"])]
    s = tm.start("2024-01-12", TODAY)
    tm.order(s, "toss_kr", "005930", "buy", 1)
    tm.step(s, {("toss_kr", "005930"): frame}, 1, TODAY)
    assert s.pending and not s.wallet.holdings
    done = tm.step(s, {("toss_kr", "005930"): frame}, 2, TODAY)
    assert done[0]["at"] == "2024-01-15"


def test_refused_fills_are_reported_not_swallowed():
    s = tm.start("2024-01-10", TODAY)
    tm.order(s, "upbit", "KRW-BTC", "buy", 1_000_000)   # 현금보다 훨씬 많이
    done = tm.step(s, {("upbit", "KRW-BTC"): bars("2024-01-01", 31)}, 1, TODAY)
    assert "현금이 모자란다" in done[0]["refused"] and not s.pending


def test_cannot_sell_more_than_held_counting_queued_sells():
    s = tm.start("2024-01-10", TODAY)
    s.wallet.holdings.append(game.Holding("yahoo", "AAPL", 5, 100))
    tm.order(s, "yahoo", "AAPL", "sell", 3)
    with pytest.raises(tm.TimeError, match="가진 것보다"):
        tm.order(s, "yahoo", "AAPL", "sell", 3)


@pytest.mark.parametrize("day", ["2024-02-01", "2016-01-01", "어제"])
def test_start_refuses_today_too_old_and_nonsense(day):
    with pytest.raises(tm.TimeError):
        tm.start(day, TODAY)


def test_the_clock_never_passes_yesterday():
    s = tm.start("2024-01-25", TODAY)
    tm.step(s, {}, 31, TODAY)
    assert s.clock == "2024-01-31"
    with pytest.raises(tm.TimeError, match="어제까지"):
        tm.step(s, {}, 1, TODAY)


class FakeProvider:
    class info:
        market = "us"

    def __init__(self, frame):
        self.frame = frame

    async def history(self, symbol, timeframe, limit):
        return self.frame


def test_api_round_trip_keeps_the_game_and_the_ledger_untouched(monkeypatch):
    frame = bars("2024-01-01", 31)
    monkeypatch.setattr(factory_api, "get_provider", lambda key: FakeProvider(frame))
    client = TestClient(app)
    assert client.get("/api/factory/tm").json()["active"] is False

    v = client.post("/api/factory/tm/start", json={"date": "2024-01-10"}).json()
    assert v["clock"] == "2024-01-10" and v["shop"] == []

    q = client.get("/api/factory/tm/quotes?items=yahoo:AAPL").json()["quotes"][0]
    assert q["price"] == 109.0 and len(q["spark"]) == 10    # 1/1~1/10 만 — 뒤는 안 나간다

    r = client.post("/api/factory/tm/order",
                    json={"provider": "yahoo", "symbol": "AAPL", "side": "buy", "shares": 2, "price": 1})
    assert r.status_code == 200 and len(r.json()["wallet"]["pending"]) == 1

    r = client.post("/api/factory/tm/step", json={"days": 5}).json()
    assert r["done"][0]["price"] == 109.5 and r["wallet"]["clock"] == "2024-01-15"
    assert r["wallet"]["holdings"][0]["shares"] == 2

    assert not game.path().exists() and not positions.path().exists()
    assert client.post("/api/factory/tm/stop").json()["active"] is False
    assert not tm.path().exists()


def test_benchmark_starts_from_the_same_open_the_player_could_buy():
    frame = bars("2024-01-01", 31)
    # 1/10 출발 → 1/11 시가 109.5 에 사서 1/20 종가 119 까지.
    assert tm.benchmark_growth(frame, "2024-01-10", "2024-01-20") == pytest.approx((119 / 109.5 - 1) * 100)
    assert tm.benchmark_growth(frame, "2024-01-10", "2024-01-10") is None   # 아직 하루도 안 갔다


def test_benchmark_never_reads_past_the_clock():
    frame = bars("2024-01-01", 31)
    shaken = frame.copy()
    shaken.loc[tm.days_of(shaken) > "2024-01-20", ["open", "close"]] *= 3
    assert tm.benchmark_growth(frame, "2024-01-10", "2024-01-20") == \
        tm.benchmark_growth(shaken, "2024-01-10", "2024-01-20")


def test_stopping_records_the_trip_and_the_record_survives(monkeypatch):
    frame = bars("2024-01-01", 31)
    monkeypatch.setattr(factory_api, "get_provider", lambda key: FakeProvider(frame))
    client = TestClient(app)
    # 시계만 돌린 판은 남기지 않는다
    client.post("/api/factory/tm/start", json={"date": "2024-01-05"})
    client.post("/api/factory/tm/step", json={"days": 3})
    assert client.post("/api/factory/tm/stop").json()["history"] == []

    client.post("/api/factory/tm/start", json={"date": "2024-01-10"})
    client.post("/api/factory/tm/order", json={"provider": "yahoo", "symbol": "AAPL", "side": "buy", "shares": 2})
    client.post("/api/factory/tm/step", json={"days": 10})
    trip = client.post("/api/factory/tm/stop").json()["history"][0]
    assert trip["origin"] == "2024-01-10" and trip["clock"] == "2024-01-20" and trip["days"] == 10
    assert trip["trades"] == 1 and list(trip["byCurrency"]) == ["USD"]
    usd = trip["byCurrency"]["USD"]
    assert usd["name"] == "S&P 500" and usd["benchmark"] == pytest.approx((119 / 109.5 - 1) * 100)

    # 게임 '처음부터' 는 여행 기록을 안 건드린다
    client.post("/api/factory/reset")
    assert len(client.get("/api/factory/tm").json()["history"]) == 1


def test_queued_buys_hold_cash_so_you_cannot_overorder():
    s = tm.start("2024-01-10", TODAY)
    prices = {("yahoo", "AAPL"): 100.0}
    tm.order(s, "yahoo", "AAPL", "buy", 40, prices)            # $4,002 묶임
    assert tm.reserved(s, prices)["USD"] == pytest.approx(4000 * (1 + game.FEE))
    with pytest.raises(tm.TimeError, match="현금이 모자란다"):
        tm.order(s, "yahoo", "AAPL", "buy", 40, prices)        # 7,000 − 4,002 < 4,002
    tm.order(s, "yahoo", "AAPL", "buy", 29, prices)            # 남은 몫 안이면 받는다
    assert tm.reserved(s, prices)["KRW"] == 0


def test_an_unclosed_bar_is_never_shown_filled_or_compared():
    """새벽의 미국 일봉처럼 날짜는 지났는데 아직 안 닫힌 봉."""
    frame = bars("2024-01-01", 31)
    frame.loc[tm.days_of(frame) == "2024-01-11", "closed"] = False
    assert tm.quote(frame, "2024-01-11", 30)["asOf"] == "2024-01-10"
    s = tm.start("2024-01-10", TODAY)
    tm.order(s, "yahoo", "AAPL", "buy", 1)
    done = tm.step(s, {("yahoo", "AAPL"): frame}, 1, TODAY)
    assert done == [] and s.pending                       # 1/11 봉이 안 닫혔으니 기다린다
    assert tm.benchmark_growth(frame, "2024-01-10", "2024-01-11") is None

