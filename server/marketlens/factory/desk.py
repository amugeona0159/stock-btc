"""사무실 서류철 — 내 토스 계좌에서 **보유 밖의 것**을 읽는다(docs/FACTORY.md 22단계, 사용자: "토스에 있는 기능을 다 조사해서 들고 와서 넣어").

- **대기 주문**(`/orders?status=OPEN`) — 라인에 꽂힌 작업 지시서. 사는 주문은 기계 앞(들일 예정), 파는 주문은 선반 앞(내보낼 예정).
  아직 안 가진 종목을 사려고 걸어 둔 주문은 빈 자리에 '들어설 라인'으로.
- **조건주문**(`/conditional-orders?status=OPEN`) — 선반 위 감시 센서. 감시 가격(또는 목표 수익률)에 닿으면 주문이 나간다.
- **주문 가능 현금**(`/buying-power`, 원화·달러 따로) — 창고 옆 현금 금고. 통화는 더하지 않는다.
- **수수료율**(`/commissions`) — 사장이 말해 준다.
- **팔 수 있는 수량**(`/sellable-quantity`) — 라인을 눌렀을 때만 묻는다(종목마다 한 번씩이라 주기 요청에 넣지 않는다).

**여기는 읽기만 한다.** 주문 생성·정정·취소는 `factory/order.py` 한 곳(27단계, 확인표 → 확인).
주문 번호(`orderId`)·조건주문 번호는 화면에 안 준다. 정정·취소에 쓸 표지는 `ref_of` 가 만든다 — 이 서버가 켜져 있는 동안
이 서버만 토스 번호로 되돌릴 수 있는 무작위 표지라, 화면·로그에 남아도 토스 주문 번호가 드러나지 않는다.
실패는 그 칸만 `None` — 다른 칸과 보유 화면을 막지 않는다. 원문 오류는 내보내지 않는다.
묵힘: 주문 15초 · 조건주문 60초 · 현금 30초 · 수수료 하루. 같은 것을 동시에 물으면 한 번만(`floor._cached`).
"""
from __future__ import annotations

import asyncio
import hashlib
import hmac
import secrets
from typing import Any

from ..providers import toss
from . import stockinfo
from .floor import _cached

ORDER_TTL = 15.0
CLOSED_TTL = 30.0   # 다 체결돼 OPEN 에서 빠진 주문을 곧 보아야 내 체결 상자가 늦지 않는다
COND_TTL = 60.0
CASH_TTL = 30.0
FEE_TTL = 86400.0
SELLABLE_TTL = 15.0


_REF_KEY = secrets.token_bytes(16)
_REFS: dict[str, str] = {}


def ref_of(order_id: str) -> str:
    """토스 주문 번호 → 화면에 줄 표지(16자). 같은 번호는 같은 표지."""
    ref = hmac.new(_REF_KEY, order_id.encode(), hashlib.sha256).hexdigest()[:16]
    _REFS[ref] = order_id
    return ref


def cref_of(cond_id: str) -> str:
    """조건주문 표지 — 일반 주문 표지와 섞이지 않게 이름 앞에 `c:` 를 붙여 잰다(조건주문 번호로 주문 취소가 나가지 않게)."""
    return ref_of("c:" + cond_id)


def cond_id_of(ref: str) -> str | None:
    raw = order_id_of(ref)
    return raw[2:] if raw and raw.startswith("c:") else None


def order_id_of(ref: str) -> str | None:
    return _REFS.get(ref or "")


def _f(v: Any) -> float | None:
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def orders_of(rows: list[dict]) -> list[dict]:
    """토스 주문(OPEN) → [{symbol, side(buy·sell), kind(limit·market·loc), price, quantity, filled, amount, currency, status, at}].
    `amount` 는 금액으로 건 미국 시장가 매수(수량 대신 달러)."""
    out = []
    for o in rows:
        sym = str(o.get("symbol") or "")
        if not sym:
            continue
        kind = "market" if o.get("orderType") == "MARKET" else "loc" if o.get("timeInForce") == "CLS" else "limit"
        out.append({
            "symbol": sym, "side": "sell" if o.get("side") == "SELL" else "buy", "kind": kind,
            "price": _f(o.get("price")), "quantity": _f(o.get("quantity")),
            "filled": _f((o.get("execution") or {}).get("filledQuantity")) or 0.0, "amount": _f(o.get("orderAmount")),
            "currency": o.get("currency") or ("KRW" if stockinfo.is_kr_symbol(sym) else "USD"),
            "status": str(o.get("status") or "PENDING"), "at": o.get("orderedAt"),
            # 26단계 7차 — 주문 유효 조건(DAY·CLS·OPG)과 체결 결과(부분 체결이면 평균 체결가·금액·수수료·세금·결제 예정일)
            "tif": o.get("timeInForce"), "canceledAt": o.get("canceledAt"), "exec": _exec(o.get("execution")),
            # 27단계 — 정정·취소 표지(토스 번호가 아니다). 끝난 주문에도 붙지만 정정·취소는 대기 주문만 받는다.
            "ref": ref_of(str(o["orderId"])) if o.get("orderId") else None,
        })
    out.sort(key=lambda x: str(x["at"] or ""))
    return out


def _exec(x: Any) -> dict | None:
    if not isinstance(x, dict) or not _f(x.get("filledQuantity")):
        return None
    return {"avg": _f(x.get("averageFilledPrice")), "amount": _f(x.get("filledAmount")), "commission": _f(x.get("commission")),
            "tax": _f(x.get("tax")), "at": x.get("filledAt"), "settle": x.get("settlementDate")}


def _leg(c: Any) -> dict | None:
    if not isinstance(c, dict):
        return None
    return {"kind": "rate" if c.get("type") == "PROFIT_RATE" else "price", "side": "sell" if c.get("orderSide") == "SELL" else "buy",
            "trigger": _f(c.get("triggerPrice")), "rate": _f(c.get("targetProfitRate")), "price": _f(c.get("orderPrice")),
            "status": str(c.get("status") or "")}


def conditional_of(rows: list[dict]) -> list[dict]:
    """토스 조건주문(OPEN) → [{symbol, market, type(SINGLE·OCO·OTO), status, quantity, expire, legs:[{kind, side, trigger, rate, price, status}]}].
    `rate` 는 퍼센트 단위(10.5 = +10.5%) 그대로."""
    out = []
    for c in rows:
        sym = str(c.get("symbol") or "")
        if not sym:
            continue
        legs = [x for x in (_leg(c.get("first")), _leg(c.get("second"))) if x]
        out.append({"symbol": sym, "market": str(c.get("market") or "").lower() or None, "type": c.get("type"),
                    "status": str(c.get("status") or ""), "quantity": _f(c.get("quantity")), "expire": c.get("expireDate"), "legs": legs,
                    "orderType": c.get("orderType"), "createdAt": c.get("createdAt"),
                    "ref": cref_of(str(c["conditionalOrderId"])) if c.get("conditionalOrderId") else None})
    return out


def fees_of(rows: list[dict]) -> dict:
    """수수료율 → {kr: 0.00015, us: 0.001, period: {kr: [시작, 끝]}}(소수 비율). 기간이 걸린 행이 여럿이면 앞의 것(토스가 지금 것을 먼저 준다)."""
    out: dict[str, Any] = {}
    period: dict[str, list] = {}
    for r in rows:
        m, rate = str(r.get("marketCountry") or "").lower(), _f(r.get("commissionRate"))
        if m in ("kr", "us") and rate is not None and m not in out:
            out[m] = rate
            period[m] = [r.get("startDate"), r.get("endDate")]
    if period:
        out["period"] = period
    return out


async def _try(coro) -> Any:
    try:
        return await coro
    except Exception:          # noqa: BLE001 — 원문(계좌 정보가 섞일 수 있다)은 내보내지 않는다. 그 칸만 비운다.
        return None


async def view(seq: int) -> dict:
    """{orders, conditional, cash: {KRW, USD}, fees: {kr, us}} — 못 읽은 칸은 None."""
    k = str(seq)
    import datetime as dt
    since = (dt.datetime.now(dt.timezone(dt.timedelta(hours=9))) - dt.timedelta(days=7)).date().isoformat()
    rows, conds, krw, usd, fees, closed = await asyncio.gather(
        _try(_cached("acct-orders", k, ORDER_TTL, lambda: toss.orders(seq))),
        _try(_cached("acct-cond", k, COND_TTL, lambda: toss.conditional_orders(seq))),
        _try(_cached("acct-cash", k + ":KRW", CASH_TTL, lambda: toss.buying_power(seq, "KRW"))),
        _try(_cached("acct-cash", k + ":USD", CASH_TTL, lambda: toss.buying_power(seq, "USD"))),
        _try(_cached("acct-fees", k, FEE_TTL, lambda: toss.commissions(seq))),
        # 최근 7일 끝난 주문(체결 완료·취소 완료·거부·정정됨) — 반장 말 「끝난 주문」(26단계 7차)
        _try(_cached("acct-closed", k, CLOSED_TTL, lambda: toss.orders(seq, "CLOSED", since, 30))),
    )
    orders = orders_of(rows) if rows is not None else None
    cond = conditional_of(conds) if conds is not None else None
    # 안 가진 종목에 건 주문도 이름이 붙게 — 토스 종목 기본 정보(표에 없으면 토스 이름 그대로).
    syms = {o["symbol"] for o in (orders or [])} | {c["symbol"] for c in (cond or [])}
    if syms:
        await stockinfo.learn([("toss_kr" if stockinfo.is_kr_symbol(s) else "toss_us", s) for s in syms])
        for row in (orders or []) + (cond or []):
            row["name"] = stockinfo.name(row["symbol"])
    cash = None if krw is None and usd is None else {c: v for c, v in (("KRW", krw), ("USD", usd)) if v is not None}
    done = orders_of(closed) if closed is not None else None
    return {"orders": orders, "conditional": cond, "cash": cash, "fees": fees_of(fees) if fees is not None else None, "closed": done}


async def sellable(seq: int, symbol: str) -> float | None:
    return await _try(_cached("acct-sellable", f"{seq}:{symbol}", SELLABLE_TTL, lambda: toss.sellable_quantity(seq, symbol)))
