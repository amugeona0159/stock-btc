"""지금 장이 열려 있나 — **토스 장 운영 정보 기준**(`docs/FACTORY.md` 16단계).

`core/timeframe.market_open` 은 순수 함수라 주말만 안다(휴장일·조기 마감은 모른다). 지난 봉을 거르는 데는
그걸로 충분하다 — 휴일에는 봉 자체가 없다. 하지만 **"지금"** 을 묻는 곳(셔터·게임 체결·창밖 날씨)은 공휴일에
장이 열린 줄 알고 체결까지 해 버린다. 그 자리는 이 모듈이 답한다.

- 토스 `GET /api/v1/market-calendar/KR|US` 는 전일·당일·익일 3영업일의 **정규장 시작·마감 시각**을 준다.
  휴장이면 그날 세션이 null 이다. 조기 마감·서머타임도 그 시각에 이미 들어 있어 손으로 적을 게 없다.
- 지금이 세 정규장 창 중 하나 안이면 열림. 미국은 KST 날짜 기준이라 새벽 2시면 '전일' 창 안에 있다 — 그래서 셋 다 본다.
- 토스에 못 닿으면 순수 함수로 내려간다(주말만 아는 답). 그 사실을 `source` 로 밝힌다.
- 표를 저장하지 않는다. 달력은 계산이 아니라 받아 오는 것이고, 10분 묵힌다.
"""
from __future__ import annotations

import asyncio
import time

import pandas as pd

from ..core.timeframe import market_open, next_open_ms
from ..providers import toss

CALENDAR = {"kr": "KR", "us": "US"}
TTL = 600.0
TIMEOUT = 5.0

_cache: dict[tuple[str, str], tuple[float, tuple[list[tuple[int, int]], bool]]] = {}


def _ms(stamp: str) -> int:
    return int(pd.Timestamp(stamp).tz_convert("UTC").timestamp() * 1000)


def _regular(info: dict) -> dict | None:
    # 국내는 `integrated.regularMarket`, 미국은 `regularMarket` 바로 아래
    return (info.get("integrated") or {}).get("regularMarket") if "integrated" in info else info.get("regularMarket")


def windows_of(body: dict) -> tuple[list[tuple[int, int]], bool]:
    """토스 응답 → (정규장 (시작, 마감) ms 목록, 오늘이 휴장일인가). 휴장(null)인 날은 목록에서 빠진다."""
    out = []
    result = body.get("result") or {}
    for day in ("previousBusinessDay", "today", "nextBusinessDay"):
        reg = _regular(result.get(day) or {})
        if reg and reg.get("startTime") and reg.get("endTime"):
            out.append((_ms(reg["startTime"]), _ms(reg["endTime"])))
    today = result.get("today")
    return sorted(set(out)), bool(today) and not _regular(today)


async def _windows(market: str, now_ms: int) -> tuple[list[tuple[int, int]], bool] | None:
    code = CALENDAR.get(market)
    if code is None or not toss.client.configured:
        return None
    date = pd.Timestamp(now_ms, unit="ms", tz="UTC").tz_convert("Asia/Seoul").date().isoformat()
    key = (market, date)
    hit = _cache.get(key)
    if hit and time.monotonic() - hit[0] < TTL:
        return hit[1]
    try:
        body = await asyncio.wait_for(toss.market_calendar(code, date), TIMEOUT)
    except Exception:                                           # noqa: BLE001
        return None                                             # 실패는 묵히지 않는다
    found = windows_of(body)
    _cache[key] = (time.monotonic(), found)
    return found


async def state(market: str | None, now_ms: int) -> dict:
    """{marketOpen, nextOpen, source, holiday}. source = toss(장 운영 정보) | weekdays(주말만 아는 계산) | always(코인)."""
    market = market or ""
    got = await _windows(market, now_ms)
    if got is None:
        source = "weekdays" if market in CALENDAR or market == "jp" else "always"
        return {"marketOpen": market_open(market, now_ms), "nextOpen": next_open_ms(market, now_ms), "source": source,
                "holiday": False}
    wins, holiday = got
    is_open = any(a <= now_ms < b for a, b in wins)
    upcoming = [a for a, _ in wins if a > now_ms]
    # 주말은 '휴장일' 이라 부르지 않는다 — 평일에 쉬는 날만(사람이 '왜 닫혔지' 하는 날).
    weekday = pd.Timestamp(now_ms, unit="ms", tz="UTC").tz_convert("Asia/Seoul").weekday() < 5
    return {"marketOpen": is_open, "nextOpen": None if is_open else (min(upcoming) if upcoming else None),
            "source": "toss", "holiday": holiday and weekday and not is_open}
