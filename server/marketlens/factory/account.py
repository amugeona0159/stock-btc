"""내 실제 계좌 → 공장(docs/FACTORY.md 21단계). **읽기만** 한다 — 주문 API 는 이 파일에서 부르지 않는다.

사용자(2026-12-14): "실제 보유만 … 주식 거래의 모든 걸 방치형 게임처럼 나타내지만 결국 실 거래가 이루어지는 거지."
그래서 공장의 라인·명판·사무실 수익판·배당·금고가 전부 토스 계좌에서 온다. 매매는 토스 앱에서 하고, 그 결과가 여기 나타난다.

- 계좌번호(`accountNo`)는 서버 밖으로 내보내지 않는다. 쓰는 건 `accountSeq` 하나고, 그것도 화면에 안 준다.
- 금액은 토스가 준 그대로(통화별). 원화·달러를 더하지 않는다 — 합친 손익률만 토스가 원화 환산해 준 값(`rate`)을 그대로 쓴다.
- 실현손익은 토스가 주지 않는다. 거래내역의 매수·매도를 **이동평균**으로 따라가 계산하고, 값을 모르는 입고(증권 이체)가
  끼면 `partial` 로 밝힌다 — 모르는 걸 0 으로 메우면 그럴듯한 거짓 숫자가 된다.
- 묵힘: 계좌 목록 1시간 · 보유 20초 · 거래내역 10분. 같은 것을 동시에 물으면 한 번만 부른다(`floor._cached`).
"""
from __future__ import annotations

import asyncio
import datetime as dt
from typing import Any

from ..providers import toss
from .floor import _cached

SEQ_TTL = 3600.0
HOLD_TTL = 20.0
TX_TTL = 600.0
MAX_PAGES = 40          # 100건 × 40쪽 — 그 이상은 잘랐다고 밝힌다
TX_TIMEOUT = 60.0      # 거래내역 전부 읽기 상한(쪽마다 한 번씩 부른다)
FIRST_WAIT = 0.3       # 화면 요청이 거래내역을 기다려 주는 최대 시간 — 넘으면 다음 요청에 묵힌 값이 나간다(2.5 → 0.3: 첫 화면이 라인을 먼저 그리게)
PROVIDER = {"KR": "toss_kr", "US": "toss_us"}


def _f(v: Any) -> float | None:
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def _side(price: Any, key: str) -> float | None:
    return _f((price or {}).get(key)) if isinstance(price, dict) else None


def overview_of(h: dict) -> dict:
    """토스 보유 요약(HoldingsOverview) → 공장이 쓰는 모양. 시장(국내 원화·미국 달러)마다 따로, 전체 손익률은 토스 환산 값."""
    def market(key: str) -> dict | None:
        invested = _side(h.get("totalPurchaseAmount"), key)
        value = _side((h.get("marketValue") or {}).get("amount"), key)
        pnl = _side((h.get("profitLoss") or {}).get("amount"), key)
        daily = _side((h.get("dailyProfitLoss") or {}).get("amount"), key)
        if invested is None and value is None:
            return None
        return {"currency": key.upper(), "invested": invested, "value": value, "pnl": pnl,
                "pnlRate": (pnl / invested) if pnl is not None and invested else None, "daily": daily}
    items = []
    for it in h.get("items") or []:
        country = str(it.get("marketCountry") or "").upper()
        mv, pl, dpl = it.get("marketValue") or {}, it.get("profitLoss") or {}, it.get("dailyProfitLoss") or {}
        items.append({
            "provider": PROVIDER.get(country, "toss_kr"), "symbol": it.get("symbol"), "name": it.get("name"),
            "market": country.lower() or None, "currency": it.get("currency"),
            "quantity": _f(it.get("quantity")), "last": _f(it.get("lastPrice")), "avg": _f(it.get("averagePurchasePrice")),
            "invested": _f(mv.get("purchaseAmount")), "value": _f(mv.get("amount")),
            "pnl": _f(pl.get("amount")), "pnlRate": _f(pl.get("rate")),
            "daily": _f(dpl.get("amount")), "dailyRate": _f(dpl.get("rate")),
        })
    items.sort(key=lambda x: (x["market"] != "kr", -(x["value"] or 0)))
    pl, dpl = h.get("profitLoss") or {}, h.get("dailyProfitLoss") or {}
    return {
        "markets": {k: v for k, v in (("kr", market("krw")), ("us", market("usd"))) if v},
        "all": {"pnlRate": _f(pl.get("rate")), "dailyRate": _f(dpl.get("rate"))},
        "items": items,
    }


def income_of(txs: list[dict], year: int, month: int) -> dict:
    """거래내역(어느 순서든) → 올해·이달 배당, 올해 실현손익(이동평균). 통화별로 따로 더한다.

    배당은 세후 정산액(`netAmount`, 없으면 `amount − tax`). 실현손익 = (매도 단가 − 그때 평균단가) × 수량 − 수수료·세금.
    취소 내역은 건너뛴다(토스가 원거래를 이미 목록에서 뺐다). 미결제 매매도 체결된 것이라 넣는다."""
    div_y: dict[str, float] = {}
    div_m: dict[str, float] = {}
    real: dict[str, float] = {}
    partial: set[str] = set()
    book: dict[tuple, tuple[float, float]] = {}      # (통화, 심볼) → (수량, 평균단가)

    def when(t: dict) -> str:
        return str(t.get("transactionTime") or t.get("settlementDate") or "")
    for t in sorted((t for t in txs if not t.get("isCancellation")), key=when):
        kind, cur, sym = t.get("transactionType"), str(t.get("currency") or "KRW"), t.get("symbol")
        day = str(t.get("settlementDate") or "")[:10]
        if kind == "DIVIDEND":
            net = _f(t.get("netAmount"))
            if net is None:
                net = (_f(t.get("amount")) or 0.0) - (_f(t.get("tax")) or 0.0)
            if day[:4] == str(year):
                div_y[cur] = div_y.get(cur, 0.0) + net
                if day[:7] == f"{year}-{month:02d}":
                    div_m[cur] = div_m.get(cur, 0.0) + net
            continue
        qty, price = _f(t.get("quantity")), _f(t.get("filledPrice"))
        if not sym or qty is None or qty <= 0:
            continue
        key = (cur, sym)
        held, avg = book.get(key, (0.0, 0.0))
        if kind == "BUY" and price is not None:
            cost = (_f(t.get("commission")) or 0.0)
            book[key] = (held + qty, (held * avg + qty * price + cost) / (held + qty))
        elif kind == "SECURITIES_TRANSFER_IN":
            book[key] = (held + qty, avg)                # 들어온 값을 모른다 — 이 종목의 실현손익은 어림이 된다
            partial.add(cur)
        elif kind == "SECURITIES_TRANSFER_OUT":
            book[key] = (max(0.0, held - qty), avg)
        elif kind == "SELL" and price is not None:
            if held + 1e-9 < qty:
                partial.add(cur)                         # 산 기록보다 많이 팔았다 — 앞쪽 내역이 잘렸다
            fees = (_f(t.get("commission")) or 0.0) + (_f(t.get("tax")) or 0.0)
            if day[:4] == str(year):
                real[cur] = real.get(cur, 0.0) + (price - avg) * qty - fees
            book[key] = (max(0.0, held - qty), avg)
    r = lambda d: {k: round(v, 4) for k, v in d.items()}   # noqa: E731
    return {"year": year, "month": month, "dividends": r(div_y), "monthDividends": r(div_m),
            "realized": r(real), "partial": sorted(partial)}


RECENT_DAYS = 30


def activity_of(txs: list[dict], now: dt.datetime, days: int = RECENT_DAYS) -> dict:
    """종목마다 — 최근 `days` 일에 산 수량·판 수량·마지막 매매 시각, 올해 받은 배당(통화별, 세후). 공장의 납품·출하 딱지와 라인 옆 동전.

    취소는 건너뛴다. 날짜는 체결 시각(`transactionTime`), 없으면 결제일."""
    since = (now - dt.timedelta(days=days)).date().isoformat()
    out: dict[str, dict] = {}
    for t in txs:
        if t.get("isCancellation") or not t.get("symbol"):
            continue
        kind, sym = t.get("transactionType"), str(t["symbol"])
        day = str(t.get("transactionTime") or t.get("settlementDate") or "")[:10]
        row = out.setdefault(sym, {"bought": 0.0, "sold": 0.0, "lastTrade": None, "dividends": {}})
        if kind == "DIVIDEND" and day[:4] == str(now.year):
            net = _f(t.get("netAmount"))
            if net is None:
                net = (_f(t.get("amount")) or 0.0) - (_f(t.get("tax")) or 0.0)
            cur = str(t.get("currency") or "KRW")
            row["dividends"][cur] = round(row["dividends"].get(cur, 0.0) + net, 4)
        elif kind in ("BUY", "SELL") and day >= since:
            row["bought" if kind == "BUY" else "sold"] += _f(t.get("quantity")) or 0.0
            if not row["lastTrade"] or day > row["lastTrade"]:
                row["lastTrade"] = day
    return {k: v for k, v in out.items() if v["bought"] or v["sold"] or v["dividends"]}


async def _seq() -> int:
    accs = await _cached("account", "list", SEQ_TTL, toss.accounts)
    if not accs:
        raise LookupError("토스 계좌가 없다")
    return int(accs[0]["accountSeq"])


async def _history(seq: int) -> tuple[list[dict], bool]:
    async def pull() -> tuple[list[dict], bool]:
        out: list[dict] = []
        cursor = None
        for _ in range(MAX_PAGES):
            page = await toss.transactions(seq, cursor=cursor)
            out += page.get("transactions") or []
            if not page.get("hasNext") or not page.get("nextCursor"):
                return out, False
            cursor = page["nextCursor"]
        return out, True
    return await _cached("account-tx", str(seq), TX_TTL, pull, timeout=TX_TIMEOUT)


async def view(now: dt.datetime | None = None) -> dict:
    """공장 한 장 — {available, reason?, markets, all, items, income, orders, conditional, cash, fees}. 실패는 사람 말 한 줄로."""
    if not toss.client.configured:
        return {"available": False, "reason": "토스 키가 없어 계좌를 읽지 못했다."}
    now = now or dt.datetime.now(dt.timezone(dt.timedelta(hours=9)))
    try:
        seq = await _seq()
        h = await _cached("account-hold", str(seq), HOLD_TTL, lambda: toss.holdings(seq))
    except Exception:  # noqa: BLE001 — 원문(계좌·토큰 정보가 섞일 수 있다)은 내보내지 않는다
        return {"available": False, "reason": "지금은 토스 계좌에 닿지 않는다 — 잠시 뒤 다시 읽는다."}
    out = {"available": True, **overview_of(h)}
    from . import desk                       # 대기 주문·조건주문·현금·수수료(22단계) — 보유와 같이 읽되 실패해도 보유는 낸다
    papers = asyncio.create_task(desk.view(seq))
    try:
        # 거래내역은 쪽이 많아 처음엔 오래 걸린다 — 보유는 바로 내고, 내역은 뒤에서 끝까지 읽어 묵혀 둔다(shield).
        txs, cut = await asyncio.wait_for(asyncio.shield(_history(seq)), FIRST_WAIT)
        out["income"] = {**income_of(txs, now.year, now.month), "truncated": cut}
        out["activity"] = activity_of(txs, now)
    except asyncio.TimeoutError:
        out["income"] = None
        out["incomeLoading"] = True
    except Exception:  # noqa: BLE001
        out["income"] = None
    out.update(await papers)
    return out
