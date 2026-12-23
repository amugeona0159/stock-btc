"""실제 주문 — 토스 주문 생성·정정·취소(27단계, 사용자 2026-12-15: "게임 지갑은 실제 지갑으로 대체되어야 하고, 실제 주문 기능도 넣어야 해").

**두 걸음이다 — 확인표(`preview*`) → 확인(`confirm`).**
- 확인표는 서버가 토스에 물어 만든다: 매수 가능 금액·판매 가능 수량·상하한가·호가 단위·수수료율·장 단계·매수 유의사항·
  같은 종목 반대쪽 대기 주문·1억 원 이상(토스 `confirmHighValueOrder`)·30억 원 한도. 막히는 것은 `problems`(확인표를 안 준다),
  알고 넣어야 할 것은 `notes`.
- 확인은 **확인표에 적힌 그대로만** 토스에 보낸다. 화면이 값을 다시 보내는 칸이 없다 — 보여 준 것과 나가는 것이 갈라질 수 없게.
  확인표는 2분 뒤 사라지고 한 번 쓰면 없어진다(두 번 눌러도 주문은 하나).
- 새 주문에는 늘 `clientOrderId`(멱등 키)를 싣는다. 끊겨서 다시 보내도 토스가 10분 동안 같은 결과를 돌려주므로 주문이 둘이 되지 않는다.
- 토스 주문 번호(`orderId`)는 화면에 안 준다. 대신 `desk.ref_of` 가 이 서버만 풀 수 있는 표지(`ref`)를 준다.
- 실패는 토스 오류 코드를 사람 말로(`words_of`). 토스 문의 번호(`requestId`)는 같이 낸다 — 토스에 물어볼 때 쓰는 번호라 감출 것이 아니다.
- 결과는 `alerts/orders.jsonl` 에 한 줄씩 남는다(이 PC 에만, 공개 저장소에 안 올라간다).

세금(매도 증권거래세 등)은 토스가 체결 때 정한다 — 해마다 바뀌는 세율을 여기 적지 않는다.
"""
from __future__ import annotations

import asyncio
import json
import secrets
import time
import uuid
from decimal import ROUND_CEILING, ROUND_FLOOR, Decimal, InvalidOperation
from pathlib import Path
from typing import Any

from ..providers import toss
from . import account, desk, sessions, stockinfo
from .floor import _cache, _cached

TICKET_TTL = 120.0
HIGH_VALUE_KRW = Decimal(100_000_000)     # 토스: 1억 원 이상은 confirmHighValueOrder 가 있어야 받는다
MAX_KRW = Decimal(3_000_000_000)          # 토스: 30억 원 이상은 어떤 경우에도 안 받는다
LOG = Path(__file__).resolve().parents[3] / "alerts" / "orders.jsonl"
PROVIDER_MARKET = {"toss_kr": "kr", "toss_us": "us"}
SIDE_WORD = {"buy": "매수", "sell": "매도"}
KIND_WORD = {"limit": "지정가", "market": "시장가", "loc": "장마감 지정가"}

_tickets: dict[str, dict] = {}
# 쓴 확인표 번호(언제 썼나). 단추를 두 번 누르면 두 번째는 「2분이 지났어요」가 아니라 이 말을 해야 한다(지시 17-3).
_used: dict[str, float] = {}


class OrderProblem(Exception):
    """확인표를 만들 수 없을 때 — 사람 말 한 줄."""


# ── 호가 단위 ────────────────────────────────────────────────
# KRX 주식(2023 개편 표, 코스피·코스닥 같다). ETF·ETN 은 2,000원 미만 1원·이상 5원. 모르는 유형은 재지 않고 토스에 맡긴다
# (토스가 `invalid-request` + `tickSize`·`nearestPrices` 로 답하고, 그 말을 그대로 옮긴다).
KR_STOCK_TICKS = [(2_000, 1), (5_000, 5), (20_000, 10), (50_000, 50), (200_000, 100), (500_000, 500)]
KR_STOCKLIKE = ("STOCK", "REIT", "INFRASTRUCTURE_FUND", "DEPOSITARY_RECEIPT", "FOREIGN_STOCK")
KR_FUNDLIKE = ("ETF", "ETN", "FOREIGN_ETF")


def tick_of(market: str, price: Decimal, security_type: str | None) -> Decimal | None:
    if market == "us":
        return Decimal("0.01") if price >= 1 else Decimal("0.0001")
    if security_type in KR_FUNDLIKE:
        return Decimal(1) if price < 2_000 else Decimal(5)
    if security_type in KR_STOCKLIKE:
        for edge, tick in KR_STOCK_TICKS:
            if price < edge:
                return Decimal(tick)
        return Decimal(1_000)
    return None


def nearest(price: Decimal, tick: Decimal) -> tuple[Decimal, Decimal]:
    lo = (price / tick).to_integral_value(ROUND_FLOOR) * tick
    hi = (price / tick).to_integral_value(ROUND_CEILING) * tick
    return lo, hi


def _dec(v: Any) -> Decimal | None:
    if v is None or v == "":
        return None
    try:
        d = Decimal(str(v))
    except (InvalidOperation, ValueError):
        return None
    return d if d.is_finite() else None


def _plain(d: Decimal) -> str:
    """토스에 보낼 숫자 글 — 지수 표기 없이, 뒤의 0 없이."""
    s = format(d.normalize(), "f")
    return s


def money(v: Decimal | float | None, cur: str) -> str:
    if v is None:
        return "—"
    v = Decimal(str(v))
    if cur == "KRW":
        return f"₩{v.quantize(Decimal(1)):,}"
    q = Decimal("0.0001") if abs(v) < 1 and v != 0 else Decimal("0.01")
    return f"${v.quantize(q):,}"


def qty_word(q: Decimal) -> str:
    """사람에게 보이는 수량 — 천 단위 쉼표(화면의 shareNum 과 같게, 「1000주」로 나갔다). 토스에 보낼 글은 `_plain`."""
    whole, dot, frac = _plain(q).partition(".")
    return f"{int(whole):,}{dot}{frac}주"


# ── 토스 오류 → 사람 말 ─────────────────────────────────────────
ERROR_WORDS = {
    "insufficient-buying-power": "매수 가능 금액이 모자라 토스가 받지 않았어요 — 수량을 줄이거나 입금한 뒤 다시 해 주세요",
    "order-hours-closed": "지금은 토스가 이 주문을 받는 시간이 아니에요",
    "stock-restricted": "이 종목은 지금 주문이 막혀 있어요(거래정지·정리매매 등) — 토스증권 앱에서 종목 상태를 확인해 주세요",
    "price-out-of-range": "가격이 오늘 주문할 수 있는 범위(상·하한가) 밖이에요 — 가격을 범위 안으로 고쳐 주세요",
    "order-type-not-allowed": "지금은 이 주문 방식을 쓸 수 없어요 — 지정가·시장가를 바꿔 다시 해 주세요",
    "prerequisite-required": "토스가 요구하는 주문 전 자격(동의·확인 등)이 아직 안 됐어요 — 토스 앱에서 확인할 수 있어요",
    "market-not-supported-for-stock": "이 종목은 이 시장에서 거래할 수 없어요",
    "investor-exchange-not-integrated": "토스 설정의 투자자지시 거래소가 '통합(SOR)'이 아니라 주문이 안 돼요",
    "account-restricted": "계좌 상태가 주문을 허용하지 않아요 — 토스증권 앱에서 계좌 상태를 확인해 주세요",
    "max-order-amount-exceeded": "한 번에 넣을 수 있는 최대 금액(30억 원)을 넘었어요 — 나눠서 넣어 주세요",
    "idempotency-key-conflict": "같은 확인표로 다른 내용이 나가려 해서 토스가 막았어요 — 주문은 나가지 않았어요",
    "amount-order-outside-regular-hours": "금액 주문은 미국 정규장 시작부터 끝나기 1시간 전까지만 받아요",
    "fractional-quantity-outside-regular-hours": "소수점 수량 주문은 미국 정규장 시작부터 끝나기 1시간 전까지만 받아요",
    "confirm-high-value-required": "1억 원 이상 주문은 금액 확인 표시가 있어야 토스가 받아요",
    "opposite-pending-order-exists": "같은 종목에 반대쪽(매수↔매도) 체결 대기 주문이 있어 토스가 받지 않았어요 — 그 대기 주문을 먼저 취소해 주세요",
    "request-in-progress": "같은 주문을 토스가 처리하는 중이에요 — 잠시 뒤 주문 목록에 나타나요",
    "already-processing": "토스가 이 주문을 처리하는 중이에요 — 잠시 뒤 다시 할 수 있어요",
    "order-not-found": "그 주문을 토스에서 찾지 못했어요(이미 끝났을 수 있어요) — 대기 주문 목록을 다시 확인해 주세요",
    "account-not-found": "토스가 계좌를 찾지 못했어요 — 공장 화면의 「토스 연결」에서 계좌를 다시 골라 주세요",
    "already-filled": "이미 체결된 주문이에요",
    "already-canceled": "이미 취소된 주문이에요",
    "already-modified": "이미 정정된 주문이에요 — 정정된 새 주문으로 다시 골라 주세요",
    "already-rejected": "거부된 주문은 정정·취소할 수 없어요",
    "modify-restricted": "이 주문은 정정할 수 없어요",
    "cancel-restricted": "이 주문은 취소할 수 없어요",
    "us-modify-quantity-not-supported": "미국 주식 주문은 가격만 정정할 수 있어요",
    "maintenance": "토스가 점검 중이에요 — 점검이 끝난 뒤 다시 해 주세요",
    "internal-error": "토스가 처리 중 문제가 생겼다고 했어요 — 주문이 들어갔는지는 주문 목록에서 확인할 수 있어요",
    "unreachable": "토스에 닿지 못했어요 — 주문이 들어갔는지는 주문 목록에서 확인할 수 있어요",
    "invalid-token": "토스 인증이 만료됐어요 — 공장 화면의 「토스 연결」에서 「연결 확인」을 눌러 주세요", "expired-token": "토스 인증이 만료됐어요 — 공장 화면의 「토스 연결」에서 「연결 확인」을 눌러 주세요",
    "token-revoked": "다른 곳에서 토스 인증을 새로 받아 이 인증이 풀렸어요 — 공장 화면의 「토스 연결」에서 「연결 확인」을 눌러 주세요", "login-user-not-found": "토스 로그인 정보를 찾지 못했어요 — 공장 화면의 「토스 연결」에서 키를 다시 넣어 주세요",
    "account-header-required": "계좌를 고르지 못했어요 — 공장 화면의 「토스 연결」에서 계좌를 골라 주세요",
    "conditional-order-not-found": "그 조건주문을 토스에서 찾지 못했어요(이미 발동·만료됐을 수 있어요) — 조건주문 목록을 다시 확인해 주세요",
}


def _when(stamp: str | None) -> str:
    if not stamp:
        return ""
    try:
        import pandas as pd
        t = pd.Timestamp(stamp).tz_convert("Asia/Seoul")
        return f"{t.month}/{t.day} {t:%H:%M}"
    except Exception:  # noqa: BLE001
        return ""


def words_of(err: toss.TossOrderError) -> str:
    """토스 오류 → 사람 말 한 줄 + 힌트(호가 단위·가까운 가격·다시 되는 시각·한도). 모르는 코드는 토스가 사람에게 보여도 된다고 한 말."""
    data = err.data if isinstance(err.data, dict) else {}
    if err.code == "invalid-request" and data.get("tickSize"):
        near = " · ".join(str(x) for x in (data.get("nearestPrices") or []))
        head = f"가격이 호가 단위({data['tickSize']})에 안 맞아요" + (f" — 가까운 값 {near}" if near else "")
    elif err.status == 429:
        head = "토스 주문 호출 한도에 걸렸어요 — 잠시 뒤 다시 시도해 주세요"
    elif err.status >= 500 and err.code not in ERROR_WORDS:
        head = ERROR_WORDS["internal-error"]     # 5xx 는 '안 받았다' 가 아니라 '모른다' — 들어갔을 수 있다
    else:
        head = ERROR_WORDS.get(err.code) or err.message or "토스가 주문을 받지 않았어요"
    extra = []
    if data.get("retryAfterAt"):
        extra.append(f"다시 되는 때 {_when(data['retryAfterAt'])}")
    if data.get("retryAfterSeconds"):
        extra.append(f"약 {int(data['retryAfterSeconds'])}초 뒤")
    lim = data.get("limits") or {}
    if lim.get("maxAmount"):
        extra.append(f"한도 {money(_dec(lim['maxAmount']), str(lim.get('currency') or 'KRW'))}")
    if err.request_id:
        extra.append(f"토스 문의 번호 {err.request_id}")
    return head + (f" ({' · '.join(extra)})" if extra else "")


# ── 확인표 ───────────────────────────────────────────────────
def _new_ticket(kind: str, body: dict, summary: dict, high: bool, order_id: str | None = None) -> tuple[str, float]:
    now = time.time()
    for k in [k for k, t in _tickets.items() if t["expires"] < now]:
        _tickets.pop(k, None)
    tid = secrets.token_urlsafe(18)
    _tickets[tid] = {"kind": kind, "body": body, "summary": summary, "high": high, "orderId": order_id, "expires": now + TICKET_TTL}
    return tid, TICKET_TTL   # 화면에는 남은 초만 — 절대 시각을 주면 PC 시계가 어긋날 때 남은 시간이 틀린다


async def _try(coro) -> Any:
    try:
        return await coro
    except Exception:  # noqa: BLE001 — 그 칸만 모른다고 한다
        return None


async def _last_price(symbol: str) -> Decimal | None:
    rows = await _try(_cached("order-last", symbol, 3.0, lambda: toss.trades(symbol, 1)))
    if rows:
        return _dec(rows[0].get("price"))
    return None


async def _limits(symbol: str) -> tuple[Decimal | None, Decimal | None]:
    body = await _try(_cached("order-limits", symbol, 60.0, lambda: toss.price_limits(symbol)))
    if not isinstance(body, dict):
        return None, None
    return _dec(body.get("upperLimitPrice")), _dec(body.get("lowerLimitPrice"))


async def _fx() -> Decimal | None:
    body = await _try(_cached("order-fx", "USDKRW", 60.0, lambda: toss.exchange_rate("USD", "KRW")))
    if isinstance(body, dict):
        return _dec(body.get("rate") or body.get("exchangeRate") or body.get("baseRate"))
    return None


def _stock(rows: dict | None, symbol: str) -> dict:
    return (rows or {}).get(symbol) or {}


def _kr_won(amount: Decimal, cur: str, fx: Decimal | None) -> Decimal | None:
    if cur == "KRW":
        return amount
    return amount * fx if fx else None


async def _phase_note(market: str) -> tuple[dict | None, str | None]:
    ph = await _try(sessions.phase(market, int(time.time() * 1000)))
    if not isinstance(ph, dict):
        return None, None
    if ph.get("phase") in ("closed", "holiday"):
        nxt = ph.get("next") or {}
        when = ""
        if nxt.get("at"):
            import pandas as pd
            t = pd.Timestamp(nxt["at"], unit="ms", tz="UTC").tz_convert("Asia/Seoul")
            when = f" — 다음 {sessions_word(nxt.get('phase'))} {t.month}/{t.day} {t:%H:%M}"
        return ph, f"지금은 {'휴장일이에요' if ph.get('phase') == 'holiday' else '장이 닫힌 때예요'} — 토스가 받지 않거나 다음 장까지 기다리게 할 수 있어요{when}"
    return ph, None


def sessions_word(phase: str | None) -> str:
    return {"pre": "프리마켓", "open_auction": "시가 단일가", "regular": "정규장", "close_auction": "종가 단일가",
            "after": "애프터마켓", "day": "데이마켓"}.get(phase or "", "장")


async def preview(provider: str, symbol: str, side: str, kind: str, quantity: Any = None, price: Any = None,
                  amount: Any = None) -> dict:
    """새 주문 확인표. kind = limit·market·loc(미국 장마감 지정가). quantity 와 amount(미국 시장가 금액 주문, 달러) 중 하나."""
    market = PROVIDER_MARKET.get(provider)
    if not market:
        raise OrderProblem("토스 종목만 주문할 수 있어요")
    symbol = (symbol or "").strip()
    if not symbol or stockinfo.is_kr_symbol(symbol) != (market == "kr"):
        raise OrderProblem("종목과 시장이 맞지 않아요")
    if side not in SIDE_WORD:
        raise OrderProblem("매수·매도 중 하나여야 해요")
    if kind not in KIND_WORD:
        raise OrderProblem("지정가·시장가·장마감 지정가 중 하나여야 해요")
    if kind == "loc" and market != "us":
        raise OrderProblem("장마감 지정가는 미국 주식에만 있어요")
    cur = "KRW" if market == "kr" else "USD"
    q, p, amt = _dec(quantity), _dec(price), _dec(amount)
    problems: list[str] = []
    notes: list[str] = []
    if (q is None) == (amt is None):
        raise OrderProblem("수량과 금액 중 하나만 입력해 주세요")
    if amt is not None:
        if market != "us" or kind != "market":
            raise OrderProblem("금액으로 하는 주문은 미국 주식 시장가만 돼요")
        if amt <= 0:
            raise OrderProblem("금액은 0보다 커야 해요")
        if amt.as_tuple().exponent < -2:
            problems.append("금액은 센트(소수 둘째 자리)까지만 돼요")
    else:
        if q <= 0:
            raise OrderProblem("수량은 0보다 커야 해요")
        frac = q != q.to_integral_value()
        if frac and not (market == "us" and kind == "market" and side == "sell"):
            problems.append("소수점 수량은 미국 주식 시장가 매도에서만 돼요" + (" — 소수점으로 사려면 금액으로 입력해 주세요" if market == "us" and side == "buy" else ""))
        if frac and q.as_tuple().exponent < -6:
            problems.append("소수점 수량은 여섯째 자리까지만 돼요")
    if kind in ("limit", "loc"):
        if p is None or p <= 0:
            raise OrderProblem("지정가는 가격을 넣어야 해요")
        if market == "kr" and p != p.to_integral_value():
            problems.append("국내 주식 가격은 원 단위 정수예요")
    elif p is not None:
        p = None   # 시장가에는 가격을 싣지 않는다(토스가 400)

    seq = await account._seq()
    rows, last, limits, warns, opened, fees, fx, ph_note = await asyncio.gather(
        _try(_cached("stock-row", symbol, 600.0, lambda: toss.stock_info([symbol]))),
        _last_price(symbol), _limits(symbol) if market == "kr" else _none2(),
        _try(_cached("order-warn", symbol, 60.0, lambda: toss.warnings(symbol))),
        _try(desk.view(seq)), _try(_cached("acct-fees", str(seq), desk.FEE_TTL, lambda: toss.commissions(seq))),
        _fx(), _phase_note(market))
    info = _stock(rows, symbol)
    name = stockinfo.name(symbol) or info.get("name") or symbol
    stype = info.get("securityType")
    upper, lower = limits
    phase, closed_note = ph_note
    if closed_note:
        notes.append(closed_note)
    standing = stockinfo.standing_of(info) if info else None
    if standing and standing.get("kind") in ("suspended", "delisted", "otc", "liquidation"):
        notes.append({"suspended": "거래정지 중인 종목이에요 — 토스가 받지 않을 수 있어요", "delisted": "상장폐지된 종목이에요",
                      "otc": "장외로 옮긴 종목이라 시세가 없어요", "liquidation": "정리매매 중인 종목이에요"}[standing["kind"]])
    for w in warns or []:
        word = WARN_WORDS.get(str(w.get("warningType")))
        if word and word not in notes:
            notes.append(word)

    # 가격 — 호가 단위·상하한가
    if p is not None:
        tick = tick_of(market, p, stype)
        if tick is not None and p % tick != 0:
            lo, hi = nearest(p, tick)
            problems.append(f"가격이 호가 단위({money(tick, cur)})에 안 맞아요 — 가까운 값 {money(lo, cur)} · {money(hi, cur)}")
        if upper is not None and p > upper:
            problems.append(f"상한가 {money(upper, cur)}보다 높아요")
        if lower is not None and p < lower:
            problems.append(f"하한가 {money(lower, cur)}보다 낮아요")
    est = p if p is not None else last
    if kind == "market" and side == "buy" and market == "kr" and upper is not None:
        notes.append(f"시장가 매수는 토스가 상한가({money(upper, cur)}) 기준으로 금액을 잡아 둘 수 있어요")

    # 금액·수수료
    fee_rate = (desk.fees_of(fees) if fees else {}).get(market)
    gross = (q * est) if (q is not None and est is not None) else amt
    fee = (gross * Decimal(str(fee_rate))) if (gross is not None and fee_rate is not None) else None
    total = None if gross is None else (gross + (fee or 0) if side == "buy" else gross - (fee or 0))

    # 계좌 — 매수 가능 금액·판매 가능 수량·반대쪽 대기 주문
    cash = await _try(_cached("acct-cash", f"{seq}:{cur}", desk.CASH_TTL, lambda: toss.buying_power(seq, cur)))
    sellable = None
    if side == "buy":
        if cash is not None and total is not None and Decimal(str(cash)) < total:
            # 국내 지정가는 원화 현금이 곧 한도라 토스가 반드시 거절한다 — 확인표에서 막는다(실계좌 확인표에서 눌리던 것).
            # 시장가(토스가 상한가로 잡는다)·달러(원화 자동 환전이 있을 수 있다)는 토스가 다시 재므로 알리기만.
            if market == "kr" and kind == "limit":
                problems.append(f"매수 가능 금액({money(cash, cur)})이 모자라요 — 예상 필요 금액 {money(total, cur)}. 수량을 줄여 주세요")
            else:
                notes.append(f"매수 가능 금액 {money(cash, cur)}보다 커요 — 토스가 받지 않을 수 있어요")
    else:
        sellable = await desk.sellable(seq, symbol)
        if sellable is None:
            notes.append("판매 가능 수량을 못 읽었어요 — 토스가 정해요")
        elif q is not None and q > Decimal(str(sellable)):
            problems.append(f"판매 가능 수량 {qty_word(Decimal(str(sellable)))}보다 많아요")
    other = "sell" if side == "buy" else "buy"
    if any(o["symbol"] == symbol and o["side"] == other for o in ((opened or {}).get("orders") or [])):
        problems.append(f"같은 종목에 {SIDE_WORD[other]} 체결 대기 주문이 있어요 — 토스는 반대쪽 대기 주문이 있으면 받지 않아요. 그 주문을 먼저 취소해 주세요")

    # 1억·30억
    won = _kr_won(total, cur, fx) if total is not None else None
    high = won is not None and won >= HIGH_VALUE_KRW
    if won is not None and won >= MAX_KRW:
        problems.append("한 번에 넣을 수 있는 최대 금액(30억 원)을 넘어요")
    if won is None and cur == "USD" and total is not None and total >= 60_000:
        high = True   # 환율을 못 읽었을 때는 넉넉히 — 확인 표시를 한 번 더 받는 쪽이 안전하다

    body: dict[str, Any] = {"clientOrderId": f"ml-{uuid.uuid4().hex[:30]}", "symbol": symbol, "side": side.upper(),
                            "orderType": "MARKET" if kind == "market" else "LIMIT"}
    if kind == "loc":
        body["timeInForce"] = "CLS"
    if q is not None:
        body["quantity"] = _plain(q)
    else:
        body["orderAmount"] = _plain(amt)
    if p is not None:
        body["price"] = _plain(p)
    what = f"{name} {qty_word(q) if q is not None else money(amt, cur) + '어치'} {KIND_WORD[kind]}{' ' + money(p, cur) if p is not None else ''} {SIDE_WORD[side]}"
    summary = {"what": what, "symbol": symbol, "name": name, "market": market, "currency": cur, "side": side, "kind": kind,
               "quantity": float(q) if q is not None else None, "price": float(p) if p is not None else None,
               "amount": float(amt) if amt is not None else None, "last": float(last) if last is not None else None,
               "estimate": {"price": float(est) if est is not None else None, "gross": _fl(gross), "fee": _fl(fee),
                            "feeRate": fee_rate, "total": _fl(total), "won": _fl(won) if cur == "USD" else None},
               "cash": cash, "sellable": sellable, "limits": {"upper": _fl(upper), "lower": _fl(lower)},
               "phase": (phase or {}).get("phase"), "tax": "매도하면 세금(증권거래세 등)이 체결 때 따로 빠져요" if side == "sell" and market == "kr" else None}
    out = {"ok": not problems, "summary": summary, "problems": problems, "notes": notes, "highValue": high}
    if not problems:
        out["ticket"], out["ttl"] = _new_ticket("create", body, summary, high)
    return out


async def _none2() -> tuple[None, None]:
    return None, None


def _fl(v: Decimal | None) -> float | None:
    return None if v is None else float(v)


WARN_WORDS = {
    "LIQUIDATION_TRADING": "정리매매 중인 종목이에요", "OVERHEATED": "단기과열 종목으로 지정돼 있어요",
    "INVESTMENT_WARNING": "투자경고 종목이에요", "INVESTMENT_RISK": "투자위험 종목이에요",
    "VI_STATIC_AND_DYNAMIC": "지금 변동성 완화장치(VI)가 걸려 있어요", "VI_STATIC": "지금 정적 VI가 걸려 있어요",
    "VI_DYNAMIC": "지금 동적 VI가 걸려 있어요", "STOCK_WARRANTS": "신주인수권 종목이에요",
}


async def _open_order(ref: str) -> tuple[int, str, dict]:
    seq = await account._seq()
    oid = desk.order_id_of(ref)
    view = await desk.view(seq)
    row = next((o for o in (view.get("orders") or []) if o.get("ref") == ref), None)
    if not oid or not row:
        raise OrderProblem("그 대기 주문을 찾지 못했어요 — 이미 체결·취소됐거나 화면이 오래됐어요(목록이 곧 새로 읽혀요)")
    if row.get("status") in ("PENDING_CANCEL", "PENDING_REPLACE"):
        raise OrderProblem("토스가 이 주문의 " + ("취소" if row["status"] == "PENDING_CANCEL" else "정정") + "를 처리하는 중이에요 — 끝나면 목록이 바뀌어요")
    return seq, oid, row


async def preview_cancel(ref: str) -> dict:
    seq, oid, row = await _open_order(ref)
    cur = row.get("currency") or "KRW"
    name = row.get("name") or stockinfo.name(row["symbol"]) or row["symbol"]
    left = Decimal(str(row.get("quantity") or 0)) - Decimal(str(row.get("filled") or 0))
    what = f"{name} {SIDE_WORD[row['side']]} 대기 주문 취소 — 남은 {qty_word(left)}{' · ' + money(row.get('price'), cur) if row.get('price') else ''}"
    summary = {"what": what, "symbol": row["symbol"], "name": name, "side": row["side"], "currency": cur, "left": float(left)}
    notes = [f"이미 체결된 {qty_word(Decimal(str(row['filled'])))}는 그대로예요"] if row.get("filled") else []
    tid, exp = _new_ticket("cancel", {}, summary, False, oid)
    return {"ok": True, "summary": summary, "problems": [], "notes": notes, "highValue": False, "ticket": tid, "ttl": exp}


async def preview_modify(ref: str, kind: str, price: Any = None, quantity: Any = None) -> dict:
    seq, oid, row = await _open_order(ref)
    market = "kr" if stockinfo.is_kr_symbol(row["symbol"]) else "us"
    cur = row.get("currency") or ("KRW" if market == "kr" else "USD")
    if kind not in ("limit", "market"):
        raise OrderProblem("정정은 지정가·시장가로만 돼요")
    p, q = _dec(price), _dec(quantity)
    problems: list[str] = []
    left = Decimal(str(row.get("quantity") or 0)) - Decimal(str(row.get("filled") or 0))
    body: dict[str, Any] = {"orderType": kind.upper()}
    if market == "kr":
        q = q if q is not None else left
        if q <= 0 or q != q.to_integral_value():
            problems.append("국내 주식 정정 수량은 1주 이상 정수예요")
        elif q > left:
            problems.append(f"남은 수량 {qty_word(left)}보다 늘릴 수 없어요 — 수량을 늘리려면 새 주문을 넣어 주세요")
        body["quantity"] = _plain(q)
    else:
        if q is not None:
            problems.append("미국 주식 주문은 가격만 정정할 수 있어요")
        if kind != "limit":
            problems.append("미국 주식 주문은 가격만 정정할 수 있어요 — 시장가로는 바꿀 수 없어요")
    if kind == "limit":
        if p is None or p <= 0:
            raise OrderProblem("지정가로 정정하려면 가격을 입력해 주세요")
        rows = await _try(_cached("stock-row", row["symbol"], 600.0, lambda: toss.stock_info([row["symbol"]])))
        tick = tick_of(market, p, _stock(rows, row["symbol"]).get("securityType"))
        if tick is not None and p % tick != 0:
            lo, hi = nearest(p, tick)
            problems.append(f"가격이 호가 단위({money(tick, cur)})에 안 맞아요 — 가까운 값 {money(lo, cur)} · {money(hi, cur)}")
        if market == "kr":
            upper, lower = await _limits(row["symbol"])
            if upper is not None and p > upper:
                problems.append(f"상한가 {money(upper, cur)}보다 높아요")
            if lower is not None and p < lower:
                problems.append(f"하한가 {money(lower, cur)}보다 낮아요")
        body["price"] = _plain(p)
    name = row.get("name") or stockinfo.name(row["symbol"]) or row["symbol"]
    before = f"{KIND_WORD.get(row.get('kind') or 'limit', '지정가')}{' ' + money(row.get('price'), cur) if row.get('price') else ''} · 남은 {qty_word(left)}"
    after = f"{KIND_WORD[kind]}{' ' + money(p, cur) if p is not None else ''} · {qty_word(q) if q is not None else '수량 그대로 ' + qty_word(left)}"
    what = f"{name} {SIDE_WORD[row['side']]} 대기 주문 정정 — {before} → {after}"
    gross = (q or left) * (p if p is not None else Decimal(str(row.get("price") or 0)))
    fx = await _fx() if cur == "USD" else None
    won = _kr_won(gross, cur, fx)
    high = won is not None and won >= HIGH_VALUE_KRW
    if won is not None and won >= MAX_KRW:
        problems.append("한 번에 넣을 수 있는 최대 금액(30억 원)을 넘어요")
    summary = {"what": what, "symbol": row["symbol"], "name": name, "side": row["side"], "currency": cur, "before": before, "after": after}
    out = {"ok": not problems, "summary": summary, "problems": problems,
           "notes": ["정정하면 토스가 새 주문 번호로 바꿔요 — 목록에서 새 줄로 보여요"], "highValue": high}
    if not problems:
        out["ticket"], out["ttl"] = _new_ticket("modify", body, summary, high, oid)
    return out


def _forget_account() -> None:
    """주문이 나간 뒤 계좌 묵힘을 버린다 — 다음 화면 읽기가 새 대기 주문·현금·보유를 본다."""
    for key in [k for k in list(_cache) if k[0] in ("acct-orders", "acct-closed", "acct-cash", "acct-sellable", "account-hold", "acct-cond")]:
        _cache.pop(key, None)
    for key in [k for k in list(_cache) if k[0] == "account-tx"]:
        account.stale_history(key[1])               # 시장가는 바로 체결된다 — 실현수익·들임 딱지도 다음 읽기에 새로(29단계)


def _log(row: dict) -> None:
    path = LOG.with_name("orders.virtual.jsonl") if toss.virtual() else LOG    # 가상 주문을 실제 주문 기록에 섞지 않는다
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("a", encoding="utf-8") as f:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
    except OSError:
        pass


async def confirm(ticket: str, high_ok: bool = False) -> dict:
    """확인표 그대로 토스에 보낸다. 확인표는 한 번만 쓴다."""
    t = _tickets.pop(ticket or "", None)
    if not t and ticket in _used:
        raise OrderProblem("이 확인표는 이미 썼어요 — 같은 확인표로 두 번 보내지 않아요. 결과는 바로 위 한 줄과 체결 대기에서 봐 주세요")
    if not t or t["expires"] < time.time():
        raise OrderProblem("확인표 시간(2분)이 지났어요 — 새 확인표를 받아 주세요")
    if t["high"] and not high_ok:
        _tickets[ticket] = t      # 표시만 빠졌으니 그대로 돌려 둔다
        raise OrderProblem("1억 원 이상 주문은 금액 확인 표시가 있어야 해요")
    now = time.time()
    for k in [k for k, at in _used.items() if at < now - 3600]:
        _used.pop(k, None)
    _used[ticket] = now
    seq = await account._seq()
    body = dict(t["body"])
    if t["high"] and t["kind"] not in ("cancel", "ccancel"):
        body["confirmHighValueOrder"] = True
    stamp = time.strftime("%Y-%m-%dT%H:%M:%S%z")
    try:
        if t["kind"] == "create":
            res = await toss.create_order(seq, body)
        elif t["kind"] == "modify":
            res = await toss.modify_order(seq, t["orderId"], body)
        elif t["kind"] == "cancel":
            res = await toss.cancel_order(seq, t["orderId"])
        elif t["kind"] == "ccreate":       # 조건주문(28단계, 확인표는 `factory/conditional.py`)
            res = await toss.create_conditional(seq, body)
        elif t["kind"] == "cmodify":
            res = await toss.modify_conditional(seq, t["orderId"], body)
        else:
            res = await toss.cancel_conditional(seq, t["orderId"])
    except toss.TossOrderError as err:
        _forget_account()
        words = words_of(err)
        _log({"at": stamp, "kind": t["kind"], "what": t["summary"]["what"], "ok": False, "code": err.code, "requestId": err.request_id})
        return {"ok": False, "message": words, "code": err.code}
    except Exception:  # noqa: BLE001 — 보낸 뒤 무슨 일이 났는지 모른다: '다시 된다' 라고 하면 같은 주문이 두 번 나간다
        _forget_account()
        _log({"at": stamp, "kind": t["kind"], "what": t["summary"]["what"], "ok": None, "code": "unknown"})
        return {"ok": False, "code": "unknown",
                "message": "토스의 답을 확인하지 못했어요 — 들어갔을 수 있으니 다시 넣기 전에 체결 대기·조건주문 목록을 먼저 봐요"}
    _forget_account()
    if t["kind"] in ("ccreate", "cmodify", "ccancel"):
        new_ref = desk.cref_of(str(res["conditionalOrderId"])) if res.get("conditionalOrderId") and t["kind"] != "ccancel" else None
    else:
        new_ref = desk.ref_of(str(res.get("orderId"))) if res.get("orderId") else None
    done = {"create": "토스에 주문을 넣었어요", "modify": "토스에 정정을 넣었어요", "cancel": "토스에 취소를 넣었어요",
            "ccreate": "토스에 조건주문을 걸었어요", "cmodify": "토스에 조건주문 고치기를 넣었어요", "ccancel": "토스에 조건주문 취소를 넣었어요"}[t["kind"]]
    _log({"at": stamp, "kind": t["kind"], "what": t["summary"]["what"], "ok": True, "ref": new_ref})
    return {"ok": True, "message": f"{done} — {t['summary']['what']}", "ref": new_ref}
