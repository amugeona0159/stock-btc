"""창밖 날씨 — 공장 바깥은 **시장 전체**다(`docs/FACTORY.md` 15단계). 시세는 **토스로만** 받는다.

공장 안(라인·명판의 %)은 내 종목이 말하고, 창밖·지도의 날씨는 그 종목이 속한 시장이 말한다.
그래서 "시장은 맑은데 내 종목은 내렸다" 가 한 화면에 보인다. 손익을 한 번 더 칠하는 게 아니다.

토스가 주는 것만 쓴다(사용자 기준 — 거래하는 곳과 같은 숫자):
- 코스피·코스닥: 토스 시장 지표 API(`toss.indicator_closes`) — 지수 그대로.
- 미국: 토스에는 미국 지수가 없다. 토스에서 거래되는 **지수 ETF** 로 대신한다 — 나스닥 상장 → QQQ(나스닥100),
  뉴욕·아멕스 상장 → SPY(S&P 500). ETF 라는 사실을 `proxy` 로 밝히고 화면도 적는다.
- 일본·코인: 토스에 데이터가 없다 → **날씨를 안 그린다**(빈 하늘). 다른 출처로 메우지 않는다.

- 어느 시장인지는 **상장 시장**으로 고른다(토스 종목 기본 정보 `/api/v1/stocks` 의 `market`, 야후 심볼은 접미사).
  전체 목록을 기다리지 않고 한 번에 받아서 첫 요청부터 맞는다. 그래도 모르면 지역 기본값 + `guessed`.
- 일봉의 마지막 두 종가. 장중이면 마지막 봉이 오늘이라 토스 앱의 '오늘 등락' 과 같은 말이고,
  장이 닫혀 있으면 지난 장의 날씨다.
"""
from __future__ import annotations

import asyncio
import time

import pandas as pd

from ..providers import get as get_provider
from ..providers import toss
from . import sessions

INDEXES: dict[str, dict] = {
    "KOSPI": {"source": "indicator", "symbol": "KOSPI", "name": "코스피", "market": "kr"},
    "KOSDAQ": {"source": "indicator", "symbol": "KOSDAQ", "name": "코스닥", "market": "kr"},
    "NASDAQ": {"source": "toss_us", "symbol": "QQQ", "name": "나스닥100", "proxy": "QQQ", "market": "us"},
    "SP500": {"source": "toss_us", "symbol": "SPY", "name": "S&P 500", "proxy": "SPY", "market": "us"},
}
ZONE = {"kr": "Asia/Seoul", "us": "America/New_York"}
# 시장(`ProviderInfo.market`) → 상장 시장을 모를 때의 지수. 토스에 없는 시장(jp·crypto)은 적지 않는다.
DEFAULT = {"kr": "KOSPI", "us": "NASDAQ"}
THRESHOLD = 0.5            # ±0.5%
TTL = 60.0
LOOKUP_TIMEOUT = 5.0

_cache: dict[str, tuple[float, dict]] = {}
_listings: dict[str, str] = {}      # 종목 → 상장 시장. 상장 시장은 거의 안 바뀌어 서버가 떠 있는 동안 들고 있는다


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


async def _learn_listings(symbols: list[str]) -> None:
    """모르는 종목의 상장 시장을 토스 종목 기본 정보로 한 번에 받는다. 실패하면 이번엔 짐작으로 가고 다음 요청에 다시."""
    unknown = [x for x in dict.fromkeys(symbols) if x not in _listings]
    if not unknown:
        return
    try:
        _listings.update(await asyncio.wait_for(toss.stock_markets(unknown), LOOKUP_TIMEOUT))
    except Exception:                                           # noqa: BLE001
        pass


def _market_of(provider: str) -> str | None:
    try:
        return get_provider(provider).info.market or ""
    except Exception:                                           # noqa: BLE001
        return None


def index_of(provider: str, symbol: str) -> tuple[str | None, bool]:
    """(지수 키, 짐작인가). 토스에 그 시장 지수가 없으면 (None, False). `_learn_listings` 뒤에 부른다."""
    market = _market_of(provider)
    if market is None:
        return None, True
    if market not in DEFAULT:
        return None, False                                      # 일본·코인 — 토스에 없다
    key = _by_suffix(symbol) or _from_listing(_listings.get(symbol, ""))
    return (key, False) if key else (DEFAULT[market], True)


async def _daily(spec: dict) -> list[tuple[str, float]]:
    """(현지 날짜, 종가), 오래된 것부터."""
    if spec["source"] == "indicator":
        return await toss.indicator_daily(spec["symbol"], 3)
    frame = await get_provider(spec["source"]).history(spec["symbol"], "1d", 3)
    # 일봉 ts 는 현지 달력 날짜를 UTC 자정으로 찍는다(저장소 약속) — 그대로 날짜로 읽는다.
    return [(pd.Timestamp(t, unit="ms").date().isoformat(), float(c)) for t, c in zip(frame["ts"], frame["close"])]


async def _index_quote(key: str) -> dict:
    now = time.monotonic()
    if key in _cache and now - _cache[key][0] < TTL:
        return _cache[key][1]
    spec = INDEXES[key]
    row: dict = {"key": key, "name": spec["name"], "symbol": spec["symbol"], "source": "toss",
                 "proxy": spec.get("proxy")}
    try:
        bars = await asyncio.wait_for(_daily(spec), 10.0)
        closes = [c for _, c in bars]
        change = (closes[-1] / closes[-2] - 1.0) * 100.0 if len(closes) >= 2 and closes[-2] else None
        now_ms = int(time.time() * 1000)
        today = pd.Timestamp(now_ms, unit="ms", tz="UTC").tz_convert(ZONE[spec["market"]]).date().isoformat()
        # 몇 일 장의 날씨인지 밝힌다 — 닫힌 날 '오늘' 이라고 하면 지난 장을 오늘처럼 읽는다.
        row.update({"change": change, "weather": weather_of(change), "day": bars[-1][0] if bars else None,
                    "isToday": bool(bars) and bars[-1][0] == today,
                    "open": (await sessions.state(spec["market"], now_ms))["marketOpen"]})
    except Exception as exc:                                    # noqa: BLE001
        row.update({"change": None, "weather": None, "error": str(exc)[:80] or type(exc).__name__})
        return row                                              # 실패는 묵히지 않는다 — 다음 요청에 다시
    _cache[key] = (now, row)
    return row


async def outside(pairs: list[tuple[str, str]], markets: list[str]) -> dict:
    """종목마다 어느 지수인지 + 그 지수들(과 지역 기본 지수)의 오늘 날씨."""
    await _learn_listings([s for p, s in pairs if _market_of(p) in DEFAULT and not _by_suffix(s)])
    found = [index_of(p, s) for p, s in pairs]
    items = {f"{p}:{s}": {"index": k, "guessed": g} for (p, s), (k, g) in zip(pairs, found)}
    keys = {v["index"] for v in items.values() if v["index"]} | {DEFAULT[m] for m in markets if m in DEFAULT}
    rows = await asyncio.gather(*[_index_quote(k) for k in sorted(keys)])
    return {"items": items, "indexes": {r["key"]: r for r in rows}, "defaults": DEFAULT}
