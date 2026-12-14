"""창밖 날씨 — 공장 바깥은 **시장 전체**다(`docs/FACTORY.md` 15단계).

공장 안(라인·명판의 %)은 내 종목이 말하고, 창밖·지도의 날씨는 그 종목이 속한 시장 지수가 말한다.
그래서 "시장은 맑은데 내 종목은 내렸다" 가 한 화면에 보인다. 손익을 한 번 더 칠하는 게 아니다.

- 어느 지수인지는 **상장 시장**으로 고른다: 코스피 종목 → 코스피, 코스닥 종목 → 코스닥, 나스닥 상장 → 나스닥,
  뉴욕·아멕스 상장 → S&P 500, 일본 → 닛케이 225(화면 이름 「닛케이」), 코인 → 비트코인(코인 시장 전체를 대표하는 지수가 키 없이는 없다).
- 상장 시장을 모르면 지역 기본값으로 간다 — 지어내지 않고 `guessed` 로 밝힌다.
- 시세는 지수 일봉의 마지막 두 종가. 장이 닫혀 있으면 지난 장의 날씨다.
"""
from __future__ import annotations

import asyncio
import time

from ..providers import get as get_provider

INDEXES: dict[str, dict] = {
    "KOSPI": {"provider": "yahoo", "symbol": "^KS11", "name": "코스피"},
    "KOSDAQ": {"provider": "yahoo", "symbol": "^KQ11", "name": "코스닥"},
    "NASDAQ": {"provider": "yahoo", "symbol": "^IXIC", "name": "나스닥"},
    "SP500": {"provider": "yahoo", "symbol": "^GSPC", "name": "S&P 500"},
    "NIKKEI": {"provider": "yahoo_jp", "symbol": "^N225", "name": "닛케이"},
    "BTC": {"provider": "upbit", "symbol": "KRW-BTC", "name": "비트코인"},
}
# 시장(`ProviderInfo.market`) → 상장 시장을 모를 때의 지수
DEFAULT = {"kr": "KOSPI", "us": "NASDAQ", "jp": "NIKKEI", "crypto": "BTC"}
THRESHOLD = 0.5            # 지도 날씨와 같은 문턱(±0.5%)
TTL = 60.0
LOOKUP_TIMEOUT = 2.5

_cache: dict[str, tuple[float, dict]] = {}


def weather_of(change: float | None) -> str | None:
    if change is None:
        return None
    return "sun" if change > THRESHOLD else "rain" if change < -THRESHOLD else "cloud"


def _by_suffix(symbol: str) -> str | None:
    s = symbol.upper()
    if s.endswith(".KQ"):
        return "KOSDAQ"
    if s.endswith(".KS"):
        return "KOSPI"
    if s.endswith(".T"):
        return "NIKKEI"
    return None


def _from_listing(listing: str) -> str | None:
    listing = listing.upper()
    if listing in ("KOSPI", "KOSDAQ", "NASDAQ"):
        return listing
    if listing in ("NYSE", "AMEX"):
        return "SP500"
    return None


async def index_of(provider: str, symbol: str) -> tuple[str | None, bool]:
    """(지수 키, 짐작인가). 시장을 모르는 프로바이더면 (None, True)."""
    try:
        p = get_provider(provider)
    except Exception:                                           # noqa: BLE001
        return None, True
    market = p.info.market
    if market == "crypto":
        return "BTC", False
    key = _by_suffix(symbol)
    if key:
        return key, False
    if p.info.lists_symbols:
        try:
            items = await asyncio.wait_for(p.catalog(), LOOKUP_TIMEOUT)
            hit = next((i for i in items if i.get("symbol") == symbol), None)
            key = _from_listing(str(hit.get("market", ""))) if hit else None
            if key:
                return key, False
        except Exception:                                       # noqa: BLE001
            pass
    return DEFAULT.get(market or ""), True


async def _index_quote(key: str) -> dict:
    now = time.monotonic()
    if key in _cache and now - _cache[key][0] < TTL:
        return _cache[key][1]
    spec = INDEXES[key]
    row: dict = {"key": key, "name": spec["name"], "symbol": spec["symbol"]}
    try:
        frame = await asyncio.wait_for(get_provider(spec["provider"]).history(spec["symbol"], "1d", 3), 10.0)
        closes = [float(v) for v in frame["close"].tolist()]
        change = (closes[-1] / closes[-2] - 1.0) * 100.0 if len(closes) >= 2 and closes[-2] else None
        row.update({"change": change, "weather": weather_of(change)})
    except Exception as exc:                                    # noqa: BLE001
        row.update({"change": None, "weather": None, "error": str(exc)[:80] or type(exc).__name__})
        return row                                              # 실패는 묵히지 않는다 — 다음 요청에 다시
    _cache[key] = (now, row)
    return row


async def outside(pairs: list[tuple[str, str]], markets: list[str]) -> dict:
    """종목마다 어느 지수인지 + 그 지수들(과 지역 기본 지수)의 오늘 날씨."""
    found = await asyncio.gather(*[index_of(p, s) for p, s in pairs])
    items = {f"{p}:{s}": {"index": k, "guessed": g} for (p, s), (k, g) in zip(pairs, found)}
    keys = {v["index"] for v in items.values() if v["index"]} | {DEFAULT[m] for m in markets if m in DEFAULT}
    rows = await asyncio.gather(*[_index_quote(k) for k in sorted(keys)])
    return {"items": items, "indexes": {r["key"]: r for r in rows}, "defaults": DEFAULT}
