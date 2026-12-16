"""서킷브레이커 **추정**(31단계, 사용자 2026-12-17: "토스에서 발생하는 이벤트를 보고 … 팻말같은걸로 적거나 기계 망가진 것 같은 거").

토스 오픈 API 에는 서킷브레이커(시장 전체 매매 일시 정지)를 알려 주는 칸이 없다(VI·배당 입금뿐 — `toss_terms.json`).
그래서 토스가 주는 두 가지로 **어림**만 한다. 화면은 늘 「추정」이라 적는다 — 거래소가 걸었다고 확인한 게 아니다.

1. 지수가 기준선을 넘었나 — 전일 종가 대비(토스 시장 지표 일봉의 마지막 두 값, `outside._index_quote`).
   - 국내(코스피·코스닥 따로, 그 시장만 멈춘다): −8% 1단계 · −15% 2단계(각 20분 정지 뒤 10분 단일가) · −20% 3단계(그날 장 끝).
     1·2단계는 14:50 이후엔 걸리지 않는다.
   - 미국(S&P 500 — 토스에 지수가 없어 SPY 로 어림, 모든 거래소가 같이 멈춘다): −7% 1단계 · −13% 2단계(15분 정지) · −20% 3단계(그날 끝).
     1·2단계는 15:25(뉴욕) 이후엔 걸리지 않는다.
2. 그 시장의 체결이 멈췄나 — 체결이 가장 잦은 종목 하나의 최근 체결이 `QUIET_MS` 넘게 없다.
   1만 맞으면 「기준선을 넘었지만 거래는 돈다」(정지가 풀렸거나 아직 안 걸렸다). 둘 다 맞아야 「정지 추정」.
   기준선만 보면 20분 정지가 풀린 뒤에도 계속 정지라고 말하게 된다.

사이드카(선물 기준)는 토스에 선물 시세가 없어 어림하지 않는다. 정규장에서만 잰다. 30초 묵힘.
"""
from __future__ import annotations

import asyncio
import time

import pandas as pd

from ..providers import toss
from . import floor, outside, sessions

QUIET_MS = 120_000
TTL = 30.0
# 지수 → (시장, 단계표(기준 %, 단계), 체결을 볼 종목, 1·2단계 마감 시각(현지))
RULES: dict[str, dict] = {
    "KOSPI": {"market": "kr", "levels": ((-20.0, 3), (-15.0, 2), (-8.0, 1)), "pulse": "005930", "cutoff": (14, 50), "tz": "Asia/Seoul"},
    "KOSDAQ": {"market": "kr", "levels": ((-20.0, 3), (-15.0, 2), (-8.0, 1)), "pulse": "247540", "cutoff": (14, 50), "tz": "Asia/Seoul"},
    "SP500": {"market": "us", "levels": ((-20.0, 3), (-13.0, 2), (-7.0, 1)), "pulse": "SPY", "cutoff": (15, 25), "tz": "America/New_York"},
}
HALT_MIN = {"kr": 20, "us": 15}

_cache: dict[str, tuple[float, dict]] = {}


def level_of(change: float | None, levels: tuple[tuple[float, int], ...]) -> int:
    """전일 대비 % → 넘은 단계(0 = 안 넘음)."""
    if change is None:
        return 0
    return next((lv for line, lv in levels if change <= line), 0)


def judge(key: str, change: float | None, last_trade_ms: int | None, now_ms: int) -> dict:
    """지수 변화와 마지막 체결 시각으로 한 시장의 상태를 정한다(순수 함수 — 검사가 이걸 잰다).

    state: none(기준선 안) · crossed(넘었지만 거래가 돈다) · halt(정지 추정) · closed(3단계 — 그날 끝 추정)."""
    rule = RULES[key]
    lv = level_of(change, rule["levels"])
    local = pd.Timestamp(now_ms, unit="ms", tz="UTC").tz_convert(rule["tz"])
    late = (local.hour, local.minute) >= rule["cutoff"]
    quiet_for = None if last_trade_ms is None else max(0, now_ms - last_trade_ms)
    quiet = quiet_for is not None and quiet_for >= QUIET_MS
    if lv == 0:
        state = "none"
    elif lv < 3 and late:
        state = "crossed"           # 이 시각엔 1·2단계가 걸리지 않는다 — 체결이 멈췄어도 다른 까닭이다
    elif quiet:
        state = "closed" if lv == 3 else "halt"
    else:
        state = "crossed"
    return {"key": key, "market": rule["market"], "state": state, "level": lv, "change": change,
            "quietMs": quiet_for, "late": late and 0 < lv < 3, "haltMin": HALT_MIN[rule["market"]] if 0 < lv < 3 else None,
            "pulse": rule["pulse"], "estimate": True}


async def _last_trade(symbol: str) -> int | None:
    rows = await floor._cached("trades", symbol, floor.FAST_TTL, lambda: toss.trades(symbol))
    ticks = floor.ticks_of(rows or [])
    return ticks[-1]["at"] if ticks else None


async def one(key: str, now_ms: int) -> dict:
    hit = _cache.get(key)
    if hit and time.monotonic() - hit[0] < TTL:
        return hit[1]
    rule = RULES[key]
    phase = (await sessions.phase(rule["market"], now_ms))["phase"]
    if phase != "regular":
        row = {"key": key, "market": rule["market"], "state": "none", "level": 0, "change": None, "estimate": True, "phase": phase}
    else:
        quote = await outside._index_quote(key)
        change = quote.get("change") if quote.get("isToday") else None
        last = None
        if level_of(change, rule["levels"]):          # 넘었을 때만 체결을 묻는다 — 평소엔 토스를 한 번 더 부르지 않는다
            try:
                last = await _last_trade(rule["pulse"])
            except Exception:                           # noqa: BLE001 — 체결을 못 받으면 '거래가 돈다' 쪽으로(정지라고 지어내지 않는다)
                last = None
        row = judge(key, change, last, now_ms)
        row["phase"] = phase
    _cache[key] = (time.monotonic(), row)
    return row


async def estimate(now_ms: int) -> dict:
    """{KOSPI, KOSDAQ, SP500} 각 상태. 토스 키가 없으면 빈 표."""
    if not toss.client.configured:
        return {}
    rows = await asyncio.gather(*[one(k, now_ms) for k in RULES], return_exceptions=True)
    return {k: r for k, r in zip(RULES, rows) if isinstance(r, dict)}
