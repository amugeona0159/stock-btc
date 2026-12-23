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
from ..providers.base import ProviderError
from .floor import _cache, _cached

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
        pnl_after = _side((h.get("profitLoss") or {}).get("amountAfterCost"), key)
        return {"currency": key.upper(), "invested": invested, "value": value, "pnl": pnl,
                "pnlRate": (pnl / invested) if pnl is not None and invested else None, "daily": daily,
                # 세금·수수료 공제 후(지금 다 팔면 받을 값 — 토스가 셈한 그대로, 26단계 7차)
                "valueAfter": _side((h.get("marketValue") or {}).get("amountAfterCost"), key), "pnlAfter": pnl_after,
                "pnlRateAfter": (pnl_after / invested) if pnl_after is not None and invested else None}
    items, unknown = [], []
    for it in h.get("items") or []:
        country = str(it.get("marketCountry") or "").upper()
        if country not in PROVIDER:      # 토스 명세: "unknown enum 허용" — 모르는 나라를 국장으로 그리면 틀린다. 빼고 밝힌다.
            unknown.append(country or "?")
            continue
        mv, pl, dpl = it.get("marketValue") or {}, it.get("profitLoss") or {}, it.get("dailyProfitLoss") or {}
        items.append({
            "provider": PROVIDER[country], "symbol": it.get("symbol"), "name": it.get("name"),
            "market": country.lower() or None, "currency": it.get("currency"),
            "quantity": _f(it.get("quantity")), "last": _f(it.get("lastPrice")), "avg": _f(it.get("averagePurchasePrice")),
            "invested": _f(mv.get("purchaseAmount")), "value": _f(mv.get("amount")),
            "pnl": _f(pl.get("amount")), "pnlRate": _f(pl.get("rate")),
            "daily": _f(dpl.get("amount")), "dailyRate": _f(dpl.get("rate")),
            "valueAfter": _f(mv.get("amountAfterCost")), "pnlAfter": _f(pl.get("amountAfterCost")), "pnlRateAfter": _f(pl.get("rateAfterCost")),
            "cost": {"commission": _f((it.get("cost") or {}).get("commission")), "tax": _f((it.get("cost") or {}).get("tax"))} if it.get("cost") else None,
        })
    items.sort(key=lambda x: (x["market"] != "kr", -(x["value"] or 0)))
    pl, dpl = h.get("profitLoss") or {}, h.get("dailyProfitLoss") or {}
    return {
        "markets": {k: v for k, v in (("kr", market("krw")), ("us", market("usd"))) if v},
        "all": {"pnlRate": _f(pl.get("rate")), "dailyRate": _f(dpl.get("rate")), "pnlRateAfter": _f(pl.get("rateAfterCost"))},
        "items": items,
        **({"unknownMarkets": sorted(set(unknown)), "unknownCount": len(unknown)} if unknown else {}),
    }


NON_STOCK = ("OPTION", "BOND")


def relink(txs: list[dict]) -> list[dict]:
    """티커가 바뀐 종목(예: 상장폐지 뒤 장외로 가며 SELX → SELXF)의 옛 거래를 지금 심볼로 잇는다.

    같은 ISIN 이면 같은 증권이다 — ISIN 마다 **가장 최근 거래의 심볼**을 지금 심볼로 보고 옛 줄의 심볼을 바꾼다.
    (국내 액면분할·병합은 반대로 ISIN 이 바뀌고 심볼이 같다 — 그건 심볼로 이미 이어진다.) 원본은 건드리지 않고 사본을 낸다."""
    def when(t: dict) -> str:
        return str(t.get("transactionTime") or t.get("settlementDate") or "")
    latest: dict[str, tuple[str, str]] = {}
    for t in txs:
        isin, sym = t.get("isinCode"), t.get("symbol")
        if isin and sym and (isin not in latest or when(t) > latest[isin][0]):
            latest[isin] = (when(t), str(sym))
    out = []
    for t in txs:
        isin, sym = t.get("isinCode"), t.get("symbol")
        if isin in latest and sym and str(sym) != latest[isin][1]:
            t = {**t, "symbol": latest[isin][1], "formerSymbol": sym}
        out.append(t)
    return out


def income_of(txs: list[dict], year: int, month: int) -> dict:
    """거래내역(어느 순서든) → 올해·이달 배당, 올해 실현손익(이동평균). 통화별로 따로 더한다.

    배당은 세후 정산액(`netAmount`, 없으면 `amount − tax`). 실현손익 = (매도 단가 − 그때 평균단가) × 수량 − 수수료·세금.
    취소 내역은 건너뛴다(토스가 원거래를 이미 목록에서 뺐다). 미결제 매매도 체결된 것이라 넣는다.
    **옵션·채권 매매는 실현손익에 넣지 않는다** — 옵션은 1계약 = 100주 승수, 채권은 액면 단위라 이 계산(단가 × 수량)이 맞지 않는다.
    뺀 것이 있으면 `skipped` 에 상품군을 적어 화면이 밝힌다."""
    div_y: dict[str, float] = {}
    div_m: dict[str, float] = {}
    real: dict[str, float] = {}
    partial: set[str] = set()
    skipped: set[str] = set()
    # (통화, 심볼) → (산 값을 아는 수량, 그 평균단가, 산 값을 모르는 수량). 모르는 몫(옮겨 온 주식·내역 앞쪽이 잘린 것)을
    # 단가 0 으로 치면 판 돈 전체가 수익이 된다 — 가상 토스로 애플 10주를 팔아 보니 이익 $230 이 $1,783 으로 잡혔다(29단계).
    # 그래서 팔 때 **아는 몫만큼만** 더하고, 모르는 몫이 섞였으면 `partial`(어림)로 밝힌다.
    book: dict[tuple, tuple[float, float, float]] = {}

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
        if t.get("assetClass") in NON_STOCK and kind in ("BUY", "SELL", "SECURITIES_TRANSFER_IN", "SECURITIES_TRANSFER_OUT"):
            skipped.add(str(t["assetClass"]).lower())
            continue
        qty, price = _f(t.get("quantity")), _f(t.get("filledPrice"))
        if not sym or qty is None or qty <= 0:
            continue
        key = (cur, sym)
        known, avg, unknown = book.get(key, (0.0, 0.0, 0.0))
        total = known + unknown
        if kind == "BUY" and price is not None:
            cost = (_f(t.get("commission")) or 0.0)
            book[key] = (known + qty, (known * avg + qty * price + cost) / (known + qty), unknown)
        elif kind == "SECURITIES_TRANSFER_IN":
            book[key] = (known, avg, unknown + qty)      # 들어온 값을 모른다 — 이 종목의 실현손익은 어림이 된다
            partial.add(cur)
        elif kind == "SECURITIES_TRANSFER_OUT":
            share = min(1.0, qty / total) if total > 0 else 1.0
            book[key] = (known * (1 - share), avg, unknown * (1 - share))
        elif kind == "SELL" and price is not None:
            if unknown > 1e-9 or total + 1e-9 < qty:
                partial.add(cur)                         # 산 값을 모르는 몫이 섞였거나, 산 기록보다 많이 팔았다(앞쪽 내역이 잘렸다)
            sold_known = min(qty, total) * (known / total) if total > 0 else 0.0
            fees = (_f(t.get("commission")) or 0.0) + (_f(t.get("tax")) or 0.0)
            if day[:4] == str(year) and sold_known > 0:
                real[cur] = real.get(cur, 0.0) + (price - avg) * sold_known - fees * sold_known / qty
            share = min(1.0, qty / total) if total > 0 else 1.0
            book[key] = (known * (1 - share), avg, unknown * (1 - share))
    r = lambda d: {k: round(v, 4) for k, v in d.items()}   # noqa: E731
    return {"year": year, "month": month, "dividends": r(div_y), "monthDividends": r(div_m),
            "realized": r(real), "partial": sorted(partial), "skipped": sorted(skipped)}


RECENT_DAYS = 30


def activity_of(txs: list[dict], now: dt.datetime, days: int = RECENT_DAYS) -> dict:
    """종목마다 — 최근 `days` 일에 산 수량·판 수량·마지막 매매 시각, 올해 받은 배당(통화별, 세후). 공장의 납품·출하 딱지와 라인 옆 동전.

    취소는 건너뛴다. 날짜는 체결 시각(`transactionTime`), 없으면 결제일."""
    since = (now - dt.timedelta(days=days)).date().isoformat()
    out: dict[str, dict] = {}
    for t in txs:
        if t.get("isCancellation") or not t.get("symbol") or t.get("assetClass") in NON_STOCK:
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


CASH_KINDS = {   # 돈이 드나드는 거래(24단계 기송관) — 들어옴 +1, 나감 −1
    "DEPOSIT": 1, "WITHDRAWAL": -1, "EXCHANGE_IN": 1, "EXCHANGE_OUT": -1, "INTEREST": 1, "FEE": -1, "DIVIDEND": 1,
}
STOCK_MOVES = ("SECURITIES_TRANSFER_IN", "SECURITIES_TRANSFER_OUT")
FLOW_TTL = 60.0


def flows_of(txs: list[dict], now: dt.datetime, days: int = RECENT_DAYS) -> dict:
    """돈과 주식이 계좌를 드나든 길(24단계) — 기송관 캡슐·결제 대기 봉투·금고지기 말.

    - `unsettled`: 아직 결제 안 된 매매(토스 `settled=false`) — {side, symbol, quantity, amount, currency, date(예상 결제일)}
    - `recent`: 최근 `days` 일 통화별 합 — deposit·withdrawal·exchangeIn·exchangeOut·interest·fee·dividend·commission·tax
    - `last`: 결제된 돈·주식 이동 최신 8건 — {id, kind, dir(+1 들어옴/−1 나감), amount, currency, symbol, quantity, at}
    취소 내역(`isCancellation`)은 방향을 뒤집는다(입금 취소 = 나감)."""
    since = (now - dt.timedelta(days=days)).date().isoformat()
    unsettled, last = [], []
    recent: dict[str, dict[str, float]] = {}
    key = {"DEPOSIT": "deposit", "WITHDRAWAL": "withdrawal", "EXCHANGE_IN": "exchangeIn", "EXCHANGE_OUT": "exchangeOut",
           "INTEREST": "interest", "FEE": "fee", "DIVIDEND": "dividend"}
    for t in txs:
        kind = str(t.get("transactionType") or "")
        cur = str(t.get("currency") or "KRW")
        amt = _f(t.get("netAmount")) or _f(t.get("amount")) or 0.0
        day = str(t.get("transactionTime") or t.get("settlementDate") or "")[:10]
        if kind in ("BUY", "SELL") and t.get("settled") is False and not t.get("isCancellation"):
            unsettled.append({"side": kind.lower(), "symbol": t.get("symbol"), "quantity": _f(t.get("quantity")),
                              "amount": amt, "currency": cur, "date": t.get("settlementDate")})
            continue
        if not t.get("settled", True):
            continue
        if kind in CASH_KINDS or kind in STOCK_MOVES:
            sign = CASH_KINDS.get(kind, 1 if kind == "SECURITIES_TRANSFER_IN" else -1) * (-1 if t.get("isCancellation") else 1)
            if len(last) < 8:
                at = str(t.get("transactionTime") or t.get("settlementDate") or "")
                last.append({"id": f"{kind}|{at}|{cur}|{amt}|{t.get('symbol') or ''}", "kind": kind.lower(), "dir": sign,
                             "amount": amt, "currency": cur, "symbol": t.get("symbol"), "quantity": _f(t.get("quantity")), "at": at,
                             "fx": _f(t.get("exchangeRate"))})
        if day < since:
            continue
        row = recent.setdefault(cur, {})
        if kind in key:
            row[key[kind]] = round(row.get(key[kind], 0.0) + amt * (-1 if t.get("isCancellation") else 1), 4)
        row["commission"] = round(row.get("commission", 0.0) + (_f(t.get("commission")) or 0.0), 4)
        row["tax"] = round(row.get("tax", 0.0) + (_f(t.get("tax")) or 0.0), 4)
    return {"unsettled": unsettled, "recent": recent, "last": last}


async def flows(now: dt.datetime | None = None) -> dict | None:
    """거래내역 첫 쪽(미결제 먼저, 그다음 최신)만 1분 묵혀 읽는다 — 전체 내역(10분 묵힘)보다 빨리 새 입출금을 본다."""
    if not toss.client.configured:
        return None
    now = now or dt.datetime.now(dt.timezone(dt.timedelta(hours=9)))
    try:
        seq = await _seq()
        page = await _cached("account-flow", str(seq), FLOW_TTL, lambda: toss.transactions(seq))
    except Exception:  # noqa: BLE001 — 원문은 내보내지 않는다
        return None
    return flows_of(page.get("transactions") or [], now)


def pick_account(accs: list[dict], want: str | None = None) -> dict | None:
    """볼 계좌 하나. 토스 Open API 는 지금 종합매매(BROKERAGE)만 지원한다 — 해외파생·연금저축·RIA 계좌가 앞에 와도 건너뛴다.
    종합매매가 여럿이면 `want`(계좌 식별 키 `accountSeq`, 설정 `TOSS_ACCOUNT_SEQ`)가 고르고, 없으면 첫 종합매매. 유형이 비어 있으면 종합매매로 본다."""
    usable = [a for a in accs if str(a.get("accountType") or "BROKERAGE") == "BROKERAGE"]
    if not usable:   # 토스 명세: "unknown enum 허용" — 종합매매가 없을 때만, 주식이 아닌 해외파생을 뺀 다른(새) 유형으로 내려간다
        usable = [a for a in accs if str(a.get("accountType")) != "OVERSEAS_DERIVATIVES"]
    if want:
        for a in usable:
            if str(a.get("accountSeq")) == str(want):
                return a
    return usable[0] if usable else None


async def _seq() -> int:
    import os
    accs = await _cached("account", "list", SEQ_TTL, toss.accounts)
    acc = pick_account(accs or [], os.environ.get("TOSS_ACCOUNT_SEQ", "").strip() or None)
    if not acc:
        raise LookupError("토스 종합매매 계좌가 없어요")
    global _type
    _type = str(acc.get("accountType") or "BROKERAGE")
    return int(acc["accountSeq"])


_type = "BROKERAGE"
ACCOUNT_WORD = {"BROKERAGE": "종합매매", "OVERSEAS_DERIVATIVES": "해외파생", "PENSION_SAVINGS": "연금저축", "RESHORING_INVESTMENT": "RIA 계좌"}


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


_seen: dict[tuple[str, str], tuple] = {}   # (무엇, 계좌) → 지난번 본 모양 — 체결을 알아채는 표


def stale_history(seq: int | str) -> None:
    """거래내역·돈 길 묵힘을 '지났음' 으로만 표시한다 — 값은 남겨 다시 읽는 동안 `view` 가 지난 값을 보여 준다(읽는 중으로 사라지지 않게)."""
    k = str(seq)
    for kind in ("account-tx", "account-flow"):
        hit = _cache.get((kind, k))
        if hit:
            _cache[(kind, k)] = (float("-inf"), hit[1])


def _on_change(what: str, seq: int, sig: tuple) -> None:
    """체결 신호가 바뀌었으면 거래내역을 다시 읽게 한다(29단계, 가상 토스로 잡음).

    거래내역은 10분 묵힘이라, 팔고 나서도 실현수익·「들임·내보냄」 딱지·결제 대기가 최대 10분 옛 값이었다. 신호는 셋:
    주문을 넣은 직후(`order._forget_account`), 보유 수량(20초 묵힘), 대기 주문의 번호·체결 수량·상태(지정가가 체결돼 빠지는 것) —
    3주 사고 3주 팔면 보유 수량만으로는 안 바뀐 것처럼 보인다."""
    key = (what, str(seq))
    if key in _seen and _seen[key] != sig:
        stale_history(seq)
    _seen[key] = sig


async def view(now: dt.datetime | None = None) -> dict:
    """공장 한 장 — {available, reason?, markets, all, items, income, orders, conditional, cash, fees}. 실패는 사람 말 한 줄로."""
    if not toss.client.configured:
        return {"available": False, "setup": "keys", "reason": "토스 API 키가 없어 계좌를 연결하지 못했어요 — 공장 화면의 「토스 연결」에서 넣어 주세요."}
    now = now or dt.datetime.now(dt.timezone(dt.timedelta(hours=9)))
    try:
        seq = await _seq()
        h = await _cached("account-hold", str(seq), HOLD_TTL, lambda: toss.holdings(seq))
    except TimeoutError:
        # 공장은 토스를 몇 초만 기다린다(`floor.TIMEOUT`) — 그 시간 초과도 「늦어요」다(지시 17-5).
        return {"available": False, "reason": toss.SLOW_WORDS}
    except ProviderError as exc:
        # 토스 길이 만든 사람 말(인증 실패 → 출입증에서 키·IP, 늦음, 한도)은 그대로 낸다 — 무엇을 하면 되는지가 거기 있다(지시 17-5).
        # 원문은 없다: 이 말들은 `providers/toss.py` 가 지어 낸 문장뿐이다.
        return {"available": False, "reason": str(exc)}
    except Exception:  # noqa: BLE001 — 원문(계좌·토큰 정보가 섞일 수 있다)은 내보내지 않는다
        return {"available": False, "reason": "토스에 연결되지 않음 — 잠시 뒤 다시 시도해요."}
    _on_change("hold", seq, tuple(sorted((str(i.get("symbol")), str(i.get("quantity"))) for i in (h.get("items") or []) if isinstance(i, dict))))
    out = {"available": True, "accountType": ACCOUNT_WORD.get(_type, _type), **overview_of(h)}
    from . import desk                       # 대기 주문·조건주문·현금·수수료(22단계) — 보유와 같이 읽되 실패해도 보유는 낸다
    papers = asyncio.create_task(desk.view(seq))
    try:
        # 거래내역은 쪽이 많아 처음엔 오래 걸린다 — 보유는 바로 내고, 내역은 뒤에서 끝까지 읽어 묵혀 둔다(shield).
        fresh = asyncio.shield(_history(seq))
        try:
            txs, cut = await asyncio.wait_for(fresh, FIRST_WAIT)
        except asyncio.TimeoutError:
            # 10분 묵힘이 끝나 다시 읽는 중이면 지난 내역을 그대로 쓴다 — 버리면 10분마다 배당·실현·들임 꼬리표가 「읽는 중」으로 사라진다.
            # 다시 읽기는 뒤에서 계속돼(shield) 다음 요청부터 새 값이 나간다. 처음(지난 값 없음)일 때만 「읽는 중」.
            old = _cache.get(("account-tx", str(seq)))
            if old is None:
                raise
            txs, cut = old[1]
        txs = relink(txs)
        out["income"] = {**income_of(txs, now.year, now.month), "truncated": cut}
        out["activity"] = activity_of(txs, now)
    except asyncio.TimeoutError:
        out["income"] = None
        out["incomeLoading"] = True
    except Exception:  # noqa: BLE001
        out["income"] = None
    out.update(await papers)
    _on_change("orders", seq, tuple(sorted((str(o.get("ref")), str(o.get("filled")), str(o.get("status"))) for o in (out.get("orders") or []))))
    return out
