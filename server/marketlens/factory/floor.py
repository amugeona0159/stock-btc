"""물류센터 바닥 — 레인 하나(가진 종목 하나)가 **지금** 어떤지 토스 시세로 잰다(docs/FACTORY.md 20단계).

화면(`web/src/world`)은 이 값을 그리기만 한다. 옮기는 규칙은 여기 한 곳:

- **체결 하나 = 벨트 위 상자 하나.** 체결량을 그 종목 최근 체결의 중앙값으로 나눠 S·M·L(1배 이하·3배 미만·그 이상).
- **사는 쪽/파는 쪽은 추정**(틱 규칙): 직전 체결보다 높으면 '오름 체결'(사는 쪽이 올라가 샀다) = 입고,
  낮으면 '내림 체결' = 출고, 같으면 바로 앞 방향을 잇는다. 토스 체결 자료에 매수/매도 표시가 없어서다 — `estimate` 로 밝힌다.
- **호가 잔량 = 도크 앞에 줄 선 트럭.** 매수 잔량 합(입고 쪽 줄)·매도 잔량 합(출고 쪽 줄). 트럭 수는 둘의 비율로 0~4대.
- **상·하한가 근처 = 도크 만차/막힘.** 지금 값이 상한가의 1% 안이면 `near: "upper"`(사려는 트럭이 줄만 서고 안 들어간다),
  하한가 1% 안이면 `"lower"`. 미국은 제한이 없어 늘 null.
- **유의사항 = 그 레인에 노란 안전 테이프.** 코드는 그대로 넘기고 이름은 아는 것만 붙인다(모르는 코드도 버리지 않는다).
- **VI(변동성 완화장치) 발동 = 비상 정지.** 그 레인 벨트가 멈추고 경광등이 돈다(`vi`). 거래소가 잠깐 단일가로 바꾸는 것이라
  공장에서는 '라인 일시 정지' 가 같은 일이다.
- **가동 여부.** 정규장이면 가동. 프리·애프터·데이마켓이면 **최근 5분 안에 실제 체결이 있었던 레인만** 가동 —
  "마감해도 거래되는 건 움직이고 아닌 건 멈춘다"(사용자) 를 목록이 아니라 체결로 정한다.

묵힘: 체결·호가 3초, 상하한가 60초, 유의사항 15초(VI 는 몇 초 안에 반영된다 — 스펙). 동시에 같은 종목을 물으면 한 번만 부른다(레인 8개가 토스 한도를 넘지 않게).
실패한 것은 `error` 로 남기고 그 항목만 비운다 — 조용히 빠지면 '거래가 없다' 로 읽힌다.
"""
from __future__ import annotations

import asyncio
import statistics
import time
from typing import Any, Awaitable, Callable

import pandas as pd

from ..providers import toss

FAST_TTL = 3.0
SLOW_TTL = 60.0
WARN_TTL = 15.0
ACTIVE_MS = 5 * 60_000        # 장 밖 근무에서 '지금 거래되는 레인' 으로 보는 최근 체결 간격
NEAR_LIMIT = 0.01             # 상·하한가 1% 안
TIMEOUT = 4.0
# 토스 스펙(`/stocks/{symbol}/warnings`)에 적힌 것만. 모르는 코드는 이름 없이 그대로 넘긴다(스펙: unknown code 허용).
WARN_NAMES = {
    "LIQUIDATION_TRADING": "정리매매", "OVERHEATED": "단기과열", "INVESTMENT_WARNING": "투자경고",
    "INVESTMENT_RISK": "투자위험", "VI_STATIC": "VI(정적)", "VI_DYNAMIC": "VI(동적)",
    "VI_STATIC_AND_DYNAMIC": "VI(정적·동적)", "STOCK_WARRANTS": "신주인수권",
}
VI = ("VI_STATIC", "VI_DYNAMIC", "VI_STATIC_AND_DYNAMIC")
EXTENDED = ("pre", "after", "day")

_cache: dict[tuple[str, str], tuple[float, Any]] = {}
_flight: dict[tuple[str, str], asyncio.Future] = {}


async def _cached(kind: str, symbol: str, ttl: float, fetch: Callable[[], Awaitable[Any]], timeout: float = TIMEOUT) -> Any:
    key = (kind, symbol)
    hit = _cache.get(key)
    if hit and time.monotonic() - hit[0] < ttl:
        return hit[1]
    if key in _flight:                                   # 같은 것을 이미 부르는 중이면 그 답을 같이 기다린다
        return await asyncio.shield(_flight[key])
    fut: asyncio.Future = asyncio.get_running_loop().create_future()
    _flight[key] = fut
    try:
        value = await asyncio.wait_for(fetch(), timeout)
        _cache[key] = (time.monotonic(), value)
        fut.set_result(value)
        return value
    except Exception as exc:                             # noqa: BLE001 — 실패는 묵히지 않는다
        fut.set_exception(exc)
        fut.exception()                                  # 기다리는 쪽이 없어도 경고가 안 나게
        raise
    finally:
        _flight.pop(key, None)


def _ms(stamp: str) -> int:
    return int(pd.Timestamp(stamp).tz_convert("UTC").timestamp() * 1000)


def ticks_of(rows: list[dict]) -> list[dict]:
    """토스 체결(최신부터) → 오래된 것부터 [{at, price, size(0·1·2), side(up·down·flat)}]. side 는 틱 규칙 추정."""
    seq = []
    for r in reversed(rows):
        try:
            seq.append((_ms(r["timestamp"]), float(r["price"]), float(r["volume"])))
        except (KeyError, TypeError, ValueError):
            continue
    if not seq:
        return []
    mid = statistics.median(v for _, _, v in seq) or 1.0
    out, last_side, prev = [], "flat", None
    for at, price, vol in seq:
        side = last_side if prev is None or price == prev else ("up" if price > prev else "down")
        last_side, prev = side, price
        ratio = vol / mid
        out.append({"at": at, "price": price, "size": 0 if ratio <= 1 else 1 if ratio < 3 else 2, "side": side})
    return out


def queues_of(book: dict) -> dict:
    """호가 잔량 → 도크 앞 줄. 매수 쪽이 두텁면 입고 줄이 길다. 0~4대."""
    def total(side: str) -> float:
        return sum(float(x.get("volume") or 0) for x in (book.get(side) or []))
    bid, ask = total("bids"), total("asks")
    if bid + ask <= 0:
        return {"bid": bid, "ask": ask, "inQueue": 0, "outQueue": 0}
    share = bid / (bid + ask)
    return {"bid": bid, "ask": ask, "inQueue": round(share * 4), "outQueue": round((1 - share) * 4)}


BOOK_TTL = 5.0
BOOK_LEVELS = 5


def book_of(book: dict) -> dict | None:
    """호가 한 장 → 게임에 쓰는 요약(24단계). 위아래 5호가 잔량·1호가·잔량 합. 비면 None.

    {bid, ask: 잔량 합(5호가까지), bidTop/askTop: {price, volume} | None, asks/bids: [잔량] 1호가부터, bidPx/askPx: [가격] 같은 순서, spread: 1호가 차이}
    가격 줄(`bidPx`/`askPx`)은 라인 상세의 호가 상자 탑이 층마다 값을 적고 내 주문 층을 금색으로 칠하는 데 쓴다(2026-12-17 ⑤).
    """
    def side(name: str) -> list[tuple[float, float]]:
        out = []
        for x in (book.get(name) or []):
            try:
                out.append((float(x.get("price")), float(x.get("volume") or 0)))
            except (TypeError, ValueError):
                continue
        return out
    asks = sorted(side("asks"))[:BOOK_LEVELS]                  # 낮은 매도 값부터 = 1호가부터
    bids = sorted(side("bids"), reverse=True)[:BOOK_LEVELS]    # 높은 매수 값부터
    if not asks and not bids:
        return None
    top = lambda r: {"price": r[0][0], "volume": r[0][1]} if r else None  # noqa: E731
    return {
        "bid": sum(v for _, v in bids), "ask": sum(v for _, v in asks),
        "bidTop": top(bids), "askTop": top(asks),
        "bids": [v for _, v in bids], "asks": [v for _, v in asks],
        "bidPx": [p for p, _ in bids], "askPx": [p for p, _ in asks],
        "spread": round(asks[0][0] - bids[0][0], 6) if asks and bids else None,
    }


async def books(symbols: list[str]) -> dict:
    """여러 종목 호가 요약 — {sym: 요약 | None}. 하나가 실패해도 나머지는 낸다."""
    async def one(sym: str):
        try:
            return book_of(await _cached("book", sym, BOOK_TTL, lambda: toss.orderbook(sym)))
        except Exception:  # noqa: BLE001
            return None
    got = await asyncio.gather(*(one(s) for s in symbols))
    return dict(zip(symbols, got))


def near_of(price: float | None, limits: dict) -> str | None:
    up, lo = limits.get("upperLimitPrice"), limits.get("lowerLimitPrice")
    if price is None:
        return None
    if up and price >= float(up) * (1 - NEAR_LIMIT):
        return "upper"
    if lo and price <= float(lo) * (1 + NEAR_LIMIT):
        return "lower"
    return None


async def _none() -> None:
    return None


async def lane(symbol: str, phase: str, now_ms: int, book: bool = True) -> dict:
    """한 레인의 지금. 항목마다 따로 실패할 수 있다(`errors`). `book=False` 면 호가를 안 부른다(`queues` 가 null)."""
    names = ("trades", "book", "limits", "warnings")
    calls = (
        _cached("trades", symbol, FAST_TTL, lambda: toss.trades(symbol)),
        _cached("book", symbol, FAST_TTL, lambda: toss.orderbook(symbol)) if book else _none(),
        _cached("limits", symbol, SLOW_TTL, lambda: toss.price_limits(symbol)),
        _cached("warnings", symbol, WARN_TTL, lambda: toss.warnings(symbol)),
    )
    got = await asyncio.gather(*calls, return_exceptions=True)
    errors = {n: str(v)[:80] or type(v).__name__ for n, v in zip(names, got) if isinstance(v, BaseException)}
    trades, book, limits, warns = (None if isinstance(v, BaseException) else v for v in got)
    ticks = ticks_of(trades or [])
    last = ticks[-1] if ticks else None
    recent = bool(last) and now_ms - last["at"] < ACTIVE_MS
    active = phase == "regular" or (phase in EXTENDED and recent)
    return {
        "active": active,
        "auction": phase in ("open_auction", "close_auction"),
        "ticks": ticks[-50:],          # 토스 체결 조회 최대 50 — 화면이 실제 박자대로 다시 푼다(23단계)
        "lastTrade": last["at"] if last else None,
        "queues": queues_of(book) if book is not None else None,
        "limit": None if limits is None else {
            "upper": limits.get("upperLimitPrice"), "lower": limits.get("lowerLimitPrice"),
            "near": near_of(last["price"] if last else None, limits)},
        "warnings": [{"code": w.get("warningType"), "name": WARN_NAMES.get(w.get("warningType") or "")}
                     for w in (warns or []) if w.get("warningType") not in VI],
        "vi": any(w.get("warningType") in VI for w in (warns or [])),
        "estimate": True,
        "errors": errors,
    }
