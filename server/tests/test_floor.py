"""물류센터 바닥 — 체결·호가·상하한가·유의사항을 레인 모습으로 옮기는 규칙(`factory/floor.py`)."""
from __future__ import annotations

import asyncio

from marketlens.factory import floor
from marketlens.providers import toss


def trade(sec, price, vol):
    return {"price": str(price), "volume": str(vol), "timestamp": f"2026-12-14T10:00:{sec:02d}+09:00"}


NOW = 1_797_210_030_000   # 2026-12-14 10:00:30 KST


def test_tick_rule_side_and_size_are_estimates_from_real_trades():
    rows = [trade(5, 101, 30), trade(4, 101, 1), trade(3, 100, 1), trade(2, 100, 1), trade(1, 99, 1)]   # 최신부터 온다
    ticks = floor.ticks_of(rows)
    assert [t["price"] for t in ticks] == [99, 100, 100, 101, 101], "오래된 것부터"
    assert [t["side"] for t in ticks] == ["flat", "up", "up", "up", "up"], "같은 값이면 바로 앞 방향을 잇는다"
    assert ticks[-1]["size"] == 2 and ticks[0]["size"] == 0, "중앙값의 3배 넘는 체결은 큰 상자"


def test_order_book_becomes_truck_queues():
    q = floor.queues_of({"bids": [{"price": "100", "volume": "300"}], "asks": [{"price": "101", "volume": "100"}]})
    assert q["inQueue"] == 3 and q["outQueue"] == 1, "매수 잔량이 두텁면 입고 쪽 줄이 길다"
    assert floor.queues_of({})["inQueue"] == 0


def test_near_price_limit():
    lim = {"upperLimitPrice": "130000", "lowerLimitPrice": "70000"}
    assert floor.near_of(129_500, lim) == "upper"
    assert floor.near_of(70_400, lim) == "lower"
    assert floor.near_of(100_000, lim) is None
    assert floor.near_of(100, {"upperLimitPrice": None, "lowerLimitPrice": None}) is None, "미국은 가격제한이 없다"


def run_lane(monkeypatch, phase, rows, warns=(), fail=()):
    async def ok(value):
        return value

    def maybe(name, value):
        async def f(*a, **k):
            if name in fail:
                raise RuntimeError("막힘")
            return value
        return f
    monkeypatch.setattr(toss, "trades", maybe("trades", rows))
    monkeypatch.setattr(toss, "orderbook", maybe("book", {"bids": [], "asks": []}))
    monkeypatch.setattr(toss, "price_limits", maybe("limits", {"upperLimitPrice": None, "lowerLimitPrice": None}))
    monkeypatch.setattr(toss, "warnings", maybe("warnings", list(warns)))
    floor._cache.clear()
    return asyncio.run(floor.lane("005930", phase, NOW))


def test_after_market_only_lanes_that_actually_trade_keep_moving(monkeypatch):
    """사용자: "장 마감하면 마감해도 운영되는 건 움직이고 아닌 것들은 멈추고" — 목록이 아니라 최근 체결로 정한다."""
    fresh = [trade(20, 100, 1)]
    stale = [{"price": "100", "volume": "1", "timestamp": "2026-12-14T09:40:00+09:00"}]
    assert run_lane(monkeypatch, "after", fresh)["active"] is True
    assert run_lane(monkeypatch, "after", stale)["active"] is False, "20분 전 체결뿐이면 멈춘다"
    assert run_lane(monkeypatch, "regular", [])["active"] is True, "정규장은 체결이 잠깐 없어도 가동"
    assert run_lane(monkeypatch, "closed", fresh)["active"] is False
    assert run_lane(monkeypatch, "open_auction", fresh)["auction"] is True


def test_vi_is_an_emergency_stop_and_unknown_warning_codes_are_kept(monkeypatch):
    got = run_lane(monkeypatch, "regular", [], warns=[{"warningType": "VI_DYNAMIC"}, {"warningType": "OVERHEATED"},
                                                       {"warningType": "SOMETHING_NEW"}])
    assert got["vi"] is True
    assert got["warnings"] == [{"code": "OVERHEATED", "name": "단기과열"}, {"code": "SOMETHING_NEW", "name": None}]


def test_one_failed_feed_leaves_an_error_not_a_silent_gap(monkeypatch):
    got = run_lane(monkeypatch, "regular", [trade(20, 100, 1)], fail=("book",))
    assert got["queues"] is None and "book" in got["errors"]
    assert got["ticks"], "다른 것은 그대로 온다"
