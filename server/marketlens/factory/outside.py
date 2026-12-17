"""창밖 날씨 — 공장 바깥은 **시장 전체**다(`docs/FACTORY.md` 15단계). 시세는 **토스로만** 받는다.

공장 안(라인·명판의 %)은 내 종목이 말하고, 창밖·지도의 날씨는 그 종목이 속한 시장이 말한다.
그래서 "시장은 맑은데 내 종목은 내렸다" 가 한 화면에 보인다. 손익을 한 번 더 칠하는 게 아니다.

토스가 주는 것만 쓴다(사용자 기준 — 거래하는 곳과 같은 숫자):
- 코스피·코스닥: 토스 시장 지표 API(`toss.indicator_closes`) — 지수 그대로.
- 미국: 토스에는 미국 지수가 없다. 토스에서 거래되는 **지수 ETF** 로 대신한다 — 나스닥 상장 → QQQ(나스닥100),
  뉴욕·아멕스 상장 → SPY(S&P 500). ETF 라는 사실을 `proxy` 로 밝히고 화면도 적는다.
- 일본·코인: 토스에 데이터가 없다 → **날씨를 안 그린다**(빈 하늘). 다른 출처로 메우지 않는다.

- 어느 시장인지는 **상장 시장**으로 고른다(토스 종목 기본 정보 — `stockinfo.py` 가 이름과 함께 기억, 야후 심볼은 접미사).
  전체 목록을 기다리지 않고 한 번에 받아서 첫 요청부터 맞는다. 그래도 모르면 지역 기본값 + `guessed`.
- 일봉의 마지막 두 종가(날씨). 최근 `DAYS` 개 종가와 지수 수준(`last`)도 같이 준다 — 공장 전광판이 그린다. 장중이면 마지막 봉이 오늘이라 토스 앱의 '오늘 등락' 과 같은 말이고,
  장이 닫혀 있으면 지난 장의 날씨다.
"""
from __future__ import annotations

import asyncio
import time

import pandas as pd

from ..providers import get as get_provider
from ..providers import toss
from . import sessions, stockinfo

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
DAYS = 20                  # 사무실 전광판에 그릴 최근 일봉 수(종가 선)
TTL = 60.0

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


def _market_of(provider: str) -> str | None:
    try:
        return get_provider(provider).info.market or ""
    except Exception:                                           # noqa: BLE001
        return None


def index_of(provider: str, symbol: str) -> tuple[str | None, bool]:
    """(지수 키, 짐작인가). 토스에 그 시장 지수가 없으면 (None, False). `stockinfo.learn` 뒤에 부른다."""
    market = _market_of(provider)
    if market is None:
        return None, True
    if market not in DEFAULT:
        return None, False                                      # 일본·코인 — 토스에 없다
    key = _by_suffix(symbol) or _from_listing(stockinfo.listing(symbol))
    return (key, False) if key else (DEFAULT[market], True)


async def _daily(spec: dict) -> list[tuple[str, float]]:
    """(현지 날짜, 종가), 오래된 것부터."""
    if spec["source"] == "indicator":
        return await toss.indicator_daily(spec["symbol"], DAYS)
    frame = await get_provider(spec["source"]).history(spec["symbol"], "1d", DAYS)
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
        # 지수 수준과 최근 종가들 — 공장 전광판이 '지금 열린 시장' 의 흐름을 그린다(장중이면 마지막이 진행 중 값).
        row.update({"change": change, "weather": weather_of(change), "day": bars[-1][0] if bars else None,
                    "last": closes[-1] if closes else None, "closes": closes[-DAYS:],
                    "isToday": bool(bars) and bars[-1][0] == today,
                    "open": (await sessions.state(spec["market"], now_ms))["marketOpen"],
                    # 장 단계 — 미국 일봉은 프리마켓부터 오늘 봉이 생긴다. 정규장이 닫혔다는 것만 보고 「오늘 마감」이라 쓰면
                    # 아직 열리지도 않은 장을 끝난 장으로 읽는다(실계좌 앱 홈에서 봄). 화면이 이걸 보고 「프리마켓」이라 적는다.
                    "phase": (await sessions.phase(spec["market"], now_ms))["phase"]})
    except Exception as exc:                                    # noqa: BLE001
        row.update({"change": None, "weather": None, "error": str(exc)[:80] or type(exc).__name__})
        return row                                              # 실패는 묵히지 않는다 — 다음 요청에 다시
    _cache[key] = (now, row)
    return row


async def outside(pairs: list[tuple[str, str]], markets: list[str], wanted: list[str] | None = None) -> dict:
    """종목마다 어느 지수인지 + 그 지수들(과 지역 기본 지수, 이름으로 고른 지수)의 오늘 날씨.
    `wanted` 는 앱 홈의 시장 카드처럼 종목과 무관하게 지수를 늘어놓을 때 — 표에 없는 이름은 버린다."""
    await stockinfo.learn(pairs)
    found = [index_of(p, s) for p, s in pairs]
    items = {f"{p}:{s}": {"index": k, "guessed": g} for (p, s), (k, g) in zip(pairs, found)}
    keys = {v["index"] for v in items.values() if v["index"]} | {DEFAULT[m] for m in markets if m in DEFAULT} \
        | {k for k in (wanted or []) if k in INDEXES}
    rows = await asyncio.gather(*[_index_quote(k) for k in sorted(keys)])
    return {"items": items, "indexes": {r["key"]: r for r in rows}, "defaults": DEFAULT}
