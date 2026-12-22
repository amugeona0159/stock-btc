"""조건주문 쓰기 — 생성·수정·취소 확인표(28단계, 사용자 2026-12-15: "쭉 진행해" — 27단계 남은 일의 둘째).

일반 주문(`order.py`)과 같은 두 걸음이다. 여기서는 **확인표만** 만들고, 토스로 보내는 것은 `order.confirm` 한 곳이다.

토스 조건주문(명세 `POST /api/v1/conditional-orders`):
- SINGLE — 한 조건. 감시가(triggerPrice)에 닿으면 매수·매도 주문을 낸다. 지정가·시장가.
- OCO — 매도 둘(익절·손절). first 감시가 > 지금 값 > second 감시가. 하나가 발동하면 나머지는 취소. 지정가만.
- OTO — first 매수가 체결되면 그때부터 second 매도를 감시. 지정가만.
- 수량·호가유형·만료일(오늘~1년)은 묶음 공통. 수정은 토스가 '취소 + 새로 만들기' 로 하므로 새 번호가 온다(표지도 새로).
- 국내는 KRX 정규장에서만 발동, 미국은 거래 가능한 모든 시간에 발동.

감시가는 오늘 상·하한가 밖이어도 된다(며칠 뒤에 닿을 값) — 그래서 상하한가는 막지 않고, 지정가 주문 가격의 호가 단위만 잰다.
"""
from __future__ import annotations

import asyncio
import datetime as dt
from decimal import Decimal
from typing import Any

from ..providers import toss
from . import account, desk, stockinfo
from .floor import _cached
from .order import (HIGH_VALUE_KRW, MAX_KRW, PROVIDER_MARKET, SIDE_WORD, OrderProblem, _dec, _fx, _kr_won, _last_price,
                    _new_ticket, _plain, _try, money, nearest, qty_word, tick_of)

TYPE_WORD = {"SINGLE": "한 조건", "OCO": "익절·손절(둘 중 하나)", "OTO": "산 뒤 팔기"}
KIND_WORD = {"limit": "지정가", "market": "시장가"}
MAX_DAYS = 365


def _today() -> dt.date:
    return (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=9)).date()


def _leg(raw: Any, name: str) -> dict:
    if not isinstance(raw, dict):
        raise OrderProblem(f"{name} 조건을 입력해 주세요")
    side = raw.get("side")
    if side not in SIDE_WORD:
        raise OrderProblem(f"{name} 조건은 매수·매도 중 하나예요")
    trig = _dec(raw.get("trigger"))
    if trig is None or trig <= 0:
        raise OrderProblem(f"{name} 조건의 감시 가격을 입력해 주세요")
    return {"side": side, "trigger": trig, "price": _dec(raw.get("price"))}


async def _check(market: str, symbol: str, ctype: str, kind: str, quantity: Any, expire: Any, first: Any, second: Any,
                 seq: int, stype: str | None) -> tuple[dict, dict, list[str], list[str], bool]:
    """모양·규칙 검사 → (토스 본문(심볼·멱등 키 빼고), 요약, 막히는 것, 알아 둘 것, 1억 이상)."""
    if ctype not in TYPE_WORD:
        raise OrderProblem("조건주문 종류는 한 조건·익절·손절·산 뒤 팔기 중 하나예요")
    if kind not in KIND_WORD:
        raise OrderProblem("지정가·시장가 중 하나예요")
    cur = "KRW" if market == "kr" else "USD"
    problems: list[str] = []
    notes: list[str] = []
    q = _dec(quantity)
    if q is None or q <= 0:
        raise OrderProblem("수량을 입력해 주세요")
    if market == "kr" and q != q.to_integral_value():
        problems.append("국내 주식은 1주 단위예요")
    if q.as_tuple().exponent < -6:
        problems.append("소수점 수량은 여섯째 자리까지만 돼요")
    try:
        exp = dt.date.fromisoformat(str(expire or ""))
    except ValueError:
        raise OrderProblem("만료일을 입력해 주세요(YYYY-MM-DD)") from None
    today = _today()
    if exp < today:
        problems.append("만료일이 이미 지났어요")
    elif exp > today + dt.timedelta(days=MAX_DAYS):
        problems.append("만료일은 오늘부터 1년 안이에요")

    a = _leg(first, "첫째")
    b = _leg(second, "둘째") if ctype != "SINGLE" else None
    if ctype == "SINGLE" and second:
        raise OrderProblem("한 조건 주문에는 둘째 조건이 없어요")
    if ctype != "SINGLE" and kind != "limit":
        problems.append("익절·손절과 산 뒤 팔기는 지정가만 돼요")
    if ctype == "OCO" and not (a["side"] == "sell" and b["side"] == "sell"):
        problems.append("익절·손절은 두 조건 다 매도예요")
    if ctype == "OTO" and not (a["side"] == "buy" and b["side"] == "sell"):
        problems.append("산 뒤 팔기는 첫째가 매수, 둘째가 매도예요")

    last = await _last_price(symbol)
    if ctype == "OCO" and b:
        if a["trigger"] <= b["trigger"]:
            problems.append("익절 감시가(첫째)가 손절 감시가(둘째)보다 높아야 해요")
        elif last is not None and not (a["trigger"] > last > b["trigger"]):
            problems.append(f"현재가 {money(last, cur)} 이 익절 감시가와 손절 감시가 사이에 있어야 해요")

    legs = [x for x in (a, b) if x]
    for i, leg in enumerate(legs):
        tag = "첫째" if i == 0 else "둘째"
        if kind == "limit":
            p = leg["price"]
            if p is None or p <= 0:
                problems.append(f"{tag} 조건의 주문 가격을 입력해 주세요(지정가)")
                continue
            if market == "kr" and p != p.to_integral_value():
                problems.append(f"{tag} 조건 주문 가격은 원 단위 정수예요")
            tick = tick_of(market, p, stype)
            if tick is not None and p % tick != 0:
                lo, hi = nearest(p, tick)
                problems.append(f"{tag} 조건 주문 가격이 호가 단위({money(tick, cur)})에 안 맞아요 — 가까운 값 {money(lo, cur)} · {money(hi, cur)}")
        elif leg["price"] is not None:
            leg["price"] = None    # 시장가에는 주문 가격을 싣지 않는다(토스가 거절)
        if last is not None and leg["trigger"] == last:
            notes.append(f"{tag} 감시가가 현재가와 같아요 — 걸자마자 발동할 수 있어요")

    # 파는 조건 — 지금 판매 가능 수량(발동 때 모자라면 토스가 주문을 못 낸다). OTO 의 매도는 먼저 산 것으로 판다.
    if any(x["side"] == "sell" for x in legs) and ctype != "OTO":
        can = await desk.sellable(seq, symbol)
        if can is not None and q > Decimal(str(can)):
            notes.append(f"지금 판매 가능 수량은 {qty_word(Decimal(str(can)))}예요 — 발동 때 모자라면 토스가 주문을 못 내요")

    # 1억·30억 — 주문 가격(시장가면 감시가)으로 어림
    worst = max((x["price"] or x["trigger"]) for x in legs)
    gross = q * worst
    fx = await _fx() if cur == "USD" else None
    won = _kr_won(gross, cur, fx)
    high = (won is not None and won >= HIGH_VALUE_KRW) or (won is None and cur == "USD" and gross >= 60_000)
    if won is not None and won >= MAX_KRW:
        problems.append("한 번에 넣을 수 있는 최대 금액(30억 원)을 넘어요")
    if market == "kr":
        notes.append("국내 조건주문은 KRX 정규장에서만 발동해요")
    else:
        notes.append("미국 조건주문은 거래 가능한 모든 시간(프리·애프터 포함)에 발동해요")

    def leg_body(x: dict) -> dict:
        out = {"orderSide": x["side"].upper(), "triggerPrice": _plain(x["trigger"])}
        if kind == "limit" and x["price"] is not None:
            out["orderPrice"] = _plain(x["price"])
        return out

    def leg_word(x: dict) -> str:
        how = f"{money(x['price'], cur)} 지정가" if kind == "limit" and x["price"] is not None else "시장가"
        return f"{money(x['trigger'], cur)} 에 닿으면 {how} {SIDE_WORD[x['side']]}"

    body: dict[str, Any] = {"type": ctype, "quantity": _plain(q), "orderType": kind.upper(), "expireDate": exp.isoformat(),
                            "first": leg_body(a)}
    if b:
        body["second"] = leg_body(b)
    words = [leg_word(a)] + ([("그 매수가 체결되면 " if ctype == "OTO" else "또는 ") + leg_word(b)] if b else [])
    summary = {"type": ctype, "typeWord": TYPE_WORD[ctype], "quantity": float(q), "currency": cur, "kind": kind,
               "legs": words, "expire": exp.isoformat(), "last": float(last) if last is not None else None,
               "estimate": {"gross": float(gross), "won": float(won) if (won is not None and cur == "USD") else None}}
    return body, summary, problems, notes, high


async def _stype(symbol: str) -> str | None:
    rows = await _try(_cached("stock-row", symbol, 600.0, lambda: toss.stock_info([symbol])))
    return ((rows or {}).get(symbol) or {}).get("securityType")


async def preview(provider: str, symbol: str, ctype: str, kind: str, quantity: Any, expire: Any, first: Any, second: Any = None) -> dict:
    """새 조건주문 확인표."""
    market = PROVIDER_MARKET.get(provider)
    if not market:
        raise OrderProblem("토스 종목만 조건주문을 걸 수 있어요")
    symbol = (symbol or "").strip()
    if not symbol or stockinfo.is_kr_symbol(symbol) != (market == "kr"):
        raise OrderProblem("종목과 시장이 맞지 않아요")
    seq = await account._seq()
    stype, _ = await asyncio.gather(_stype(symbol), stockinfo.learn([(provider, symbol)]))
    body, summary, problems, notes, high = await _check(market, symbol, ctype, kind, quantity, expire, first, second, seq, stype)
    import uuid
    body = {"clientOrderId": f"mlc-{uuid.uuid4().hex[:30]}", "symbol": symbol, **body}
    name = stockinfo.name(symbol) or symbol
    summary.update(symbol=symbol, name=name, what=f"{name} {qty_word(Decimal(body['quantity']))} 조건주문 — {summary['typeWord']} · 만료 {summary['expire']}")
    out = {"ok": not problems, "summary": summary, "problems": problems, "notes": notes, "highValue": high}
    if not problems:
        out["ticket"], out["ttl"] = _new_ticket("ccreate", body, summary, high)
    return out


async def _open(ref: str) -> tuple[int, str, dict]:
    seq = await account._seq()
    cid = desk.cond_id_of(ref)
    view = await desk.view(seq)
    row = next((c for c in (view.get("conditional") or []) if c.get("ref") == ref), None)
    if not cid or not row:
        raise OrderProblem("그 조건주문을 찾지 못했어요 — 이미 발동·만료·취소됐거나 화면이 오래됐어요(목록이 곧 새로 읽혀요)")
    return seq, cid, row


async def preview_cancel(ref: str) -> dict:
    seq, cid, row = await _open(ref)
    name = stockinfo.name(row["symbol"]) or row["symbol"]
    q = Decimal(str(row.get("quantity") or 0))
    summary = {"what": f"{name} 조건주문 취소 — {TYPE_WORD.get(str(row.get('type')), '조건주문')} · {qty_word(q)}", "symbol": row["symbol"],
               "name": name, "currency": "KRW" if stockinfo.is_kr_symbol(row["symbol"]) else "USD", "left": float(q), "conditional": True}
    notes = []
    if str(row.get("status")) in ("ORDERING", "ORDERED"):
        notes.append("이미 발동해 접수된 주문은 이 취소로 안 없어져요 — 체결 대기에서 따로 취소해 주세요")
    tid, ttl = _new_ticket("ccancel", {}, summary, False, cid)
    return {"ok": True, "summary": summary, "problems": [], "notes": notes, "highValue": False, "ticket": tid, "ttl": ttl}


async def preview_modify(ref: str, ctype: str, kind: str, quantity: Any, expire: Any, first: Any, second: Any = None) -> dict:
    seq, cid, row = await _open(ref)
    symbol = row["symbol"]
    market = "kr" if stockinfo.is_kr_symbol(symbol) else "us"
    stype = await _stype(symbol)
    body, summary, problems, notes, high = await _check(market, symbol, ctype, kind, quantity, expire, first, second, seq, stype)
    if str(row.get("status")) not in ("WATCHING", "PAUSED"):
        problems.append("감시 중이거나 쉬는 조건주문만 고칠 수 있어요 — 이미 발동한 것은 취소하고 새로 걸어요")
    name = stockinfo.name(symbol) or symbol
    summary.update(symbol=symbol, name=name, before=f"{TYPE_WORD.get(str(row.get('type')), '조건주문')} · {qty_word(Decimal(str(row.get('quantity') or 0)))}",
                   what=f"{name} 조건주문 고치기 — {summary['typeWord']} · {qty_word(Decimal(body['quantity']))} · 만료 {summary['expire']}")
    notes.append("고치면 토스가 옛 조건주문을 지우고 새로 걸어요 — 목록에서 새 줄로 보여요")
    out = {"ok": not problems, "summary": summary, "problems": problems, "notes": notes, "highValue": high}
    if not problems:
        out["ticket"], out["ttl"] = _new_ticket("cmodify", body, summary, high, cid)
    return out
