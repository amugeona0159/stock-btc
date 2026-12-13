"""방치형 공장 — 들고 있는 동안 라인이 부품(⚙)을 만든다. 설계 `docs/PLAN-IDLE.md`.

**계산은 여기 한 곳.** 화면은 받은 숫자를 그리기만 한다.

지키는 것 (근거는 설계 문서 2장):

- **부품은 손익과 무관하다.** 평단·평가손익·매매 횟수는 식에 없다. 오른 종목을 더 주면 "더 위험하게
  걸수록 이긴다" 가 되고, 매매를 세면 "자주 사고팔수록 이긴다" 가 된다 — 둘 다 이 저장소가 막아 온 것이다.
- **방치 = 오래 들고 있기.** 만드는 양은 *그 시장이 열려 있던 시간 × 작업자 수*다. 작업자는 살아있는
  공장(`pulse.workers_of`)과 같은 자 — 그 종목 평소 거래량 대비 배수라 무차원이다.
- **시장끼리 공평하게.** 코인은 주 7일 24시간, 주식은 주 5일 6.5시간 열린다. 그대로 두면 코인 라인이
  다섯 배를 만든다. 한 주에 열린 분으로 나눠 **한 주 생산이 같아지게** 맞춘다(`rate`).
- **먼지 라인은 몫만큼만.** 0.001개짜리 라인 여덟 개로 부품을 불리는 길을 막는다 — 라인의 원금이
  그 통화 시작 자금의 1% 보다 작으면 그 비율만큼만 만든다. 1% 를 넘으면 크기와 무관하다
  (큰돈을 넣을수록 더 주면 "더 크게 걸어라" 가 된다).
- **창고 상한.** 자리를 비운 시간 중 창고 상한까지만 쌓인다(방치형 게임의 보통 규칙 — 다시 들를 이유).
  상한은 부품으로 넓힌다. 상한을 넘긴 시간은 버리고, 버렸다는 사실을 화면까지 보낸다.
- **확정봉만.** 진행 중인 5분봉은 거래량이 덜 찼다.
"""
from __future__ import annotations

import pandas as pd

from ..core.timeframe import SESSION_END, SESSION_START, market_open
from .pulse import FLOW_EDGE, workers_of

BAR_MIN = 5                    # 정산은 5분봉으로 — 이틀(576봉)도 몇 번에 받는다
WEEK_STOCK = 5 * 390           # 기준: 주식 한 주에 열린 분
PART_PER_WORKER_MIN = 0.1      # 작업자 한 명이 기준 1분에 만드는 부품
DUST_SHARE = 0.01              # 시작 자금의 1% 미만 라인은 몫만큼만
# 창고 단계: 상한 시간과 다음 단계로 넓히는 데 드는 부품. 첫 단계는 방치형 게임들이 흔히 쓰는 짧은 상한.
STORE_HOURS = (4, 8, 12, 24, 48)
STORE_COST = (30, 120, 400, 1200)   # 첫 단계는 하루 안에 — 첫 "아하" 는 일찍(설계 문서 1장)


def week_minutes(market: str | None) -> int:
    """그 시장이 한 주에 여는 분. 표에 없는 시장(코인)은 늘 열려 있다."""
    if market in SESSION_START and market in SESSION_END:
        _, h0, m0 = SESSION_START[market]
        _, h1, m1 = SESSION_END[market]
        return 5 * ((h1 * 60 + m1) - (h0 * 60 + m0))
    return 7 * 24 * 60


def rate(market: str | None) -> float:
    """열린 1분·작업자 1명당 부품. 한 주 생산이 시장끼리 같아지게 맞춘다."""
    return PART_PER_WORKER_MIN * WEEK_STOCK / week_minutes(market)


def dust(cost: float, start_cash: float) -> float:
    """라인 크기 몫(0~1). 원금이 시작 자금의 1% 이상이면 1."""
    floor = start_cash * DUST_SHARE
    if floor <= 0:
        return 1.0
    return max(0.0, min(1.0, cost / floor))


def store_hours(level: int) -> int:
    return STORE_HOURS[max(0, min(level, len(STORE_HOURS) - 1))]


def next_store(level: int) -> dict | None:
    if level >= len(STORE_COST):
        return None
    return {"cost": STORE_COST[level], "hours": STORE_HOURS[level + 1]}


def produce(bars: pd.DataFrame | None, since_ms: int, until_ms: int, market: str | None,
            share: float = 1.0) -> dict:
    """[since, until) 동안 이 라인이 만든 것. `bars` 는 5분봉(표준 7열, 그 앞 구간도 포함 — 평소를 잰다).

    돌려주는 것: 부품 · 가동 분 · 제일 바빴던 때 · 입고/출고 분 · 그 사이 가격 변화(%) — 보고서 문장의 재료.
    """
    out = {"parts": 0.0, "minutes": 0, "busiest": None, "inMinutes": 0, "outMinutes": 0, "change": None}
    if bars is None or bars.empty or until_ms <= since_ms:
        return out
    done = bars[bars["closed"]] if "closed" in bars else bars
    if done.empty:
        return out
    vol = done["volume"].astype("float64")
    typical = float(vol.median()) or float(vol.mean())
    span = done[(done["ts"] >= since_ms) & (done["ts"] + BAR_MIN * 60_000 <= until_ms)]
    # 장이 닫힌 시각의 봉(야후의 장외 등)은 만들지 않는다 — 셔터가 내려가 있던 때다.
    span = span[[market_open(market or "", int(ts)) for ts in span["ts"]]] if market else span
    if span.empty:
        return out
    k = rate(market) * share
    parts, busiest, inn, outn = 0.0, None, 0, 0
    for row in span.itertuples(index=False):
        rv = float(row.volume) / typical if typical > 0 else None
        w = workers_of(rv)
        parts += w * BAR_MIN * k
        if busiest is None or w > busiest["workers"] or (w == busiest["workers"] and (rv or 0) > busiest["rvol"]):
            busiest = {"at": int(row.ts), "workers": w, "rvol": rv or 0.0}
        hi, lo, cl = float(row.high), float(row.low), float(row.close)
        clv = 0.0 if hi <= lo else ((cl - lo) - (hi - cl)) / (hi - lo)
        side = (1.0 + clv) / 2.0
        if side >= FLOW_EDGE:
            inn += BAR_MIN
        elif side <= 1.0 - FLOW_EDGE:
            outn += BAR_MIN
    first, last = float(span["open"].iloc[0]), float(span["close"].iloc[-1])
    out.update(parts=parts, minutes=len(span) * BAR_MIN, busiest=busiest, inMinutes=inn, outMinutes=outn,
               change=(last / first - 1.0) * 100.0 if first else None)
    return out


def window(settled_ms: int | None, now_ms: int, level: int) -> tuple[int, int, int]:
    """정산 구간과 버린 분. 처음 정산(기록 없음)은 지금부터 센다 — 지난 일을 소급하지 않는다."""
    if settled_ms is None or settled_ms >= now_ms:
        return now_ms, now_ms, 0
    cap = store_hours(level) * 3_600_000
    start = max(settled_ms, now_ms - cap)
    return start, now_ms, (start - settled_ms) // 60_000
