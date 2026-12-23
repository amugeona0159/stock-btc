"""가상 토스(29단계, 사용자 2026-12-15: "일단 가상으로 해야지").

실제 계좌에 주문을 넣기 전에 **화면 → 우리 서버 → 토스** 길 전체를 이 PC 안에서 끝까지 돌려 본다.
우리 서버는 그대로이고 토스 자리만 이것으로 바뀐다(`TOSS_VIRTUAL=http://127.0.0.1:8100`, `providers/toss.py: virtual`).

    .venv/Scripts/python -m uvicorn marketlens.sandbox.vtoss:app --app-dir server --port 8100

지킬 것
- **응답 모양을 지어내지 않는다.** 전부 토스 명세의 예시(`toss_examples.json` ← `scripts/toss_examples.py`)이고,
  장부가 바뀌는 칸(보유·현금·주문·조건주문·체결·현재가)만 그 모양 위에 값을 바꿔 끼운다. 거절도 명세의 오류 예시 문구 그대로.
- **우리 서버의 검사 코드를 가져다 쓰지 않는다**(호가 단위·판매 가능 수량·매수 가능 금액). 같은 코드를 쓰면
  우리 쪽이 틀렸을 때 가상 토스도 같이 틀려 아무것도 못 잡는다 — 여기는 따로 잰다.
- 시세는 **손잡이로만** 움직인다(`POST /__virtual/price`). 움직이면 걸린 지정가가 체결되고 조건주문이 발동한다.
  저절로 움직이게 하지 않는다 — 검사가 같은 결과를 내야 하고, 없는 시세를 지어내는 게 된다.
- 장부는 메모리에만 있다. 다시 띄우면 명세 예시의 처음 계좌(삼성전자 100주·애플 10주·₩5,000,000·$3,500.5)로 돌아간다.
"""
from __future__ import annotations

import asyncio
import copy
import json
import re
import uuid
from datetime import date, datetime, timedelta, timezone
from decimal import ROUND_DOWN, Decimal
from pathlib import Path
from typing import Any

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, Response

KST = timezone(timedelta(hours=9))
EXAMPLES: dict = json.loads((Path(__file__).with_name("toss_examples.json")).read_text(encoding="utf-8"))["examples"]
KR_SELL_TAX = Decimal("0.0020")       # 가상 — 실제 세금은 토스 체결 내역이 정한다
HIGH_VALUE_KRW = Decimal(100_000_000)
ACCOUNT_SEQ = "1"                     # 명세 예시 계좌(`GET /api/v1/accounts`)


def ex(key: str, name: str | None = None, code: str = "200") -> Any:
    """명세 예시 하나(깊은 복사). 이름이 없으면 첫 예시."""
    named = EXAMPLES[key][code]
    return copy.deepcopy(named[name] if name else next(iter(named.values())))


def _error_index() -> dict[str, tuple[int, dict]]:
    out: dict[str, tuple[int, dict]] = {}
    for codes in EXAMPLES.values():
        for status, named in codes.items():
            if status.startswith("2"):
                continue
            for val in named.values():
                err = (val or {}).get("error") if isinstance(val, dict) else None
                if isinstance(err, dict) and err.get("code") and err["code"] not in out:
                    out[err["code"]] = (int(status), err)
    return out


ERRORS = _error_index()


def fail(code: str, status: int | None = None, data: dict | None = None) -> JSONResponse:
    known_status, known = ERRORS.get(code, (status or 400, {"code": code, "message": code}))
    err = {"requestId": uuid.uuid4().hex[:26].upper(), "code": code, "message": known.get("message") or code}
    if data is not None:
        err["data"] = data
    return JSONResponse({"error": err}, status_code=status or known_status)


def D(v: Any) -> Decimal | None:
    try:
        return Decimal(str(v)) if v is not None and str(v) != "" else None
    except Exception:  # noqa: BLE001
        return None


def S(d: Decimal | None) -> str | None:
    if d is None:
        return None
    t = format(d.normalize(), "f")
    return t if "." not in t else t.rstrip("0").rstrip(".")


def now() -> datetime:
    return datetime.now(KST)


def stamp(t: datetime | None = None) -> str:
    return (t or now()).isoformat(timespec="milliseconds")


# ── 종목 — 명세 예시에 나오는 것만 ──
def _meta() -> dict[str, dict]:
    rows: dict[str, dict] = {}
    for val in EXAMPLES["GET /api/v1/stocks"]["200"].values():
        for row in (val or {}).get("result") or []:
            rows.setdefault(row["symbol"], row)
    return rows


META = _meta()


def _first_prices() -> dict[str, Decimal]:
    """명세 예시 어디서든 `symbol` 옆의 `lastPrice` — 장부의 처음 시세."""
    found: dict[str, Decimal] = {}

    def walk(node: Any) -> None:
        if isinstance(node, dict):
            sym, inner = node.get("symbol"), node.get("price")
            last = node.get("lastPrice") or (inner.get("lastPrice") if isinstance(inner, dict) else None)
            if isinstance(sym, str) and last and sym in META:
                found.setdefault(sym, D(last))
            for v in node.values():
                walk(v)
        elif isinstance(node, list):
            for v in node:
                walk(v)

    for key in ("GET /api/v1/holdings", "GET /api/v1/prices", "GET /api/v1/rankings"):
        walk(EXAMPLES.get(key, {}).get("200"))
    return {k: v for k, v in found.items() if v}


def country(symbol: str) -> str:
    return "US" if (META.get(symbol) or {}).get("currency") == "USD" else "KR"


def currency(symbol: str) -> str:
    return "USD" if country(symbol) == "US" else "KRW"


def kr_tick(price: Decimal, security_type: str) -> Decimal:
    """KRX 호가 단위(2023 개편) — 우리 서버의 표와 **따로** 적는다(위 docstring)."""
    if security_type in ("ETF", "ETN"):
        return Decimal(1) if price < 2000 else Decimal(5)
    for top, tick in ((2000, 1), (5000, 5), (20000, 10), (50000, 50), (200000, 100), (500000, 500)):
        if price < top:
            return Decimal(tick)
    return Decimal(1000)


class Book:
    """가상 계좌 하나. 처음 값은 전부 명세 예시에서."""

    def __init__(self) -> None:
        start = ex("GET /api/v1/holdings", "withHoldings")["result"]["items"]
        self.holdings: dict[str, dict[str, Decimal]] = {
            it["symbol"]: {"qty": D(it["quantity"]), "avg": D(it["averagePurchasePrice"])} for it in start}
        self.cash = {"KRW": D(ex("GET /api/v1/buying-power", "krw")["result"]["cashBuyingPower"]),
                     "USD": D(ex("GET /api/v1/buying-power", "usd")["result"]["cashBuyingPower"])}
        self.rates = {r["marketCountry"]: D(r["commissionRate"]) for r in ex("GET /api/v1/commissions", "standard")["result"]}
        self.price = _first_prices()
        for it in start:
            self.price[it["symbol"]] = D(it["lastPrice"])
        self.base = dict(self.price)                     # 전일 종가 자리 — 상·하한가와 일간 손익의 기준
        self.ticks: dict[str, list[dict]] = {s: [{"price": S(p), "volume": "1", "timestamp": stamp(), "currency": currency(s)}]
                                             for s, p in self.price.items()}
        self.orders: dict[str, dict] = {}
        self.conds: dict[str, dict] = {}
        self.idem: dict[str, tuple[str, str]] = {}       # clientOrderId → (몸통 지문, 결과 id)
        self.transactions: list[dict] = []

    # ── 체결 ──
    def _fill(self, o: dict, at: Decimal) -> None:
        sym, side = o["symbol"], o["side"]
        q = D(o["quantity"]) if o.get("quantity") else (D(o["orderAmount"]) / at).quantize(Decimal("0.000001"), ROUND_DOWN)
        amount = q * at
        rate = self.rates.get(country(sym), Decimal(0))
        fee = (amount * rate).quantize(Decimal("0.01") if currency(sym) == "USD" else Decimal(1), ROUND_DOWN)
        tax = (amount * KR_SELL_TAX).quantize(Decimal(1), ROUND_DOWN) if side == "SELL" and country(sym) == "KR" else Decimal(0)
        cur = currency(sym)
        h = self.holdings.setdefault(sym, {"qty": Decimal(0), "avg": Decimal(0)})
        if side == "BUY":
            h["avg"] = (h["qty"] * h["avg"] + amount) / (h["qty"] + q)
            h["qty"] += q
            self.cash[cur] -= amount + fee
        else:
            h["qty"] -= q
            self.cash[cur] += amount - fee - tax
            if h["qty"] <= 0:
                self.holdings.pop(sym, None)
        t = now()
        o["status"] = "FILLED"
        o["execution"] = {"filledQuantity": S(q), "averageFilledPrice": S(at), "filledAmount": S(amount), "commission": S(fee),
                          "tax": S(tax), "filledAt": stamp(t), "settlementDate": (t.date() + timedelta(days=2 if cur == "KRW" else 1)).isoformat()}
        self.ticks.setdefault(sym, []).insert(0, {"price": S(at), "volume": S(q), "timestamp": stamp(t), "currency": cur})
        self.transactions.insert(0, {"transactionType": side, "marketCountry": country(sym), "currency": cur, "symbol": sym, "assetClass": "STOCK",
                                     "isinCode": (META.get(sym) or {}).get("isinCode"), "quantity": S(q), "filledPrice": S(at), "amount": S(amount),
                                     "commission": S(fee), "tax": S(tax), "netAmount": S(amount + fee if side == "BUY" else amount - fee - tax),
                                     "exchangeRate": None, "settlementDate": o["execution"]["settlementDate"], "settled": False,
                                     "transactionTime": stamp(t), "isCancellation": False})
        self._after_fill(o)

    def _marketable(self, o: dict) -> bool:
        last = self.price.get(o["symbol"])
        if last is None or o["status"] not in ("PENDING",):
            return False
        if o["orderType"] == "MARKET":
            return True
        p = D(o["price"])
        return p >= last if o["side"] == "BUY" else p <= last

    def match(self) -> None:
        for o in list(self.orders.values()):
            if self._marketable(o):
                self._fill(o, self.price[o["symbol"]])

    # ── 조건주문 ──
    def _after_fill(self, o: dict) -> None:
        for c in self.conds.values():
            for leg_name in ("first", "second"):
                leg = c.get(leg_name)
                if leg and leg.get("triggeredOrderId") == o["orderId"]:
                    leg["status"] = "COMPLETED"
                    if c["type"] == "OTO" and leg_name == "first":
                        c["second"]["status"] = "WATCHING"          # 산 뒤에야 팔기 감시가 켜진다
                        c["status"] = "WATCHING"
                    else:
                        c["status"] = "COMPLETED"

    def watch(self, sym: str, before: Decimal, after: Decimal) -> None:
        lo, hi = min(before, after), max(before, after)
        for c in list(self.conds.values()):
            if c["symbol"] != sym or c["status"] != "WATCHING":
                continue
            for leg_name in ("first", "second"):
                leg = c.get(leg_name)
                if not leg or leg["status"] != "WATCHING":
                    continue
                trig = D(leg["triggerPrice"])
                if trig is None or not (lo <= trig <= hi) or before == trig:
                    continue
                body = {"symbol": sym, "side": leg["orderSide"], "orderType": c["orderType"], "quantity": c["quantity"]}
                if c["orderType"] == "LIMIT":
                    body["price"] = leg["orderPrice"]
                o = self.new_order(body)
                leg["status"], leg["triggeredOrderId"] = "ORDERED", o["orderId"]
                c["status"] = "ORDERED"
                if c["type"] == "OCO":
                    other = c["second" if leg_name == "first" else "first"]
                    if other["status"] == "WATCHING":
                        other["status"] = "CANCELED"              # 한쪽이 닿으면 다른 쪽은 저절로 취소
                break                                              # 체결은 부른 쪽의 match() 가 한다

    # ── 주문 ──
    def new_order(self, body: dict) -> dict:
        oid = uuid.uuid4().hex + uuid.uuid4().hex
        sym = body["symbol"]
        o = {"orderId": oid, "symbol": sym, "side": body["side"], "orderType": body["orderType"],
             "timeInForce": body.get("timeInForce") or "DAY", "status": "PENDING", "price": body.get("price"),
             "quantity": body.get("quantity"), "orderAmount": body.get("orderAmount"), "currency": currency(sym),
             "orderedAt": stamp(), "canceledAt": None,
             "execution": {"filledQuantity": "0", "averageFilledPrice": None, "filledAmount": None, "commission": None,
                           "tax": None, "filledAt": None, "settlementDate": None}}
        self.orders[oid] = o
        return o

    def pending_sell(self, sym: str) -> Decimal:
        return sum((D(o["quantity"]) or Decimal(0) for o in self.orders.values()
                    if o["symbol"] == sym and o["side"] == "SELL" and o["status"] == "PENDING"), Decimal(0))

    def pending_buy_cash(self, cur: str) -> Decimal:
        out = Decimal(0)
        for o in self.orders.values():
            if o["side"] == "BUY" and o["status"] == "PENDING" and o["currency"] == cur:
                p = D(o["price"]) or self.price.get(o["symbol"]) or Decimal(0)
                out += (D(o["quantity"]) * p) if o.get("quantity") else (D(o["orderAmount"]) or Decimal(0))
        return out

    def buying_power(self, cur: str) -> Decimal:
        return self.cash[cur] - self.pending_buy_cash(cur)

    def sellable(self, sym: str) -> Decimal:
        h = self.holdings.get(sym)
        return max(Decimal(0), (h["qty"] if h else Decimal(0)) - self.pending_sell(sym))


book = Book()
app = FastAPI(title="가상 토스", docs_url=None, redoc_url=None)


# 고장 손잡이(지시 17-5 — 고장 화면을 일부러 일으켜 찍는다): none · slow(토스 응답이 늦음) · auth(열쇠가 틀림 — 토큰·API 가 401).
FAULT: dict[str, Any] = {"mode": "none", "delay": 0.0}


@app.middleware("http")
async def _fault(request: Request, call_next):
    path = request.url.path
    if FAULT["mode"] != "none" and (path.startswith("/api/") or path.startswith("/oauth2/")):
        if FAULT["mode"] == "slow":
            await asyncio.sleep(float(FAULT["delay"]))
        elif FAULT["mode"] == "auth":
            return JSONResponse({"error": {"requestId": uuid.uuid4().hex[:26].upper(), "code": "invalid-client",
                                           "message": "invalid client"}}, status_code=401)
    return await call_next(request)


def ok(result: Any) -> dict:
    return {"result": result}


def _acct(request: Request) -> JSONResponse | None:
    seq = request.headers.get("x-tossinvest-account")
    if not seq:
        return fail("account-header-required", 400)
    if seq != ACCOUNT_SEQ:
        return fail("account-not-found", 404)
    return None


@app.post("/oauth2/token")
async def token() -> dict:
    body = ex("POST /oauth2/token")
    body["access_token"] = "virtual-" + uuid.uuid4().hex
    return body


# ── 장 운영 정보 — 예시를 오늘로 옮긴다. 기본은 '지금이 정규장' 이 되게(장 밖에서도 끝까지 돌려 보려고) ──
CLOCK = {"mode": "open"}
_ISO = re.compile(r"^\d{4}-\d{2}-\d{2}T")


def _shift(node: Any, delta: timedelta, days: int) -> Any:
    if isinstance(node, dict):
        return {k: (_shift(v, delta, days) if k != "date" else (date.fromisoformat(v) + timedelta(days=days)).isoformat() if isinstance(v, str) else v)
                for k, v in node.items()}
    if isinstance(node, list):
        return [_shift(v, delta, days) for v in node]
    if isinstance(node, str) and _ISO.match(node):
        return (datetime.fromisoformat(node) + delta).isoformat()
    return node


@app.get("/api/v1/market-calendar/{market}")
async def calendar(market: str) -> Any:
    body = ex(f"GET /api/v1/market-calendar/{market.upper()}", "businessDay")
    today = body["result"]["today"]
    reg = datetime.fromisoformat(((today.get("integrated") or today).get("regularMarket") or {})["startTime"])
    n = now()
    if CLOCK["mode"] == "open":
        target = n.replace(second=0, microsecond=0) - timedelta(hours=1)        # 한 시간 전에 정규장이 열렸다
        delta = target - reg
        days = (target.date() - reg.date()).days
    elif CLOCK["mode"] == "closed" or CLOCK["mode"].startswith("at:"):
        # 예시 시간표의 빈틈에 '지금' 을 놓는다 — 국내 07:00(시간외 20:00 ~ 프리 08:00), 미국 08:00(애프터 07:00 ~ 데이 09:00)
        # `at:HH:MM` 이면 예시 시간표의 그 시각(KST)에 선다 — 하루 시계 돌리기(지시 21-3, web/scripts/daycheck.mjs).
        hm = CLOCK["mode"][3:] if CLOCK["mode"].startswith("at:") else ("07:00" if market.upper() == "KR" else "08:00")
        gap = datetime.fromisoformat(f"{today['date']}T{hm}:00+09:00")
        delta = n.replace(second=0, microsecond=0) - gap
        days = (n.date() - gap.date()).days
    else:
        days = (n.date() - date.fromisoformat(today["date"])).days                # 예시 시간표를 오늘 날짜로만
        delta = timedelta(days=days)
    return _shift(body, delta, days)


# ── 계좌 ──
@app.get("/api/v1/accounts")
async def accounts() -> Any:
    return ex("GET /api/v1/accounts", "brokerageAccount")


@app.get("/api/v1/holdings")
async def holdings(request: Request) -> Any:
    if (bad := _acct(request)):
        return bad
    items, tot = [], {k: {"buy": Decimal(0), "val": Decimal(0), "after": Decimal(0), "day": Decimal(0)} for k in ("krw", "usd")}
    for sym, h in book.holdings.items():
        last, base = book.price.get(sym, h["avg"]), book.base.get(sym, h["avg"])
        buy, val = h["qty"] * h["avg"], h["qty"] * last
        cost_fee = val * book.rates.get(country(sym), Decimal(0))
        cost_tax = val * KR_SELL_TAX if country(sym) == "KR" else Decimal(0)
        after, day = val - cost_fee - cost_tax, h["qty"] * (last - base)
        k = currency(sym).lower()
        for name, v in (("buy", buy), ("val", val), ("after", after), ("day", day)):
            tot[k][name] += v
        q2 = lambda d: S(d.quantize(Decimal("0.01")) if k == "usd" else d.quantize(Decimal(1)))  # noqa: E731
        items.append({"symbol": sym, "name": (META.get(sym) or {}).get("name", sym), "marketCountry": country(sym), "currency": currency(sym),
                      "quantity": S(h["qty"]), "lastPrice": S(last), "averagePurchasePrice": S(h["avg"].quantize(Decimal("0.0001"))),
                      "marketValue": {"purchaseAmount": q2(buy), "amount": q2(val), "amountAfterCost": q2(after)},
                      "profitLoss": {"amount": q2(val - buy), "amountAfterCost": q2(after - buy),
                                     "rate": S(((val - buy) / buy).quantize(Decimal("0.0001"))) if buy else "0",
                                     "rateAfterCost": S(((after - buy) / buy).quantize(Decimal("0.0001"))) if buy else "0"},
                      "dailyProfitLoss": {"amount": q2(day), "rate": S(((last - base) / base).quantize(Decimal("0.0001"))) if base else "0"},
                      "cost": {"commission": q2(cost_fee), "tax": q2(cost_tax)}})

    def pair(name: str) -> dict:
        return {k: (S(tot[k][name].quantize(Decimal("0.01") if k == "usd" else Decimal(1))) if any(i["currency"].lower() == k for i in items) else None)
                for k in ("krw", "usd")}

    # 통화가 섞인 전체 수익률은 토스처럼 하나로 낸다 — 가상이라 원화 환산 없이 원화 쪽으로만 잰다
    kb = tot["krw"]["buy"]
    rate = S(((tot["krw"]["val"] - kb) / kb).quantize(Decimal("0.0001"))) if kb else "0"
    rate_after = S(((tot["krw"]["after"] - kb) / kb).quantize(Decimal("0.0001"))) if kb else "0"
    body = ex("GET /api/v1/holdings", "withHoldings")
    body["result"].update({
        "totalPurchaseAmount": pair("buy"),
        "marketValue": {"amount": pair("val"), "amountAfterCost": pair("after")},
        "profitLoss": {"amount": {k: S((tot[k]["val"] - tot[k]["buy"]).quantize(Decimal("0.01") if k == "usd" else Decimal(1))) for k in ("krw", "usd")},
                       "amountAfterCost": {k: S((tot[k]["after"] - tot[k]["buy"]).quantize(Decimal("0.01") if k == "usd" else Decimal(1))) for k in ("krw", "usd")},
                       "rate": rate, "rateAfterCost": rate_after},
        "dailyProfitLoss": {"amount": pair("day"), "rate": "0"},
        "items": items})
    return body


@app.get("/api/v1/transactions")
async def transactions(request: Request) -> Any:
    if (bad := _acct(request)):
        return bad
    body = ex("GET /api/v1/transactions", "empty")
    body["result"]["transactions"] = list(book.transactions)
    return body


@app.get("/api/v1/buying-power")
async def buying_power(request: Request, currency: str = "KRW") -> Any:
    if (bad := _acct(request)):
        return bad
    body = ex("GET /api/v1/buying-power", "usd" if currency.upper() == "USD" else "krw")
    body["result"]["cashBuyingPower"] = S(book.buying_power(currency.upper()))
    return body


@app.get("/api/v1/sellable-quantity")
async def sellable(request: Request, symbol: str) -> Any:
    if (bad := _acct(request)):
        return bad
    body = ex("GET /api/v1/sellable-quantity", "us" if country(symbol) == "US" else "kr")
    body["result"]["sellableQuantity"] = S(book.sellable(symbol))
    return body


@app.get("/api/v1/commissions")
async def commissions(request: Request) -> Any:
    if (bad := _acct(request)):
        return bad
    return ex("GET /api/v1/commissions", "standard")


# ── 주문 ──
OPEN = ("PENDING", "PARTIAL_FILLED", "PENDING_CANCEL", "PENDING_REPLACE")


@app.get("/api/v1/orders")
async def orders(request: Request, status: str = "OPEN") -> Any:
    if (bad := _acct(request)):
        return bad
    want = (lambda o: o["status"] in OPEN) if status.upper() == "OPEN" else (lambda o: o["status"] not in OPEN)
    rows = sorted((o for o in book.orders.values() if want(o)), key=lambda o: o["orderedAt"], reverse=True)
    return ok({"orders": copy.deepcopy(rows), "nextCursor": None, "hasNext": False})


@app.get("/api/v1/orders/{order_id}")
async def order_one(request: Request, order_id: str) -> Any:
    if (bad := _acct(request)):
        return bad
    o = book.orders.get(order_id)
    return ok(copy.deepcopy(o)) if o else fail("order-not-found", 404)


def _check_new(body: dict) -> JSONResponse | None:
    sym = body.get("symbol")
    if sym not in META:
        return fail("stock-not-found", 404)
    if body.get("side") not in ("BUY", "SELL"):
        return fail("invalid-request", 400, {"field": "side", "allowedValues": ["BUY", "SELL"]})
    if body.get("orderType") not in ("LIMIT", "MARKET"):
        return fail("invalid-request", 400, {"field": "orderType", "allowedValues": ["LIMIT", "MARKET"]})
    q, amt, p = D(body.get("quantity")), D(body.get("orderAmount")), D(body.get("price"))
    if (q is None) == (amt is None):
        return fail("invalid-request", 400, {"field": "quantity,orderAmount"})
    if body["orderType"] == "LIMIT" and p is None:
        return fail("invalid-request", 400, {"field": "price"})
    us = country(sym) == "US"
    if q is not None and q != q.to_integral_value() and not (us and body["orderType"] == "MARKET" and body["side"] == "SELL"):
        return fail("invalid-request", 400, {"field": "quantity"})
    if amt is not None and not (us and body["orderType"] == "MARKET"):
        return fail("invalid-request", 400, {"field": "orderAmount"})
    if p is not None and not us:
        tick = kr_tick(p, (META[sym] or {}).get("securityType") or "STOCK")
        if p % tick:
            low = p - p % tick
            return fail("invalid-request", 400, {"field": "price", "tickSize": S(tick), "nearestPrices": [S(low), S(low + tick)]})
        base = book.base.get(sym)
        if base and not (base * Decimal("0.7") <= p <= base * Decimal("1.3")):
            return fail("price-out-of-range", 422)
    last = book.price.get(sym) or p or Decimal(0)
    gross = amt if amt is not None else q * (p if p is not None else last)
    won = gross if not us else gross * D(ex("GET /api/v1/exchange-rate")["result"]["rate"])
    if won >= HIGH_VALUE_KRW and not body.get("confirmHighValueOrder"):
        return fail("confirm-high-value-required", 400)
    if body["side"] == "BUY":
        need = gross * (1 + book.rates.get(country(sym), Decimal(0)))
        if need > book.buying_power(currency(sym)):
            return fail("insufficient-buying-power", 422)
        if any(o["symbol"] == sym and o["side"] == "SELL" and o["status"] in OPEN for o in book.orders.values()):
            return fail("opposite-pending-order-exists", 409)
    else:
        if q is not None and q > book.sellable(sym):
            return fail("invalid-request", 400, {"field": "quantity"})
        if any(o["symbol"] == sym and o["side"] == "BUY" and o["status"] in OPEN for o in book.orders.values()):
            return fail("opposite-pending-order-exists", 409)
    return None


@app.post("/api/v1/orders")
async def create(request: Request) -> Any:
    if (bad := _acct(request)):
        return bad
    body = await request.json()
    key, mark = body.get("clientOrderId"), json.dumps({k: v for k, v in body.items() if k != "clientOrderId"}, sort_keys=True)
    if key and key in book.idem:
        seen, oid = book.idem[key]
        return ok({"orderId": oid, "clientOrderId": key}) if seen == mark else fail("idempotency-key-conflict", 422)
    if (bad := _check_new(body)):
        return bad
    o = book.new_order(body)
    if key:
        book.idem[key] = (mark, o["orderId"])
    book.match()
    return ok({"orderId": o["orderId"], "clientOrderId": key})


def _live(order_id: str) -> tuple[dict | None, JSONResponse | None]:
    o = book.orders.get(order_id)
    if not o:
        return None, fail("order-not-found", 404)
    gone = {"FILLED": "already-filled", "CANCELED": "already-canceled", "REPLACED": "already-modified", "REJECTED": "already-rejected"}
    if o["status"] in gone:
        return None, fail(gone[o["status"]], 409)
    return o, None


@app.post("/api/v1/orders/{order_id}/modify")
async def modify(request: Request, order_id: str) -> Any:
    if (bad := _acct(request)):
        return bad
    o, bad = _live(order_id)
    if bad:
        return bad
    body = await request.json()
    new = {"symbol": o["symbol"], "side": o["side"], "orderType": body.get("orderType") or o["orderType"],
           "quantity": body.get("quantity") or o["quantity"], "price": body.get("price") if (body.get("orderType") or o["orderType"]) == "LIMIT" else None}
    o["status"] = "REPLACED"                       # 검사 동안 옛 주문을 빼고 잰다(제 몫과 겹치지 않게)
    if (bad := _check_new(new)):
        o["status"] = "PENDING"
        return bad
    n = book.new_order(new)
    book.match()
    return ok({"orderId": n["orderId"]})


@app.post("/api/v1/orders/{order_id}/cancel")
async def cancel(request: Request, order_id: str) -> Any:
    if (bad := _acct(request)):
        return bad
    o, bad = _live(order_id)
    if bad:
        return bad
    o["status"], o["canceledAt"] = "CANCELED", stamp()
    return ok({"orderId": order_id})


# ── 조건주문 ──
COND_OPEN = ("WATCHING", "PAUSED", "ORDERING")


def _cond_rows(body: dict, sym: str) -> tuple[dict | None, JSONResponse | None]:
    if sym not in META:
        return None, fail("stock-not-found", 404)
    ctype = body.get("type")
    legs = [body.get("first")] + ([body.get("second")] if ctype in ("OCO", "OTO") else [])
    if ctype not in ("SINGLE", "OCO", "OTO") or not all(isinstance(x, dict) for x in legs):
        return None, fail("invalid-request", 400, {"field": "type"})
    if body.get("orderType") not in ("LIMIT", "MARKET") or (ctype != "SINGLE" and body["orderType"] != "LIMIT"):
        return None, fail("invalid-request", 400, {"field": "orderType"})
    try:
        exp = date.fromisoformat(body.get("expireDate") or "")
    except ValueError:
        return None, fail("invalid-request", 400, {"field": "expireDate"})
    if not (now().date() <= exp <= now().date() + timedelta(days=365)):
        return None, fail("invalid-request", 400, {"field": "expireDate"})
    out = []
    for i, leg in enumerate(legs):
        field = "first" if i == 0 else "second"
        if leg.get("orderSide") not in ("BUY", "SELL"):
            return None, fail("invalid-request", 400, {"field": f"{field}.orderSide"})
        trig, price = D(leg.get("triggerPrice")), D(leg.get("orderPrice"))
        if trig is None or (body["orderType"] == "LIMIT" and price is None):
            return None, fail("invalid-request", 400, {"field": f"{field}.triggerPrice"})
        if country(sym) == "KR":
            for name, v in (("triggerPrice", trig), ("orderPrice", price)):
                if v is not None and v % kr_tick(v, META[sym].get("securityType") or "STOCK"):
                    return None, fail("invalid-request", 400, {"field": f"{field}.{name}"})
        out.append({"type": "STOP", "status": "HOLDING" if (ctype == "OTO" and i == 1) else "WATCHING", "orderSide": leg["orderSide"],
                    "triggerPrice": S(trig), "targetProfitRate": None, "orderPrice": S(price), "triggeredOrderId": None})
    if ctype == "OCO" and not all(x["orderSide"] == "SELL" for x in out):
        return None, fail("invalid-request", 400, {"field": "second.orderSide"})
    if ctype == "OTO" and (out[0]["orderSide"], out[1]["orderSide"]) != ("BUY", "SELL"):
        return None, fail("invalid-request", 400, {"field": "second.orderSide"})
    row = {"type": ctype, "status": "WATCHING", "symbol": sym, "market": country(sym), "quantity": body.get("quantity"),
           "orderType": body["orderType"], "expireDate": exp.isoformat(), "first": out[0], "createdAt": stamp()}
    if len(out) > 1:
        row["second"] = out[1]
    return row, None


@app.get("/api/v1/conditional-orders")
async def cond_list(request: Request, status: str = "OPEN") -> Any:
    if (bad := _acct(request)):
        return bad
    want = (lambda c: c["status"] in COND_OPEN) if status.upper() == "OPEN" else (lambda c: c["status"] not in COND_OPEN)
    rows = sorted((c for c in book.conds.values() if want(c)), key=lambda c: c["createdAt"], reverse=True)
    return ok({"conditionalOrders": copy.deepcopy(rows), "nextCursor": None, "hasNext": False})


@app.get("/api/v1/conditional-orders/{cond_id}")
async def cond_one(request: Request, cond_id: str) -> Any:
    if (bad := _acct(request)):
        return bad
    c = book.conds.get(cond_id)
    return ok(copy.deepcopy(c)) if c else fail("conditional-order-not-found", 404)


@app.post("/api/v1/conditional-orders")
async def cond_create(request: Request) -> Any:
    if (bad := _acct(request)):
        return bad
    body = await request.json()
    key = body.get("clientOrderId")
    mark = json.dumps({k: v for k, v in body.items() if k != "clientOrderId"}, sort_keys=True)
    if key and key in book.idem:
        seen, cid = book.idem[key]
        return ok({"conditionalOrderId": cid, "clientOrderId": key}) if seen == mark else fail("idempotency-key-conflict", 422)
    row, bad = _cond_rows(body, body.get("symbol"))
    if bad:
        return bad
    cid = uuid.uuid4().hex[:22]
    book.conds[cid] = {"conditionalOrderId": cid, **row}
    if key:
        book.idem[key] = (mark, cid)
    return ok({"conditionalOrderId": cid, "clientOrderId": key})


@app.post("/api/v1/conditional-orders/{cond_id}/modify")
async def cond_modify(request: Request, cond_id: str) -> Any:
    if (bad := _acct(request)):
        return bad
    old = book.conds.get(cond_id)
    if not old or old["status"] not in ("WATCHING", "PAUSED"):
        return fail("conditional-order-not-found", 404)
    row, bad = _cond_rows(await request.json(), old["symbol"])
    if bad:
        return bad
    book.conds.pop(cond_id)                         # 토스는 수정을 취소 + 새로 만들기로 한다 — 새 번호, 옛 번호는 없어진다
    cid = uuid.uuid4().hex[:22]
    book.conds[cid] = {"conditionalOrderId": cid, **row}
    return ok({"conditionalOrderId": cid})


@app.delete("/api/v1/conditional-orders/{cond_id}")
async def cond_cancel(request: Request, cond_id: str) -> Any:
    if (bad := _acct(request)):
        return bad
    c = book.conds.get(cond_id)
    if not c or c["status"] not in COND_OPEN:
        return fail("conditional-order-not-found", 404)
    book.conds.pop(cond_id)                         # 그룹 상태값에 '취소' 가 없다 — 지어내지 않고 장부에서 뺀다
    return Response(status_code=204)


# ── 시세 — 장부의 현재가에서 ──
def _by_country(key: str, symbol: str) -> Any:
    return ex(key, "usStock" if country(symbol) == "US" else "krStock")


@app.get("/api/v1/trades")
async def trades(symbol: str, count: int = 50) -> Any:
    if symbol not in book.ticks:
        return ok([])
    return ok(copy.deepcopy(book.ticks[symbol][:count]))


@app.get("/api/v1/prices")
async def prices(symbols: str = "") -> Any:
    out = [{"symbol": s, "timestamp": stamp(), "lastPrice": S(book.price[s]), "currency": currency(s)}
           for s in symbols.split(",") if s in book.price]
    return ok(out)


@app.get("/api/v1/price-limits")
async def price_limits(symbol: str) -> Any:
    body = _by_country("GET /api/v1/price-limits", symbol)
    base = book.base.get(symbol)
    if country(symbol) == "KR" and base:
        st = (META.get(symbol) or {}).get("securityType") or "STOCK"
        up, low = base * Decimal("1.3"), base * Decimal("0.7")
        up -= up % kr_tick(up, st)
        low += (-low) % kr_tick(low, st)
        body["result"].update({"timestamp": stamp(), "upperLimitPrice": S(up), "lowerLimitPrice": S(low)})
    return body


@app.get("/api/v1/orderbook")
async def orderbook(symbol: str) -> Any:
    body = _by_country("GET /api/v1/orderbook", symbol)
    last = book.price.get(symbol)
    if last is None:
        return body
    step = kr_tick(last, (META.get(symbol) or {}).get("securityType") or "STOCK") if country(symbol) == "KR" else Decimal("0.01")
    res = body["result"]
    res["asks"] = [{"price": S(last + step * (len(res["asks"]) - i)), "volume": a["volume"]} for i, a in enumerate(res["asks"])]
    res["bids"] = [{"price": S(last - step * i), "volume": b["volume"]} for i, b in enumerate(res["bids"])]
    res["timestamp"] = stamp()
    return body


@app.get("/api/v1/candles")
async def candles(symbol: str, interval: str = "1d", count: int = 100, before: str | None = None) -> Any:
    """봉은 장부 값으로만 — 일봉은 어제(기준가 한 줄)와 오늘(기준가 → 지금 값), 분봉은 지금 값 한 줄.
    가상 시세에는 지난 흐름이 없다. 지어낸 차트를 그리지 않는다."""
    body = ex("GET /api/v1/candles", "lastPage" if before else "dailyCandles")
    last, base = book.price.get(symbol), book.base.get(symbol)
    body["result"]["nextBefore"] = None
    if last is None or before:
        body["result"]["candles"] = []
        return body
    n, cur = now(), currency(symbol)

    def bar(t: datetime, o: Decimal, c: Decimal) -> dict:
        trail = [p for p in (book.ticks.get(symbol) or []) if t.isoformat() <= p["timestamp"]] if t.date() == n.date() else []
        seen = [o, c, *(D(p["price"]) for p in trail)]
        return {"timestamp": t.isoformat(), "openPrice": S(o), "highPrice": S(max(seen)), "lowPrice": S(min(seen)), "closePrice": S(c),
                "volume": "0", "currency": cur}

    if interval == "1d":
        today = n.replace(hour=0, minute=0, second=0, microsecond=0)
        prev = today - timedelta(days=1)
        while prev.weekday() >= 5:
            prev -= timedelta(days=1)
        rows = [bar(today, base, last), bar(prev, base, base)]          # 최신부터(명세 예시 순서)
    else:
        rows = [bar(n.replace(second=0, microsecond=0), last, last)]
    body["result"]["candles"] = rows[:count]
    return body


@app.get("/api/v1/stocks")
async def stocks(symbols: str = "") -> Any:
    return ok([copy.deepcopy(META[s]) for s in symbols.split(",") if s in META])


# 유의사항을 끈 종목(손잡이 `/__virtual/warnings`). 명세 예시는 늘 「단기과열 + VI」라 그대로 두면 공장 라인이 서서(VI = 비상 정지)
# 체결이 벨트·하역장으로 흐르는 것을 가상으로는 볼 수 없다. 기본은 예시 그대로 — 끈 종목만 빈 목록.
CALM: set[str] = set()


@app.get("/api/v1/stocks/{symbol}/warnings")
async def warnings(symbol: str) -> Any:
    return ok([]) if symbol in CALM else ex("GET /api/v1/stocks/{symbol}/warnings")


@app.get("/api/v1/stocks/all")
async def stocks_all(market: str = "", status: str = "") -> Any:
    """전체 종목 — **그 시장 것만.** 명세 예시는 시장을 안 보고 늘 국내 두 종목이라, 미국 시장(NASDAQ)을 물어도
    삼성전자가 나와 종목 찾기에 「미국주식 · 005930 삼성전자 NASDAQ」이 떴다(지시 19-3 하루 써 보기).
    모양(키)은 예시 그대로, 줄은 장부 종목 표(META)의 시장으로 고른다."""
    body = ex("GET /api/v1/stocks/all")
    shape = (body.get("result") or [{}])[0]
    body["result"] = [{k: m.get(k, shape.get(k)) for k in shape} | {"symbol": sym}
                      for sym, m in META.items() if m.get("market") == market.upper()]
    return body


# 나머지 조회(순위·업종·수급·환율·…)는 명세 예시 그대로 — 장부와 무관하다.
_TEMPLATES = sorted(((k.split(" ", 1)[1], k) for k in EXAMPLES if k.startswith("GET ")), key=lambda x: -x[0].count("/"))


@app.get("/api/v1/{rest:path}")
async def any_get(rest: str) -> Any:
    path = "/api/v1/" + rest
    for tpl, key in _TEMPLATES:
        if re.fullmatch(re.sub(r"\{[^}]+\}", "[^/]+", tpl), path):
            return ex(key)
    return fail("not-found", 404)


# ── 손잡이(가상 토스에만 있다) ──
@app.get("/__virtual/state")
async def state() -> Any:
    return {"cash": {k: S(v) for k, v in book.cash.items()}, "price": {k: S(v) for k, v in book.price.items()},
            "holdings": {k: {"qty": S(v["qty"]), "avg": S(v["avg"])} for k, v in book.holdings.items()},
            "orders": list(book.orders.values()), "conds": list(book.conds.values()), "clock": CLOCK["mode"]}


@app.post("/__virtual/price")
async def set_price(request: Request) -> Any:
    """시세를 옮긴다 — 걸린 지정가가 체결되고 감시가를 지나간 조건주문이 발동한다."""
    body = await request.json()
    sym, p = body.get("symbol"), D(body.get("price"))
    if sym not in book.price or p is None or p <= 0:
        return fail("invalid-request", 400, {"field": "symbol,price"})
    before = book.price[sym]
    book.price[sym] = p
    book.ticks[sym].insert(0, {"price": S(p), "volume": "1", "timestamp": stamp(), "currency": currency(sym)})
    book.watch(sym, before, p)
    book.match()
    return await state()


@app.post("/__virtual/warnings")
async def set_warnings(request: Request) -> Any:
    """그 종목의 유의사항(단기과열·VI)을 끄거나(`on: false`) 명세 예시로 되돌린다."""
    body = await request.json()
    sym = body.get("symbol")
    if sym not in book.price or not isinstance(body.get("on"), bool):
        return fail("invalid-request", 400, {"field": "symbol,on"})
    (CALM.discard if body["on"] else CALM.add)(sym)
    return {"calm": sorted(CALM)}


@app.post("/__virtual/clock")
async def set_clock(request: Request) -> Any:
    mode = (await request.json()).get("mode")
    if mode not in ("open", "closed", "real") and not (isinstance(mode, str) and re.fullmatch(r"at:([01]\d|2[0-3]):[0-5]\d", mode)):
        return fail("invalid-request", 400, {"field": "mode", "allowedValues": ["open", "closed", "real", "at:HH:MM"]})
    CLOCK["mode"] = mode
    return {"clock": mode}


@app.post("/__virtual/fault")
async def set_fault(request: Request) -> Any:
    body = await request.json()
    mode = body.get("mode")
    if mode not in ("none", "slow", "auth"):
        return fail("invalid-request", 400, {"field": "mode", "allowedValues": ["none", "slow", "auth"]})
    FAULT["mode"], FAULT["delay"] = mode, float(body.get("delay") or 0)
    return dict(FAULT)


@app.post("/__virtual/reset")
async def reset() -> Any:
    global book
    book = Book()
    CALM.clear()
    return await state()
