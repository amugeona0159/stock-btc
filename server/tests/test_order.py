"""실제 주문(27단계, `factory/order.py`) — 토스는 전부 가짜로 끼운다. 실제 토스에 쓰는 검사를 만들지 말 것.

지키는 것: 확인표에 적힌 그대로만 나간다 · 확인표는 한 번만 · 1억 원 이상은 표시가 있어야 · 막히는 것은 확인표를 안 준다 ·
새 주문에는 늘 멱등 키 · 정정·취소는 다시 보내지 않는다 · 토스 오류는 사람 말로(토스 문의 번호 같이).
"""
from __future__ import annotations

import asyncio
from decimal import Decimal

import httpx
import pytest

from marketlens.factory import account, desk, floor, order, sessions
from marketlens.providers import toss


def run(coro):
    return asyncio.run(coro)


@pytest.fixture(autouse=True)
def fake_toss(monkeypatch):
    """보통의 국내 종목 하나(KR 테스트 종목 "111110", 주식, 오늘 상한 130,000·하한 70,000, 현금 ₩1,000,000, 판매 가능 10주)."""
    floor._cache.clear()
    order._tickets.clear()
    sent: list[tuple] = []
    state = {"orders": [], "cash": {"KRW": 1_000_000.0, "USD": 500.0}, "sellable": 10.0, "stype": "STOCK",
             "limits": {"upperLimitPrice": "130000", "lowerLimitPrice": "70000"}, "last": "100000", "warn": [], "phase": "regular",
             "fx": "1400", "fail": None, "conds": []}

    async def seq():
        return 7

    async def raw_get(path, params=None):
        # 종목 정보는 **토스 원문 모양**으로 주고 진짜 `toss.stock_info` 를 거친다 — 가짜 함수가 지어낸 키(securityType)를
        # 넣어 주다가, 진짜 함수가 그 키를 버려 국내 호가 단위 검사가 꺼져 있던 것을 못 잡았다(실계좌 확인표에서 찾음).
        assert path == "/api/v1/stocks", f"끼우지 않은 토스 읽기: {path}"
        return {"result": [{"symbol": s, "name": "테스트전자" if s[0].isdigit() else "TEST", "securityType": state["stype"],
                            "status": "ACTIVE", "market": "KOSPI" if s[0].isdigit() else "NASDAQ"} for s in params["symbols"].split(",")]}

    async def trades(symbol, count=50):
        return [{"price": state["last"] if symbol[0].isdigit() else "12.34", "volume": "1", "timestamp": "2026-12-15T10:00:00+09:00"}]

    async def price_limits(symbol):
        return state["limits"]

    async def warnings(symbol):
        return state["warn"]

    async def view(s):
        return {"orders": desk.orders_of(state["orders"]), "conditional": desk.conditional_of(state["conds"]), "cash": None, "fees": None, "closed": []}

    async def commissions(s):
        return [{"marketCountry": "KR", "commissionRate": "0.00015"}, {"marketCountry": "US", "commissionRate": "0.001"}]

    async def fx(base="USD", quote="KRW"):
        return {"rate": state["fx"]}

    async def phase(market, now_ms):
        return {"phase": state["phase"], "until": None, "next": {"phase": "regular", "at": 1_800_000_000_000}, "source": "toss"}

    async def buying_power(s, cur):
        return state["cash"][cur]

    async def sellable(s, symbol):
        return state["sellable"]

    async def create(s, body):
        sent.append(("create", s, body))
        if state["fail"]:
            raise state["fail"]
        return {"orderId": "TOSS-ORDER-1", "clientOrderId": body.get("clientOrderId")}

    async def modify(s, oid, body):
        sent.append(("modify", s, oid, body))
        return {"orderId": "TOSS-ORDER-2"}

    async def cancel(s, oid):
        sent.append(("cancel", s, oid))
        return {"orderId": "TOSS-ORDER-3"}

    async def ccreate(s, body):
        sent.append(("ccreate", s, body))
        return {"conditionalOrderId": "TOSS-COND-1", "clientOrderId": body.get("clientOrderId")}

    async def cmodify(s, cid, body):
        sent.append(("cmodify", s, cid, body))
        return {"conditionalOrderId": "TOSS-COND-2"}

    async def ccancel(s, cid):
        sent.append(("ccancel", s, cid))
        return {"conditionalOrderId": cid}

    monkeypatch.setattr(toss, "create_conditional", ccreate)
    monkeypatch.setattr(toss, "modify_conditional", cmodify)
    monkeypatch.setattr(toss, "cancel_conditional", ccancel)
    monkeypatch.setattr(account, "_seq", seq)
    monkeypatch.setattr(toss.client, "get", raw_get)
    monkeypatch.setattr(toss, "trades", trades)
    monkeypatch.setattr(toss, "price_limits", price_limits)
    monkeypatch.setattr(toss, "warnings", warnings)
    monkeypatch.setattr(toss, "commissions", commissions)
    monkeypatch.setattr(toss, "exchange_rate", fx)
    monkeypatch.setattr(toss, "buying_power", buying_power)
    monkeypatch.setattr(toss, "create_order", create)
    monkeypatch.setattr(toss, "modify_order", modify)
    monkeypatch.setattr(toss, "cancel_order", cancel)
    monkeypatch.setattr(desk, "view", view)
    monkeypatch.setattr(desk, "sellable", sellable)
    monkeypatch.setattr(sessions, "phase", phase)
    monkeypatch.setattr(order, "_log", lambda row: None)     # 실제 alerts/orders.jsonl 을 건드리지 않는다
    return state, sent


def test_tick_table():
    t = lambda p, st="STOCK", m="kr": order.tick_of(m, Decimal(p), st)
    assert [t(1999), t(2000), t(4999), t(5000), t(19990), t(20000), t(49950), t(50000), t(199900), t(200000), t(499500), t(500000)] == \
        [1, 5, 5, 10, 10, 50, 50, 100, 100, 500, 500, 1000]
    assert t(1999, "ETF") == 1 and t(35000, "ETF") == 5 and t(35000, "ETN") == 5
    assert t(35000, None) is None                                # 모르는 유형은 토스에 맡긴다
    assert t("12.34", None, "us") == Decimal("0.01") and t("0.5", None, "us") == Decimal("0.0001")
    assert order.nearest(Decimal(50150), Decimal(100)) == (Decimal(50100), Decimal(50200))


def test_buy_limit_preview_gives_ticket_with_exact_body(fake_toss):
    state, sent = fake_toss
    r = run(order.preview("toss_kr", "111110", "buy", "limit", quantity="3", price="99000"))
    assert r["ok"] and r["ticket"] and not r["problems"] and not r["highValue"]
    s = r["summary"]
    assert s["what"] == "테스트전자 3주 지정가 ₩99,000 매수"
    assert s["estimate"]["gross"] == 297000 and s["estimate"]["fee"] == pytest.approx(44.55) and s["estimate"]["total"] == pytest.approx(297044.55)
    t = order._tickets[r["ticket"]]
    assert t["body"]["symbol"] == "111110" and t["body"]["side"] == "BUY" and t["body"]["orderType"] == "LIMIT"
    assert t["body"]["quantity"] == "3" and t["body"]["price"] == "99000"
    assert t["body"]["clientOrderId"].startswith("ml-") and len(t["body"]["clientOrderId"]) <= 36
    assert sent == []                                            # 확인표만으로는 아무것도 안 나간다


def test_confirm_sends_ticket_once_and_gives_ref(fake_toss):
    state, sent = fake_toss
    r = run(order.preview("toss_kr", "111110", "buy", "limit", quantity="3", price="99000"))
    body = dict(order._tickets[r["ticket"]]["body"])
    done = run(order.confirm(r["ticket"]))
    assert done["ok"] and "토스에 주문을 넣었어요" in done["message"] and done["ref"] and done["ref"] != "TOSS-ORDER-1"
    assert sent == [("create", 7, body)]                         # 확인표 그대로
    assert desk.order_id_of(done["ref"]) == "TOSS-ORDER-1"
    # 두 번 눌러도 주문은 하나 — 그리고 「2분이 지났어요」가 아니라 이미 썼다고 말한다(지시 17-3)
    with pytest.raises(order.OrderProblem, match="이미 썼어요"):
        run(order.confirm(r["ticket"]))
    assert len(sent) == 1


def test_expired_ticket_is_refused(fake_toss, monkeypatch):
    state, sent = fake_toss
    r = run(order.preview("toss_kr", "111110", "buy", "limit", quantity="1", price="99000"))
    order._tickets[r["ticket"]]["expires"] = 0
    with pytest.raises(order.OrderProblem, match="지났어요"):
        run(order.confirm(r["ticket"]))
    assert sent == []


def test_blocking_problems_give_no_ticket(fake_toss):
    state, sent = fake_toss
    r = run(order.preview("toss_kr", "111110", "buy", "limit", quantity="1", price="50150"))
    assert not r["ok"] and "ticket" not in r and any("호가 단위(₩100)" in p and "₩50,100 · ₩50,200" in p for p in r["problems"])
    r = run(order.preview("toss_kr", "111110", "buy", "limit", quantity="1", price="140000"))
    assert any("상한가 ₩130,000" in p for p in r["problems"])
    r = run(order.preview("toss_kr", "111110", "sell", "limit", quantity="11", price="100000"))
    assert any("판매 가능 수량 10주" in p for p in r["problems"])
    r = run(order.preview("toss_kr", "111110", "buy", "limit", quantity="1.5", price="100000"))
    assert any("소수점 수량" in p for p in r["problems"])
    state["orders"] = [{"orderId": "X", "symbol": "111110", "side": "SELL", "orderType": "LIMIT", "price": "120000", "quantity": "1",
                        "status": "PENDING", "orderedAt": "2026-12-15T09:00:00+09:00"}]
    r = run(order.preview("toss_kr", "111110", "buy", "limit", quantity="1", price="100000"))
    assert any("매도 체결 대기 주문" in p for p in r["problems"])
    assert sent == []


def test_wrong_shapes_are_refused_before_asking(fake_toss):
    for args in [("binance", "BTCUSDT", "buy", "market"), ("toss_kr", "AAPL", "buy", "market"), ("toss_kr", "111110", "hold", "market"),
                 ("toss_kr", "111110", "buy", "loc")]:
        with pytest.raises(order.OrderProblem):
            run(order.preview(*args, quantity="1", price="100000" if args[3] == "loc" else None))
    with pytest.raises(order.OrderProblem, match="미국 주식 시장가"):
        run(order.preview("toss_kr", "111110", "buy", "market", amount="100"))
    with pytest.raises(order.OrderProblem, match="하나만"):
        run(order.preview("toss_us", "TEST", "buy", "market", quantity="1", amount="100"))
    with pytest.raises(order.OrderProblem, match="가격"):
        run(order.preview("toss_kr", "111110", "buy", "limit", quantity="1"))


def test_market_order_carries_no_price_and_us_amount_order(fake_toss):
    r = run(order.preview("toss_kr", "111110", "buy", "market", quantity="2", price="100000"))
    body = order._tickets[r["ticket"]]["body"]
    assert "price" not in body and body["orderType"] == "MARKET"
    assert r["summary"]["estimate"]["gross"] == 200000                        # 지금 값(마지막 체결)으로 어림
    assert any("상한가" in n for n in r["notes"])                              # 시장가 매수는 상한가로 잡아 둘 수 있다
    r = run(order.preview("toss_us", "TEST", "buy", "market", amount="25.50"))
    body = order._tickets[r["ticket"]]["body"]
    assert body["orderAmount"] == "25.5" and "quantity" not in body
    r = run(order.preview("toss_us", "TEST", "sell", "market", quantity="0.25"))
    assert r["ok"] and order._tickets[r["ticket"]]["body"]["quantity"] == "0.25"   # 미국 시장가 매도만 소수점
    r = run(order.preview("toss_us", "TEST", "buy", "loc", quantity="1", price="12.30"))
    assert order._tickets[r["ticket"]]["body"]["timeInForce"] == "CLS"


def test_high_value_needs_mark_and_30억_is_blocked(fake_toss):
    state, sent = fake_toss
    state["cash"]["KRW"] = 5e9
    state["sellable"] = 1e9
    r = run(order.preview("toss_kr", "111110", "buy", "limit", quantity="1000", price="100000"))   # 1억 + 수수료
    assert r["ok"] and r["highValue"]
    with pytest.raises(order.OrderProblem, match="1억"):
        run(order.confirm(r["ticket"]))
    assert sent == []
    run(order.confirm(r["ticket"], high_ok=True))                  # 표시가 빠졌을 때 확인표는 살아 있다
    assert sent[-1][2]["confirmHighValueOrder"] is True
    r = run(order.preview("toss_kr", "111110", "buy", "limit", quantity="30000", price="100000"))
    assert not r["ok"] and any("30억" in p for p in r["problems"])
    # 달러 주문은 환율로 원화를 재서 1억을 본다
    state["cash"]["USD"] = 1e9
    r = run(order.preview("toss_us", "TEST", "buy", "limit", quantity="6000", price="12.34"))   # $74k ≈ ₩1.04억
    assert r["highValue"]


def test_notes_do_not_block(fake_toss):
    state, sent = fake_toss
    state["phase"] = "closed"
    state["warn"] = [{"warningType": "INVESTMENT_WARNING"}]
    state["cash"]["KRW"] = 1000.0
    r = run(order.preview("toss_kr", "111110", "buy", "market", quantity="1"))
    assert r["ok"] and r["ticket"]
    assert any("장이 닫힌" in n for n in r["notes"]) and "투자경고 종목이에요" in r["notes"] and any("매수 가능 금액" in n for n in r["notes"])
    # 국내 지정가는 원화가 곧 한도 — 모자라면 확인표를 안 준다
    r = run(order.preview("toss_kr", "111110", "buy", "limit", quantity="1", price="100000"))
    assert not r["ok"] and "ticket" not in r and any("매수 가능 금액" in p for p in r["problems"])
    assert not any(w in " ".join(r["notes"] + r["problems"]) for w in ("사세요", "파세요"))


def test_toss_refusal_becomes_plain_words_with_request_id(fake_toss):
    state, sent = fake_toss
    state["fail"] = toss.TossOrderError(400, "invalid-request", "주문 가격이 호가 단위에 맞지 않습니다.",
                                        {"field": "price", "tickSize": "100", "nearestPrices": ["50100", "50200"]}, "req-123")
    r = run(order.preview("toss_kr", "111110", "buy", "limit", quantity="1", price="99000"))
    out = run(order.confirm(r["ticket"]))
    assert not out["ok"] and out["message"] == "가격이 호가 단위(100)에 안 맞아요 — 가까운 값 50100 · 50200 (토스 문의 번호 req-123)"
    e = toss.TossOrderError(422, "order-hours-closed", "", {"retryAfterAt": "2026-01-02T09:00:00+09:00"}, "")
    assert order.words_of(e) == "지금은 토스가 이 주문을 받는 시간이 아니에요 (다시 되는 때 1/2 09:00)"
    assert order.words_of(toss.TossOrderError(422, "some-new-code", "토스가 쓴 말", None)) == "토스가 쓴 말"   # 모르는 코드
    assert order.words_of(toss.TossOrderError(429, "429", "", None)).startswith("토스 주문 호출 한도")


def test_cancel_and_modify_find_order_by_ref_only(fake_toss):
    state, sent = fake_toss
    state["orders"] = [{"orderId": "TOSS-OPEN-9", "symbol": "111110", "side": "BUY", "orderType": "LIMIT", "price": "99000", "quantity": "5",
                        "execution": {"filledQuantity": "2"}, "status": "PARTIAL_FILLED", "orderedAt": "2026-12-15T09:00:00+09:00"}]
    ref = run(desk.view(7))["orders"][0]["ref"]
    assert ref and "TOSS" not in ref
    c = run(order.preview_cancel(ref))
    assert "남은 3주" in c["summary"]["what"] and any("체결된 2주" in n for n in c["notes"])
    run(order.confirm(c["ticket"]))
    assert sent[-1] == ("cancel", 7, "TOSS-OPEN-9")
    m = run(order.preview_modify(ref, "limit", price="98000"))
    assert m["ok"] and order._tickets[m["ticket"]]["body"] == {"orderType": "LIMIT", "quantity": "3", "price": "98000"}
    m = run(order.preview_modify(ref, "limit", price="98000", quantity="4"))
    assert not m["ok"] and any("남은 수량 3주" in p for p in m["problems"])
    with pytest.raises(order.OrderProblem):
        run(order.preview_cancel("nope"))


def test_us_modify_is_price_only_and_busy_orders_are_left_alone(fake_toss):
    state, sent = fake_toss
    state["orders"] = [{"orderId": "US-1", "symbol": "TEST", "side": "BUY", "orderType": "LIMIT", "price": "12.00", "quantity": "2",
                        "status": "PENDING", "orderedAt": "2026-12-15T09:00:00+09:00", "currency": "USD"},
                       {"orderId": "KR-2", "symbol": "111110", "side": "BUY", "orderType": "LIMIT", "price": "99000", "quantity": "1",
                        "status": "PENDING_CANCEL", "orderedAt": "2026-12-15T09:00:00+09:00"}]
    us_ref, busy_ref = [o["ref"] for o in run(desk.view(7))["orders"]]
    m = run(order.preview_modify(us_ref, "market"))
    assert not m["ok"] and any("시장가로는" in p for p in m["problems"])
    assert run(order.preview_modify(us_ref, "limit", price="11.50"))["ok"]
    for fn in (lambda: order.preview_cancel(busy_ref), lambda: order.preview_modify(busy_ref, "limit", price="98000")):
        with pytest.raises(order.OrderProblem, match="처리하는 중"):
            run(fn())
    assert not sent


def test_unknown_outcome_never_says_try_again(fake_toss, monkeypatch):
    """보낸 뒤 결과를 모르면(이상한 예외·5xx) '다시 된다' 가 아니라 '목록부터 본다' — 같은 주문이 두 번 나가지 않게."""
    state, sent = fake_toss
    r = run(order.preview("toss_kr", "111110", "buy", "limit", quantity="1", price="99000"))

    async def boom(s, body):
        raise RuntimeError("본문이 깨졌다")
    monkeypatch.setattr(toss, "create_order", boom)
    done = run(order.confirm(r["ticket"]))
    assert not done["ok"] and "목록을 먼저 봐요" in done["message"] and "다시 돼요" not in done["message"]
    assert "들어갔는지" in order.words_of(toss.TossOrderError(502, "502", "", None))
    assert run(_client_with(lambda req: httpx.Response(200, content=b"<html>")).send("/api/v1/orders", {}, {}, retry_safe=False)) == {}


def _client_with(handler):
    c = toss.TossClient()

    async def tok():
        return "T"
    c.token = tok
    http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    c._conn = lambda: (http, asyncio.Semaphore(4))
    return c


def test_send_retries_only_when_safe(monkeypatch):
    monkeypatch.setattr(toss, "RETRY_WAIT", 0.0)
    calls = []

    def flaky(req):
        calls.append(req.url.path)
        if len(calls) == 1:
            raise httpx.ConnectError("끊김")
        return httpx.Response(200, json={"result": {"orderId": "A"}})

    c = _client_with(flaky)
    assert run(c.send("/api/v1/orders", {"clientOrderId": "ml-1"}, {}, retry_safe=True))["result"]["orderId"] == "A"
    assert len(calls) == 2                                        # 멱등 키가 있으니 다시 보냈다
    calls.clear()
    c = _client_with(flaky)
    with pytest.raises(toss.TossOrderError) as e:
        run(c.send("/api/v1/orders/X/cancel", {}, {}, retry_safe=False))
    assert e.value.code == "unreachable" and len(calls) == 1      # 취소는 다시 보내지 않는다

    def refused(req):
        return httpx.Response(422, json={"error": {"requestId": "r9", "code": "insufficient-buying-power", "message": "주문 가능 금액이 부족합니다."}})
    with pytest.raises(toss.TossOrderError) as e:
        run(_client_with(refused).send("/api/v1/orders", {"clientOrderId": "ml-2"}, {}, retry_safe=True))
    assert (e.value.status, e.value.code, e.value.request_id) == (422, "insufficient-buying-power", "r9")


def test_order_routes_are_local_and_two_step(fake_toss, monkeypatch):
    """경로 — 확인표는 아무것도 안 보내고, 확인만 보낸다. 바깥 주소는 막는다."""
    from fastapi.testclient import TestClient
    from marketlens.api import setup as setup_api
    from marketlens.api.app import app
    state, sent = fake_toss
    monkeypatch.setattr(toss.TossClient, "configured", property(lambda self: True))
    c = TestClient(app)
    r = c.post("/api/factory/order/preview", json={"provider": "toss_kr", "symbol": "111110", "side": "buy", "kind": "limit",
                                                    "quantity": "2", "price": "99000"}).json()
    assert r["ok"] and r["ticket"] and sent == []
    done = c.post("/api/factory/order/confirm", json={"ticket": r["ticket"]}).json()
    assert done["ok"] and len(sent) == 1 and "TOSS" not in str(done)
    again = c.post("/api/factory/order/confirm", json={"ticket": r["ticket"]}).json()
    assert not again["ok"] and "이미 썼어요" in again["message"] and len(sent) == 1
    # 조건주문도 같은 두 걸음 — 확인표는 안 보내고, 확인(같은 /confirm)만 보낸다
    import datetime as _dt
    exp = (_dt.date.today() + _dt.timedelta(days=30)).isoformat()
    r = c.post("/api/factory/order/conditional/preview", json={"provider": "toss_kr", "symbol": "111110", "type": "SINGLE", "kind": "limit",
               "quantity": "1", "expire": exp, "first": {"side": "sell", "trigger": "120000", "price": "119900"}}).json()
    assert r["ok"] and r["ticket"] and len(sent) == 1
    assert c.post("/api/factory/order/confirm", json={"ticket": r["ticket"]}).json()["ok"] and sent[-1][0] == "ccreate"
    monkeypatch.setattr(setup_api, "LOCAL", set())                    # 바깥에서 온 요청처럼
    assert c.post("/api/factory/order/conditional/cancel", json={"ref": "x"}).status_code == 403
    assert c.post("/api/factory/order/preview", json={"provider": "toss_kr", "symbol": "111110", "side": "buy",
                                                       "quantity": "1", "price": "99000"}).status_code == 403


# ── 조건주문(28단계, `factory/conditional.py`) ─────────────────────────
from marketlens.factory import conditional as cond   # noqa: E402

FAR = "2027-03-31"


def test_conditional_single_preview_and_confirm(fake_toss, monkeypatch):
    state, sent = fake_toss
    monkeypatch.setattr(cond, "_today", lambda: __import__("datetime").date(2026, 12, 15))
    r = run(cond.preview("toss_kr", "111110", "SINGLE", "limit", "2", FAR, {"side": "sell", "trigger": "120000", "price": "119900"}))
    assert r["ok"] and r["ticket"] and not sent
    t = order._tickets[r["ticket"]]
    assert t["kind"] == "ccreate" and t["body"]["clientOrderId"].startswith("mlc-") and t["body"]["symbol"] == "111110"
    assert {k: v for k, v in t["body"].items() if k != "clientOrderId"} == {
        "symbol": "111110", "type": "SINGLE", "quantity": "2", "orderType": "LIMIT", "expireDate": FAR,
        "first": {"orderSide": "SELL", "triggerPrice": "120000", "orderPrice": "119900"}}
    assert "₩120,000에 닿으면 ₩119,900 지정가 매도" in r["summary"]["legs"][0]
    done = run(order.confirm(r["ticket"]))
    assert done["ok"] and "조건주문을 걸었어요" in done["message"] and done["ref"] and done["ref"] != "TOSS-COND-1"
    assert [x[0] for x in sent] == ["ccreate"] and desk.cond_id_of(done["ref"]) == "TOSS-COND-1"
    # 시장가면 주문 가격을 싣지 않는다
    r = run(cond.preview("toss_kr", "111110", "SINGLE", "market", "1", FAR, {"side": "buy", "trigger": "90000", "price": "89900"}))
    assert "orderPrice" not in order._tickets[r["ticket"]]["body"]["first"]


def test_conditional_rules_block(fake_toss, monkeypatch):
    monkeypatch.setattr(cond, "_today", lambda: __import__("datetime").date(2026, 12, 15))
    sell = lambda t, p: {"side": "sell", "trigger": t, "price": p}
    bad = [
        # OCO: 익절 > 지금 값(100,000) > 손절 이어야
        (("OCO", "limit", "1", FAR, sell("95000", "94900"), sell("90000", "89900")), "사이에"),
        (("OCO", "limit", "1", FAR, sell("90000", "89900"), sell("95000", "94900")), "높아야"),
        (("OCO", "market", "1", FAR, sell("110000", None), sell("90000", None)), "지정가만"),
        (("OCO", "limit", "1", FAR, {"side": "buy", "trigger": "110000", "price": "110000"}, sell("90000", "89900")), "두 조건 다 매도"),
        (("OTO", "limit", "1", FAR, sell("90000", "90000"), sell("110000", "110000")), "첫째가 매수"),
        (("SINGLE", "limit", "1", FAR, sell("120000", "119950"), None), "호가 단위"),
        (("SINGLE", "limit", "1.5", FAR, sell("120000", "119900"), None), "1주 단위"),
        (("SINGLE", "limit", "1", "2028-01-01", sell("120000", "119900"), None), "1년 안"),
        (("SINGLE", "limit", "1", "2026-12-01", sell("120000", "119900"), None), "지났어요"),
        (("SINGLE", "limit", "1", FAR, sell("120000", None), None), "주문 가격을 입력해 주세요"),
    ]
    for args, word in bad:
        r = run(cond.preview("toss_kr", "111110", *args))
        assert not r["ok"] and "ticket" not in r and any(word in p for p in r["problems"]), (args, r["problems"])
    ok = run(cond.preview("toss_kr", "111110", "OCO", "limit", "1", FAR, sell("110000", "109900"), sell("90000", "89900")))
    assert ok["ok"] and order._tickets[ok["ticket"]]["body"]["second"] == {"orderSide": "SELL", "triggerPrice": "90000", "orderPrice": "89900"}
    oto = run(cond.preview("toss_kr", "111110", "OTO", "limit", "1", FAR, {"side": "buy", "trigger": "95000", "price": "95000"}, sell("110000", "110000")))
    assert oto["ok"] and "그 매수가 체결되면" in oto["summary"]["legs"][1]
    with pytest.raises(order.OrderProblem):
        run(cond.preview("toss_kr", "AAPL", "SINGLE", "limit", "1", FAR, sell("1", "1")))     # 시장과 종목이 안 맞는다


def test_conditional_modify_and_cancel_by_ref_only(fake_toss, monkeypatch):
    state, sent = fake_toss
    monkeypatch.setattr(cond, "_today", lambda: __import__("datetime").date(2026, 12, 15))
    state["conds"] = [{"conditionalOrderId": "C-77", "symbol": "111110", "type": "SINGLE", "status": "WATCHING", "quantity": "3",
                       "orderType": "LIMIT", "expireDate": FAR, "first": {"type": "STOP", "orderSide": "SELL", "triggerPrice": "120000", "orderPrice": "119900", "status": "WATCHING"}}]
    ref = run(desk.view(7))["conditional"][0]["ref"]
    assert ref and "C-77" not in ref
    # 일반 주문 길로는 이 표지가 안 풀린다(조건주문 번호로 주문 취소가 나가지 않게)
    with pytest.raises(order.OrderProblem):
        run(order.preview_cancel(ref))
    c = run(cond.preview_cancel(ref))
    assert c["ok"] and "조건주문 취소" in c["summary"]["what"]
    assert run(order.confirm(c["ticket"]))["ok"] and sent[-1] == ("ccancel", 7, "C-77")
    m = run(cond.preview_modify(ref, "SINGLE", "limit", "2", FAR, {"side": "sell", "trigger": "125000", "price": "124900"}))
    assert m["ok"] and "symbol" not in order._tickets[m["ticket"]]["body"] and "clientOrderId" not in order._tickets[m["ticket"]]["body"]
    done = run(order.confirm(m["ticket"]))
    assert done["ok"] and sent[-1][:3] == ("cmodify", 7, "C-77") and desk.cond_id_of(done["ref"]) == "TOSS-COND-2"
    state["conds"][0]["status"] = "ORDERED"
    m = run(cond.preview_modify(ref, "SINGLE", "limit", "2", FAR, {"side": "sell", "trigger": "125000", "price": "124900"}))
    assert not m["ok"] and any("감시 중" in p for p in m["problems"])
    assert any("체결 대기에서 따로 취소" in n for n in run(cond.preview_cancel(ref))["notes"])
    with pytest.raises(order.OrderProblem):
        run(cond.preview_cancel("없는표지"))


def test_conditional_cancel_uses_delete_and_accepts_204(monkeypatch):
    seen = []

    def handler(req):
        seen.append((req.method, req.url.path))
        return httpx.Response(204)

    assert run(_client_with(handler).send("/api/v1/conditional-orders/C-1", None, {}, retry_safe=False, method="DELETE")) == {}
    assert seen == [("DELETE", "/api/v1/conditional-orders/C-1")]


def test_every_way_in_keeps_the_high_value_mark_and_the_30억_wall(fake_toss, monkeypatch):
    """정정·조건주문 길도 새 주문과 같은 두 문을 지킨다 — 1억 이상은 확인 표시, 30억은 확인표를 안 준다(2026-12-23 주문 길 점검)."""
    state, sent = fake_toss
    monkeypatch.setattr(cond, "_today", lambda: __import__("datetime").date(2026, 12, 15))
    state["cash"]["KRW"] = 5e9
    state["sellable"] = 1e6
    state["orders"] = [{"orderId": "TOSS-BIG-1", "symbol": "111110", "side": "BUY", "orderType": "LIMIT", "price": "1000", "quantity": "40000",
                        "execution": {"filledQuantity": "0"}, "status": "PENDING", "orderedAt": "2026-12-15T09:00:00+09:00"}]
    ref = run(desk.view(7))["orders"][0]["ref"]
    # 정정: 값만 올려도 금액이 커진다
    m = run(order.preview_modify(ref, "limit", price="99000"))                 # 4만 주 × 99,000 = 39.6억
    assert not m["ok"] and "ticket" not in m and any("30억" in p for p in m["problems"])
    m = run(order.preview_modify(ref, "limit", price="99000", quantity="1100"))   # 1.09억
    assert m["ok"] and m["highValue"], m["problems"]
    with pytest.raises(order.OrderProblem, match="1억"):
        run(order.confirm(m["ticket"]))
    # 조건주문
    sell = lambda t, p: {"side": "sell", "trigger": t, "price": p}
    big = run(cond.preview("toss_kr", "111110", "SINGLE", "limit", "30000", FAR, sell("120000", "119900"), None))
    assert not big["ok"] and "ticket" not in big and any("30억" in p for p in big["problems"])
    high = run(cond.preview("toss_kr", "111110", "SINGLE", "limit", "1000", FAR, sell("120000", "119900"), None))
    assert high["ok"] and high["highValue"]
    with pytest.raises(order.OrderProblem, match="1억"):
        run(order.confirm(high["ticket"]))
    assert sent == []


def test_virtual_toss_is_written_on_every_sheet_and_result(fake_toss, monkeypatch):
    """가상 토스로 띄우면 확인표·결과 말마다 가상이라고 적는다 — 「토스에 넣었어요」만 보면 실제로 들어간 줄 안다."""
    from fastapi.testclient import TestClient
    from marketlens.api.app import app
    state, sent = fake_toss
    monkeypatch.setattr(toss.TossClient, "configured", property(lambda self: True))
    monkeypatch.setattr(toss, "virtual", lambda: True)
    c = TestClient(app)
    r = c.post("/api/factory/order/preview", json={"provider": "toss_kr", "symbol": "111110", "side": "buy", "kind": "limit",
                                                    "quantity": "1", "price": "99000"}).json()
    assert r["ok"] and r["virtual"] is True and "가상 토스" in r["notes"][0]
    done = c.post("/api/factory/order/confirm", json={"ticket": r["ticket"]}).json()
    assert done["ok"] and done["virtual"] is True
    assert c.post("/api/factory/order/preview", json={"provider": "toss_kr", "symbol": "111110", "side": "buy", "kind": "limit",
                                                       "quantity": "1", "price": "99001"}).json()["virtual"] is True   # 막힌 확인표도
    monkeypatch.setattr(toss, "virtual", lambda: False)
    real = c.post("/api/factory/order/preview", json={"provider": "toss_kr", "symbol": "111110", "side": "buy", "kind": "limit",
                                                       "quantity": "1", "price": "99000"}).json()
    assert "virtual" not in real and not any("가상" in n for n in real["notes"])
