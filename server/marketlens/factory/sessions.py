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
_bodies: dict[tuple[str, str], tuple[float, dict]] = {}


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


async def _body(market: str, now_ms: int) -> dict | None:
    """토스 장 운영 정보 원문(10분 묵힘). 실패는 묵히지 않는다. 정규장 창(`_windows`)과 근무 단계(`phase`)가 같은 원문을 쓴다."""
    code = CALENDAR.get(market)
    if code is None or not toss.client.configured:
        return None
    date = pd.Timestamp(now_ms, unit="ms", tz="UTC").tz_convert("Asia/Seoul").date().isoformat()
    key = (market, date)
    hit = _bodies.get(key)
    # 가상 토스는 시계를 손잡이로 바꾼다(`/__virtual/clock`) — 묵히면 바꾼 시계가 10분 늦게 보인다
    if hit and not toss.virtual() and time.monotonic() - hit[0] < TTL:
        return hit[1]
    try:
        body = await asyncio.wait_for(toss.market_calendar(code, date), TIMEOUT)
    except Exception:                                           # noqa: BLE001
        return None
    _bodies[key] = (time.monotonic(), body)
    return body


async def _windows(market: str, now_ms: int) -> tuple[list[tuple[int, int]], bool] | None:
    body = await _body(market, now_ms)
    return None if body is None else windows_of(body)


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


# ── 근무 단계 — 물류센터가 지금 어떤 근무인가(docs/FACTORY.md 20단계) ─────────────────────────
# 정규장만 보던 `state` 와 달리 장 앞뒤까지 가른다. 화면은 이 단계로 불·사람·셔터를 정한다.
#   pre           프리마켓(국내 NXT 08:00~) · 미국 프리마켓 — 야간조, 거래가 난 레인만 움직인다
#   open_auction  시가 단일가(국내 08:50~09:00) — 아침 조회: 모여 있고 벨트는 멈춤, 트럭은 줄 선다
#   regular       정규장 — 전 레인 가동
#   close_auction 종가 단일가(국내 15:20~15:30) — 마감 종, 벨트 멈춤
#   after         애프터마켓(국내 시간외·NXT, 미국) — 거래가 난 레인만 소수 인원
#   day           미국 데이마켓(토스 주간거래 — 한국 낮, 미국 밤) — 야간조처럼
#   closed        그 밖 — 소등·셔터·경비 순찰
#   holiday       오늘이 평일 휴장일 — 정문에 휴무 표지
PHASES = ("pre", "open_auction", "regular", "close_auction", "after", "day", "closed", "holiday")


def _span(seg: dict | None, start_key="startTime", end_key="endTime") -> tuple[int, int] | None:
    if not seg or not seg.get(start_key) or not seg.get(end_key):
        return None
    return _ms(seg[start_key]), _ms(seg[end_key])


def segments_of(body: dict, market: str) -> list[tuple[int, int, str]]:
    """토스 장 운영 정보 → (시작, 끝, 단계) 목록. 세 영업일 전부, 시각순. 단일가 구간은 세션 안에서 잘라 낸다."""
    out: list[tuple[int, int, str]] = []
    result = body.get("result") or {}
    for day in ("previousBusinessDay", "today", "nextBusinessDay"):
        info = result.get(day) or {}
        src = (info.get("integrated") or {}) if market == "kr" else info
        if not src:
            continue
        pre, reg, aft = src.get("preMarket"), src.get("regularMarket"), src.get("afterMarket")
        if (p := _span(pre)):
            auction = pre.get("singlePriceAuctionStartTime")
            cut = _ms(auction) if auction else p[1]
            out += [(p[0], cut, "pre")] + ([(cut, p[1], "open_auction")] if cut < p[1] else [])
        if (r := _span(reg)):
            auction = reg.get("singlePriceAuctionStartTime")
            cut = _ms(auction) if auction else r[1]
            out += [(r[0], cut, "regular")] + ([(cut, r[1], "close_auction")] if cut < r[1] else [])
        if (a := _span(aft)):
            out.append((a[0], a[1], "after"))
        if market == "us" and (d := _span(info.get("dayMarket"))):
            out.append((d[0], d[1], "day"))
    return sorted(set(out))


async def phase(market: str | None, now_ms: int) -> dict:
    """{phase, until, next: {phase, at} | None, source}. 토스에 못 닿으면 정규장만 아는 계산으로 내려가 밝힌다."""
    market = market or ""
    body = await _body(market, now_ms)
    if body is None:
        s = await state(market, now_ms)
        return {"phase": "regular" if s["marketOpen"] else "closed", "until": None,
                "next": {"phase": "regular", "at": s["nextOpen"]} if s["nextOpen"] else None, "source": s["source"]}
    segs = segments_of(body, market)
    now = next(((a, b, k) for a, b, k in segs if a <= now_ms < b), None)
    after = [(a, k) for a, _, k in segs if a > now_ms]
    nxt = {"phase": after[0][1], "at": after[0][0]} if after else None
    if now:
        return {"phase": now[2], "until": now[1], "next": nxt, "source": "toss"}
    _, holiday = windows_of(body)
    weekday = pd.Timestamp(now_ms, unit="ms", tz="UTC").tz_convert("Asia/Seoul").weekday() < 5
    return {"phase": "holiday" if holiday and weekday else "closed", "until": nxt["at"] if nxt else None,
            "next": nxt, "source": "toss"}
