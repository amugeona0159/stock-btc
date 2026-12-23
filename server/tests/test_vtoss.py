"""가상 토스(29단계, `sandbox/vtoss.py`) — 우리 서버의 **실제 주문 코드**(확인표 → 확인 → 토스 HTTP)를 가상 토스에 그대로 물려 끝까지 돌린다.

`test_order.py` 는 토스 함수를 갈아 끼워 우리 쪽 판단을 잰다. 여기는 HTTP 까지 진짜라 **보낸 몸통을 토스 모양으로 받아 주는 쪽**이 있다 —
정정이 새 번호를 주고, 지정가가 시세에 닿아 체결되고, 조건주문이 발동해 주문이 되고, 토스의 거절이 사람 말로 돌아오는지까지.
실제 토스로 나가는 검사는 없다(가상 토스 주소가 아니면 이 파일의 클라이언트가 바로 실패한다).
"""
from __future__ import annotations

import asyncio
import json
import re
from pathlib import Path

import httpx
import pytest

from marketlens.factory import conditional as cond
from marketlens.factory import account, desk, floor, order
from marketlens.providers import toss
from marketlens.sandbox import vtoss

FAR = "2026-12-22"


@pytest.fixture
def virtual(monkeypatch):
    monkeypatch.setenv("TOSS_VIRTUAL", "http://vtoss")
    vtoss.book = vtoss.Book()
    vtoss.CLOCK["mode"] = "open"
    floor._cache.clear()
    order._tickets.clear()
    monkeypatch.setattr(order, "_log", lambda row: None)
    monkeypatch.setattr(cond, "_today", lambda: __import__("datetime").date(2026, 12, 15))
    # 고정 시계지만 부를 때마다 1ms 씩 흐른다 — 한 순간에 멈춰 두면 매수·매도 체결 시각이 같아 순서가 뒤집힌다(실제 토스는 시각이 다르다).
    import datetime as _dt
    import itertools
    tick = itertools.count()
    monkeypatch.setattr(vtoss, "now", lambda: _dt.datetime(2026, 12, 15, 10, 0, tzinfo=vtoss.KST) + _dt.timedelta(milliseconds=next(tick)))
    seen: list[str] = []

    def conn():
        async def hook(req):
            assert req.url.host == "vtoss", f"가상 토스 밖으로 나가려 했다: {req.url}"
            seen.append(f"{req.method} {req.url.path}")
        http = httpx.AsyncClient(transport=httpx.ASGITransport(app=vtoss.app), event_hooks={"request": [hook]})
        return http, asyncio.Semaphore(4)

    async def tok():
        return "virtual-token"
    monkeypatch.setattr(toss.client, "_conn", conn)
    monkeypatch.setattr(toss.client, "token", tok)
    return seen


def run(coro):
    return asyncio.run(coro)


async def _fresh_view():
    floor._cache.clear()
    return await desk.view(1)


def test_virtual_switch_changes_address_keys_and_token_file(monkeypatch):
    monkeypatch.delenv("TOSS_VIRTUAL", raising=False)
    assert toss._rest() == toss.REST and toss.client._cache_path().name == "toss_token.json"
    monkeypatch.setenv("TOSS_CLIENT_ID", "real-id")
    monkeypatch.setenv("TOSS_VIRTUAL", "http://127.0.0.1:8100/")
    assert toss._rest() == "http://127.0.0.1:8100"
    assert toss.client.client_id == "virtual" and toss.client.client_secret == "virtual"     # 실제 키를 가상 토스로 보내지 않는다
    assert toss.client._cache_path().name == "toss_token.virtual.json"                   # 실제 토큰 파일을 지우지도, 덮지도 않는다
    assert order.LOG.name == "orders.jsonl"


def test_setup_cannot_touch_real_env_while_virtual(monkeypatch):
    from fastapi import HTTPException

    from marketlens.api import setup
    monkeypatch.setenv("TOSS_VIRTUAL", "http://vtoss")
    with pytest.raises(HTTPException) as e:
        setup._not_virtual()
    assert e.value.status_code == 409


def test_limit_order_lifecycle_through_http(virtual):
    seen = virtual
    r = run(order.preview("toss_kr", "005930", "buy", "limit", quantity="2", price="71000"))
    assert r["ok"], r["problems"]
    done = run(order.confirm(r["ticket"]))
    assert done["ok"] and "POST /api/v1/orders" in seen
    rows = run(_fresh_view())["orders"]
    assert len(rows) == 1 and rows[0]["side"] == "buy" and rows[0]["price"] == 71000 and rows[0]["ref"] == done["ref"]
    assert "orderId" not in json.dumps(rows)                                          # 번호는 화면으로 안 간다

    m = run(order.preview_modify(done["ref"], "limit", price="71500"))
    assert m["ok"], m["problems"]
    moved = run(order.confirm(m["ticket"]))
    assert moved["ok"] and moved["ref"] != done["ref"]                               # 토스는 정정에 새 번호를 준다
    rows = run(_fresh_view())["orders"]
    assert [x["price"] for x in rows] == [71500]
    with pytest.raises(order.OrderProblem):                                            # 정정된 옛 주문은 더 못 고른다
        run(order.preview_cancel(done["ref"]))

    c = run(order.preview_cancel(rows[0]["ref"]))
    assert run(order.confirm(c["ticket"]))["ok"]
    assert run(_fresh_view())["orders"] == []
    assert vtoss.book.holdings["005930"]["qty"] == 100                                 # 체결 없이 끝났다


def test_marketable_orders_fill_and_move_holdings_and_cash(virtual):
    cash0 = vtoss.book.cash["KRW"]
    r = run(order.preview("toss_kr", "005930", "buy", "market", quantity="3"))
    assert run(order.confirm(r["ticket"]))["ok"]
    assert vtoss.book.holdings["005930"]["qty"] == 103
    assert vtoss.book.cash["KRW"] == cash0 - 3 * 72000 - int(3 * 72000 * 0.00015)
    # 위에 건 매도는 시세가 닿을 때 체결된다
    r = run(order.preview("toss_kr", "005930", "sell", "limit", quantity="5", price="73000"))
    assert run(order.confirm(r["ticket"]))["ok"]
    assert run(_fresh_view())["orders"][0]["side"] == "sell"
    assert run(desk.sellable(1, "005930")) == 98                                         # 걸린 매도는 판매 가능에서 빠진다
    run(vtoss.set_price(_req({"symbol": "005930", "price": "73000"})))
    assert run(_fresh_view())["orders"] == [] and vtoss.book.holdings["005930"]["qty"] == 98


def test_oco_triggers_one_leg_and_cancels_the_other(virtual):
    r = run(cond.preview("toss_kr", "005930", "OCO", "limit", "4", FAR,
                         {"side": "sell", "trigger": "80000", "price": "80000"}, {"side": "sell", "trigger": "65000", "price": "64900"}))
    assert r["ok"], r["problems"]
    done = run(order.confirm(r["ticket"]))
    assert done["ok"]
    conds = run(_fresh_view())["conditional"]
    assert len(conds) == 1 and conds[0]["ref"] == done["ref"] and conds[0]["type"] == "OCO"
    run(vtoss.set_price(_req({"symbol": "005930", "price": "80000"})))
    c = next(iter(vtoss.book.conds.values()))
    assert c["status"] == "COMPLETED" and c["first"]["status"] == "COMPLETED" and c["second"]["status"] == "CANCELED"
    assert run(_fresh_view())["conditional"] == [] and vtoss.book.holdings["005930"]["qty"] == 96


def test_conditional_modify_gives_new_number_and_cancel_is_delete(virtual):
    seen = virtual
    r = run(cond.preview("toss_kr", "005930", "SINGLE", "limit", "1", FAR, {"side": "sell", "trigger": "90000", "price": "90000"}))
    ref = run(order.confirm(r["ticket"]))["ref"]
    m = run(cond.preview_modify(ref, "SINGLE", "limit", "1", FAR, {"side": "sell", "trigger": "91000", "price": "91000"}))
    assert m["ok"], m["problems"]
    new_ref = run(order.confirm(m["ticket"]))["ref"]
    rows = run(_fresh_view())["conditional"]
    assert [x["ref"] for x in rows] == [new_ref] and rows[0]["legs"][0]["trigger"] == 91000
    c = run(cond.preview_cancel(new_ref))
    assert run(order.confirm(c["ticket"]))["ok"] and any(s.startswith("DELETE /api/v1/conditional-orders/") for s in seen)
    assert run(_fresh_view())["conditional"] == []


def test_oto_sells_only_after_the_buy_fills(virtual):
    r = run(cond.preview("toss_kr", "005930", "OTO", "limit", "1", FAR,
                         {"side": "buy", "trigger": "70000", "price": "70000"}, {"side": "sell", "trigger": "75000", "price": "75000"}))
    assert run(order.confirm(r["ticket"]))["ok"]
    c = next(iter(vtoss.book.conds.values()))
    run(vtoss.set_price(_req({"symbol": "005930", "price": "75000"})))     # 사기 전에 판매 감시가를 지나도 아무 일 없다
    assert c["second"]["status"] == "HOLDING" and vtoss.book.holdings["005930"]["qty"] == 100
    run(vtoss.set_price(_req({"symbol": "005930", "price": "70000"})))
    assert c["first"]["status"] == "COMPLETED" and c["second"]["status"] == "WATCHING" and vtoss.book.holdings["005930"]["qty"] == 101
    run(vtoss.set_price(_req({"symbol": "005930", "price": "75000"})))
    assert c["status"] == "COMPLETED" and vtoss.book.holdings["005930"]["qty"] == 100


def test_a_fill_refreshes_realized_without_waiting_ten_minutes(virtual):
    """거래내역은 10분 묵힘이다 — 체결(보유 수량 바뀜)을 보면 다시 읽어 실현수익·들임 딱지가 바로 맞는다(29단계)."""
    before = run(account.view())
    assert before["income"]["realized"] == {}
    r = run(order.preview("toss_kr", "005930", "buy", "market", quantity="3"))
    assert run(order.confirm(r["ticket"]))["ok"]
    run(vtoss.set_price(_req({"symbol": "005930", "price": "74000"})))
    r = run(order.preview("toss_kr", "005930", "sell", "market", quantity="3"))
    assert run(order.confirm(r["ticket"]))["ok"]
    floor._cache.pop(("account-hold", "1"), None)          # 보유 20초 묵힘만 넘긴 셈 — 거래내역 10분 묵힘은 그대로 둔다
    after = run(account.view())
    fee_buy, fee_sell, tax = 32, 33, 444                    # 0.015% · 0.015% · 가상 매도세 0.20%(원 단위 버림)
    assert after["income"]["realized"]["KRW"] == pytest.approx((74000 * 3 - fee_sell - tax) - (72000 * 3 + fee_buy), abs=1)
    assert after["activity"]["005930"]["bought"] == 3 and after["activity"]["005930"]["sold"] == 3


def test_toss_refusal_comes_back_as_plain_words(virtual):
    # 시장가는 현금 모자람을 '참고' 로만 적는다(체결 값을 모른다) — 그러면 토스가 거절하고, 그 말이 사람 말로 돌아와야 한다.
    r = run(order.preview("toss_kr", "005930", "buy", "market", quantity="80"))
    assert r["ok"], r["problems"]
    out = run(order.confirm(r["ticket"]))
    assert not out["ok"] and "매수 가능 금액" in out["message"] and "insufficient" not in out["message"]
    assert vtoss.book.holdings["005930"]["qty"] == 100 and run(_fresh_view())["orders"] == []


def test_virtual_toss_checks_ticks_on_its_own():
    """가상 토스의 호가 표는 우리 서버 표와 따로 적었다 — 둘이 같은 답을 내는지(하나가 틀리면 다른 쪽이 잡는다)."""
    from decimal import Decimal
    for p in (1999, 2000, 4995, 5000, 19990, 20000, 49950, 50000, 199900, 200000, 499500, 500000, 812000):
        assert vtoss.kr_tick(Decimal(p), "STOCK") == order.tick_of("kr", Decimal(p), "STOCK"), p
    assert vtoss.kr_tick(Decimal(35000), "ETF") == order.tick_of("kr", Decimal(35000), "ETF")


def test_examples_are_the_spec_and_name_only_well_known_us_stocks():
    raw = Path(vtoss.__file__).with_name("toss_examples.json").read_text(encoding="utf-8")
    body = json.loads(raw)
    assert len(body["examples"]) >= 40 and "POST /api/v1/orders" in body["examples"]
    assert set(re.findall(r'"symbol": "([A-Z][A-Z.]*)"', raw)) <= {"AAPL", "NVDA", "MSFT", "KOSPI", "KOSDAQ"}


def test_market_calendar_puts_now_in_regular_session(virtual):
    from marketlens.factory import sessions
    body = run(vtoss.calendar("KR"))
    reg = body["result"]["today"]["integrated"]["regularMarket"]
    assert reg["startTime"].startswith("2026-12-15T09:00") and body["result"]["today"]["date"] == "2026-12-15"
    assert sessions is not None


class _Req:
    def __init__(self, body):
        self._body = body

    async def json(self):
        return self._body


def _req(body):
    return _Req(body)


def test_clock_closed_puts_both_markets_in_a_gap(virtual, monkeypatch):
    """「닫힘」 시계(30단계 마무리) — 두 시장 모두 장 밖이고, 가상일 때는 장 운영 정보를 묵히지 않아 시계를 바꾸면 바로 보인다."""
    import importlib
    from marketlens.factory import sessions
    real = importlib.reload(sessions)           # conftest 가 끊어 둔 달력을 이 검사에서만 가상 토스로 잇는다
    monkeypatch.setattr(real, "_bodies", {})
    at = int(vtoss.now().timestamp() * 1000)

    async def go():
        first = await real.phase("kr", at)
        vtoss.CLOCK["mode"] = "closed"
        return first, await real.phase("kr", at), await real.phase("us", at)
    opened, kr, us = run(go())
    assert (opened["phase"], opened["source"]) == ("regular", "toss")
    assert (kr["phase"], kr["source"]) == ("closed", "toss")
    assert (us["phase"], us["source"]) == ("closed", "toss")


def test_clock_at_walks_a_day_of_phases(virtual, monkeypatch):
    """`at:HH:MM` 시계(지시 21-3) — 예시 시간표의 그 시각에 선다. 국내 장중·장 마감 뒤, 미국 정규장(한국 밤)이 그 시각대로 나온다."""
    import importlib
    from marketlens.factory import sessions
    real = importlib.reload(sessions)
    monkeypatch.setattr(real, "_bodies", {})
    at = int(vtoss.now().timestamp() * 1000)

    async def go(mode, market):
        vtoss.CLOCK["mode"] = mode
        real._bodies.clear()
        return (await real.phase(market, at))["phase"]
    try:
        assert run(go("at:10:00", "kr")) == "regular"
        assert run(go("at:07:00", "kr")) == "closed"
        assert run(go("at:00:30", "us")) == "regular"
        bad = run(vtoss.set_clock(_req({"mode": "at:25:00"})))
        assert getattr(bad, "status_code", 200) == 400
    finally:
        vtoss.CLOCK["mode"] = "open"


def test_warnings_handle_clears_vi_for_one_symbol_only(virtual):
    """유의사항 손잡이(39단계 뒤) — 명세 예시는 늘 「단기과열 + VI」라 라인이 선다. 끈 종목만 빈 목록이고, 기본·다른 종목·다시 켠 뒤는 예시 그대로."""
    async def go():
        before = await toss.warnings("005930")
        await vtoss.set_warnings(_req({"symbol": "005930", "on": False}))
        off, other = await toss.warnings("005930"), await toss.warnings("AAPL")
        await vtoss.set_warnings(_req({"symbol": "005930", "on": True}))
        return before, off, other, await toss.warnings("005930")
    before, off, other, back = run(go())
    assert any(w["warningType"].startswith("VI") for w in before) and off == [] and other == before and back == before
    run(vtoss.set_warnings(_req({"symbol": "005930", "on": False})))
    run(vtoss.reset())
    assert not vtoss.CALM


def test_fault_knob_auth_gives_401(virtual, monkeypatch):
    """지시 17-5: 가상 토스 고장 손잡이 — 열쇠 틀림(auth)이면 토스 API 가 401. (계좌 칸의 말은 test_account 가 본다.)"""
    vtoss.FAULT.update(mode="auth", delay=0)
    try:
        async def go():
            http = httpx.AsyncClient(transport=httpx.ASGITransport(app=vtoss.app))
            res = await http.get("http://vtoss/api/v1/accounts")
            await http.aclose()
            return res.status_code
        assert run(go()) == 401
    finally:
        vtoss.FAULT.update(mode="none", delay=0)


def test_stock_list_is_per_market(virtual):
    """지시 19-3 하루 써 보기: 미국 시장 목록에 삼성전자가 섞여 「미국주식 · 005930 삼성전자 NASDAQ」이 떴다.
    전체 종목은 그 시장 것만 — 국내 시장 둘이 같은 종목을 두 번 주지도 않는다(종목 찾기 같은 key 경고)."""
    async def go():
        http = httpx.AsyncClient(transport=httpx.ASGITransport(app=vtoss.app))
        out = {}
        for m in ("KOSPI", "KOSDAQ", "NASDAQ", "NYSE", "AMEX"):
            res = await http.get("http://vtoss/api/v1/stocks/all", params={"market": m, "status": "ACTIVE"})
            out[m] = [r["symbol"] for r in res.json()["result"]]
        await http.aclose()
        return out
    got = run(go())
    assert "005930" in got["KOSPI"] and "005930" not in got["NASDAQ"] + got["KOSDAQ"]
    assert got["NASDAQ"] == ["AAPL"] and not got["NYSE"] and not got["AMEX"]
