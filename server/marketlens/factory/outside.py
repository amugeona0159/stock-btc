"""창밖 날씨 — 공장 바깥은 **시장 전체**다(`docs/FACTORY.md` 15단계). 시세는 **토스로만** 받는다.

공장 안(라인·명판의 %)은 내 종목이 말하고, 창밖·지도의 날씨는 그 종목이 속한 시장이 말한다.
그래서 "시장은 맑은데 내 종목은 내렸다" 가 한 화면에 보인다. 손익을 한 번 더 칠하는 게 아니다.

토스가 주는 것만 쓴다(사용자 기준 — 거래하는 곳과 같은 숫자):
- 코스피·코스닥: 토스 시장 지표 API(`toss.indicator_closes`) — 지수 그대로.
- 미국: 토스에는 미국 지수가 없다. 토스에서 거래되는 **지수 ETF** 로 대신한다 — 나스닥 상장 → QQQ(나스닥100),
  뉴욕·아멕스 상장 → SPY(S&P 500). ETF 라는 사실을 `proxy` 로 밝히고 화면도 적는다.
- 일본·코인: 토스에 데이터가 없다 → **날씨를 안 그린다**(빈 하늘). 다른 출처로 메우지 않는다.

- 어느 시장인지는 **상장 시장**으로 고른다(토스 종목 목록의 `market`, 야후 심볼은 접미사).
  모르면 지역 기본값으로 가고 `guessed` 로 밝힌다.
- 일봉의 마지막 두 종가. 장중이면 마지막 봉이 오늘이라 토스 앱의 '오늘 등락' 과 같은 말이고,
  장이 닫혀 있으면 지난 장의 날씨다.
"""
from __future__ import annotations

import asyncio
import time

from ..providers import get as get_provider
from ..providers import toss

INDEXES: dict[str, dict] = {
    "KOSPI": {"source": "indicator", "symbol": "KOSPI", "name": "코스피"},
    "KOSDAQ": {"source": "indicator", "symbol": "KOSDAQ", "name": "코스닥"},
    "NASDAQ": {"source": "toss_us", "symbol": "QQQ", "name": "나스닥100", "proxy": "QQQ"},
    "SP500": {"source": "toss_us", "symbol": "SPY", "name": "S&P 500", "proxy": "SPY"},
}
# 시장(`ProviderInfo.market`) → 상장 시장을 모를 때의 지수. 토스에 없는 시장(jp·crypto)은 적지 않는다.
DEFAULT = {"kr": "KOSPI", "us": "NASDAQ"}
THRESHOLD = 0.5            # ±0.5%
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
    return None


def _from_listing(listing: str) -> str | None:
    listing = listing.upper()
    if listing in ("KOSPI", "KOSDAQ", "NASDAQ"):
        return listing
    if listing in ("NYSE", "AMEX"):
        return "SP500"
    return None


async def _listing(market: str, symbol: str) -> str | None:
    """토스 종목 목록에서 상장 시장. 목록이 차가우면 None — 적재는 끊기지 않고 계속돼 다음 요청엔 있다."""
    key = {"kr": "toss_kr", "us": "toss_us"}.get(market)
    if not key:
        return None
    try:
        p = get_provider(key)
        items = await asyncio.wait_for(p.catalog(), LOOKUP_TIMEOUT)
        hit = next((i for i in items if i.get("symbol") == symbol), None)
        return _from_listing(str(hit.get("market", ""))) if hit else None
    except Exception:                                           # noqa: BLE001
        return None


async def index_of(provider: str, symbol: str) -> tuple[str | None, bool]:
    """(지수 키, 짐작인가). 토스에 그 시장 지수가 없으면 (None, False)."""
    try:
        market = get_provider(provider).info.market or ""
    except Exception:                                           # noqa: BLE001
        return None, True
    if market not in DEFAULT:
        return None, False                                      # 일본·코인 — 토스에 없다
    key = _by_suffix(symbol) or await _listing(market, symbol)
    return (key, False) if key else (DEFAULT[market], True)


async def _closes(spec: dict) -> list[float]:
    if spec["source"] == "indicator":
        return await toss.indicator_closes(spec["symbol"], 3)
    frame = await get_provider(spec["source"]).history(spec["symbol"], "1d", 3)
    return [float(v) for v in frame["close"].tolist()]


async def _index_quote(key: str) -> dict:
    now = time.monotonic()
    if key in _cache and now - _cache[key][0] < TTL:
        return _cache[key][1]
    spec = INDEXES[key]
    row: dict = {"key": key, "name": spec["name"], "symbol": spec["symbol"], "source": "toss",
                 "proxy": spec.get("proxy")}
    try:
        closes = await asyncio.wait_for(_closes(spec), 10.0)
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
