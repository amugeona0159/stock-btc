"""살아있는 공장 — 최근 1분봉을 공장 모습으로 옮긴다(목표 4, `docs/PLAN-WEB.md` 6장).

**계산은 여기 한 곳.** 화면은 받은 단계(작업자 수·입고/출고·셔터)를 그리기만 한다 —
양쪽에서 재면 같은 라인이 명판과 그림에서 다른 말을 한다(지도 날씨와 % 가 그랬다).

옮기는 규칙 (전부 **무차원**이라 BTC 와 7만원짜리 주식을 같은 자로 잰다):

- **작업자 수 ← 거래량 배수.** 최근 15분의 1분 평균 거래량 ÷ 그 앞 구간의 1분 거래량 중앙값.
  중앙값을 쓰는 건 한 번 터진 봉이 "평소" 를 끌어올리지 않게 하려는 것이다.
- **입고/출고 ← 사는 쪽·파는 쪽 중 누가 급했나(추정).** 거래는 늘 산 사람과 판 사람이 짝이라
  "산 양 = 판 양" 이다. 보는 것은 **공격한 쪽**인데 1분봉에는 그 정보가 없다. 그래서 봉 안에서
  종가가 어디서 닫혔는지(close location value, Chaikin 의 A/D 와 같은 식)로 거래량을 나눠 **추정**한다.
  위쪽에서 닫히면 사는 쪽이 밀어 올린 것으로 본다. **추정이라는 사실을 화면까지 보낸다**(`estimate`).
- **경광등 ← 급한 움직임.** 15분 변동이 그 종목 평소 15분 움직임(1분 수익률 표준편차 × √15)의 3배를 넘을 때.
  고정 % 로 자르면 조용한 종목은 영영 안 켜지고 시끄러운 종목은 늘 켜진다.
- **셔터 ← 장이 닫힘.** 그때는 작업자 0, 단계 0. 코인은 닫히지 않는다.

**확정봉만 쓴다.** 진행 중인 1분봉은 거래량이 덜 찼다 — 넣으면 매분 첫 몇 초마다 공장이 한산해진다.
"""
from __future__ import annotations

import math

import pandas as pd

WINDOW = 15          # '지금' 으로 보는 최근 분
MIN_BASE = 30        # '평소' 를 재려면 그 앞에 이만큼은 있어야 한다
SPIKE_RVOL = 4.0     # 최근 5분 거래량이 평소의 이 배수면 사건
MOVE_SIGMA = 3.0     # 15분 변동이 평소의 이 배수면 사건(경광등)
MIN_MOVE_PCT = 0.5   # 그래도 이보다 작으면 사건이 아니다(거의 안 움직이는 종목의 잡음)
FLOW_EDGE = 0.55     # 사는 쪽 몫이 이 이상이면 입고, 1−이 이하면 출고

# 거래량 배수 → 작업자 수. 경계는 "평소의 절반 미만은 한산, 세 배 넘으면 북새통".
WORKER_STEPS = ((0.5, 1), (0.9, 2), (1.6, 3), (3.0, 4))


def workers_of(rvol: float | None) -> int:
    """거래량 배수 → 작업자 1~5명. 모르면 2명(보통)."""
    if rvol is None or not math.isfinite(rvol):
        return 2
    for edge, n in WORKER_STEPS:
        if rvol < edge:
            return n
    return 5


def buy_share(bars: pd.DataFrame) -> float | None:
    """사는 쪽 몫(0~1) **추정**. 봉마다 (종가 위치) 로 거래량을 나눠 더한다. 고가=저가인 봉은 반반."""
    vol = bars["volume"].astype("float64")
    total = float(vol.sum())
    if total <= 0:
        return None
    high, low, close = (bars[c].astype("float64") for c in ("high", "low", "close"))
    span = (high - low)
    clv = ((close - low) - (high - close)) / span.where(span > 0)
    clv = clv.fillna(0.0).clip(-1.0, 1.0)
    return float(((1.0 + clv) / 2.0 * vol).sum() / total)


def flow_of(share: float | None) -> str:
    if share is None:
        return "even"
    if share >= FLOW_EDGE:
        return "in"
    if share <= 1.0 - FLOW_EDGE:
        return "out"
    return "even"


def _pct(a: float, b: float) -> float | None:
    return None if not b else (a / b - 1.0) * 100.0


def pulse(df: pd.DataFrame | None, is_open: bool) -> dict:
    """라인 하나의 지금. `df` 는 1분봉(표준 7열). 장이 닫혔으면 df 없이도 답한다."""
    out = {"open": is_open, "workers": 0, "level": 0, "rvol": None, "buyShare": None, "flow": "even",
           "estimate": True, "change15": None, "change60": None, "alarm": False, "minutes": [], "events": []}
    if not is_open:
        return out
    if df is None or df.empty:
        out["workers"] = workers_of(None)
        out["level"] = 2
        return out
    bars = df[df["closed"]] if "closed" in df else df
    bars = bars.tail(240)
    if len(bars) < 2:
        out["workers"] = workers_of(None)
        out["level"] = 2
        return out
    close = bars["close"].astype("float64")
    recent = bars.tail(WINDOW)
    base = bars.iloc[:-WINDOW] if len(bars) > WINDOW else bars.iloc[0:0]

    rvol = None
    if len(base) >= MIN_BASE:
        typical = float(base["volume"].astype("float64").median())
        if typical <= 0:
            typical = float(base["volume"].astype("float64").mean())
        if typical > 0:
            rvol = float(recent["volume"].astype("float64").mean()) / typical
    share = buy_share(recent)
    workers = workers_of(rvol)

    last = float(close.iloc[-1])
    change15 = _pct(last, float(close.iloc[-WINDOW - 1])) if len(close) > WINDOW else None
    change60 = _pct(last, float(close.iloc[-61])) if len(close) > 60 else None

    events: list[dict] = []
    at = int(bars["ts"].iloc[-1])
    if len(base) >= MIN_BASE:
        typical = float(base["volume"].astype("float64").median()) or float(base["volume"].astype("float64").mean())
        last5 = float(bars["volume"].tail(5).astype("float64").mean())
        if typical > 0 and last5 / typical >= SPIKE_RVOL:
            events.append({"at": at, "kind": "volume", "source": "1분봉",
                           "title": f"거래량이 평소의 {last5 / typical:.1f}배",
                           "note": "최근 5분 동안 사람들이 몰렸어요. 무슨 일이 있는지는 이 숫자만으로는 몰라요."})
    alarm = False
    if change15 is not None and len(base) >= MIN_BASE:
        ret = (base["close"].astype("float64").pipe(lambda s: s / s.shift(1)).apply(math.log)).dropna()
        usual = float(ret.std()) * math.sqrt(WINDOW) * 100.0 if len(ret) > 5 else 0.0
        if usual > 0 and abs(change15) >= max(MIN_MOVE_PCT, MOVE_SIGMA * usual):
            alarm = True
            word = "올랐어요" if change15 > 0 else "내렸어요"
            events.append({"at": at, "kind": "move", "source": "1분봉",
                           "title": f"15분 사이 {change15:+.1f}% {word}",
                           "note": f"이 종목이 보통 15분에 움직이는 폭(±{usual:.1f}%)의 {abs(change15) / usual:.1f}배예요."})

    out.update(workers=workers, level=workers, rvol=rvol, buyShare=share, flow=flow_of(share),
               change15=change15, change60=change60, alarm=alarm,
               minutes=[float(v) for v in close.tail(60).tolist()], events=events)
    return out


def daily_events(events, since_ms: int) -> list[dict]:
    """일봉 탐지(`events.detectors.detect`) 중 최근 것 → `!` 항목. 같은 모양으로 맞춘다."""
    out = []
    for e in events:
        if e.ts < since_ms:
            continue
        out.append({"at": int(e.ts), "kind": "chart", "source": "일봉 탐지", "title": e.title, "note": e.note})
    return sorted(out, key=lambda x: -x["at"])


def alert_events(rows: list[dict], provider: str, symbol: str, since_iso: str) -> list[dict]:
    """내가 걸어 둔 가격 알림 중 이 종목에서 울린 것 → `!` 항목."""
    out = []
    for r in rows:
        if r.get("provider") != provider or r.get("symbol") != symbol or str(r.get("at") or "") < since_iso:
            continue
        try:
            at = int(pd.Timestamp(r["at"]).timestamp() * 1000)
        except (ValueError, TypeError, KeyError):
            continue
        out.append({"at": at, "kind": "alert", "source": "내 알림",
                    "title": r.get("title") or "걸어 둔 가격에 닿았어요", "note": r.get("body") or ""})
    return out


REPLAY_HOURS = 6     # 24시간 시장(코인)은 "지난 장" 이 없다 — 최근 이만큼을 다시 튼다


def replay(df: pd.DataFrame | None, market: str | None) -> dict:
    """지난 장을 1분씩 다시 튼다 — 분마다 그때의 `pulse` 를 그대로 계산해 둔다(그림 규칙이 한 벌).

    주식은 **정규장 봉만** 다시 튼다(토스는 장외 봉도 준다 — 셔터가 내려가 있던 시간이다).
    '평소'(작업자 수의 기준)는 그 분 **이전** 봉으로만 잰다 — 다시 틀 때도 미래를 안 본다.
    """
    from ..core.timeframe import SESSION_END, SESSION_START, market_open

    empty = {"frames": [], "from": None, "to": None, "session": None}
    if df is None or df.empty:
        return empty
    done = (df[df["closed"]] if "closed" in df else df).reset_index(drop=True)
    if done.empty:
        return empty
    if market in SESSION_START and market in SESSION_END:
        zone = SESSION_START[market][0]
        regular = done[[market_open(market, int(t)) for t in done["ts"]]]
        if regular.empty:
            return empty
        days = pd.to_datetime(regular["ts"], unit="ms", utc=True).dt.tz_convert(zone).dt.date
        session = regular[days == days.iloc[-1]]
        kind = "session"
    else:
        last = int(done["ts"].iloc[-1])
        session = done[done["ts"] > last - REPLAY_HOURS * 3_600_000]
        kind = "recent"
    frames = []
    for idx in session.index:
        p = pulse(done.loc[:idx].tail(240), True)
        frames.append({"at": int(done.at[idx, "ts"]), "price": float(done.at[idx, "close"]),
                       "workers": p["workers"], "flow": p["flow"], "change15": p["change15"], "alarm": p["alarm"],
                       "rvol": p["rvol"]})
    return {"frames": frames, "from": frames[0]["at"] if frames else None,
            "to": frames[-1]["at"] if frames else None, "session": kind}
