"""타임머신 — 과거 어느 날에 서서 게임을 한다. 설계는 `docs/FACTORY.md` 의 4단계.

**미래를 훔쳐보지 않는 것이 이 모드의 전부다.** 지금 게임과 똑같이 하되 시계만 과거에
둔다. 그 시계 뒤의 봉이 한 줄이라도 화면에 새면 "그때 샀으면" 이 아니라 "답을 보고 샀으면" 이
되어, 이기는 법만 가르치는 게임이 된다.

- **보이는 봉은 시계 날짜까지**(`cut`). 일봉 `ts` 는 현지 달력 날짜를 UTC 자정으로 찍는다는
  저장소 약속(`CLAUDE.md` 캔들 스키마) 위에서 날짜를 읽는다.
- **주문은 다음 봉 시가에 체결한다**(`step`). 그날 종가를 보고 그 종가에 사면 본 값을 산 셈이다 —
  백테스트 규칙(봉 i 판단 → 봉 i+1 시가)과 같다.
- 시계는 **어제(KST)** 를 넘지 못한다. 오늘 봉은 아직 안 닫혔다.
- 수익 계산·수수료·통화 규칙은 `game.trade` 를 그대로 쓴다. 두 벌이면 같은 매매가 두 모드에서
  다른 손익을 낸다.
"""
from __future__ import annotations

import json
from dataclasses import asdict, dataclass, field
from datetime import date, timedelta

import pandas as pd

from ..alerts import store as alerts
from ..core.candle import closed_only
from ..positions.store import currency_of
from . import game

MAX_YEARS = 7
MAX_STEP = 31
DAY_MS = 86_400_000


class TimeError(ValueError):
    """사람에게 그대로 보여 줄 문장."""


@dataclass
class Session:
    origin: str                       # 시작한 날(YYYY-MM-DD)
    clock: str                        # 지금 서 있는 날 — 이날 종가까지 보인다
    wallet: game.Wallet = field(default_factory=game.Wallet)
    pending: list[dict] = field(default_factory=list)


def today_kst() -> date:
    return pd.Timestamp.now(tz="Asia/Seoul").date()


def bounds(today: date | None = None) -> tuple[str, str]:
    """고를 수 있는 날의 범위. 끝은 어제 — 오늘 봉은 아직 안 닫혔다."""
    today = today or today_kst()
    latest = today - timedelta(days=1)
    earliest = latest.replace(year=latest.year - MAX_YEARS)
    return earliest.isoformat(), latest.isoformat()


def path():
    return alerts.FOLDER / "timemachine.json"


def load() -> Session | None:
    file = path()
    if not file.exists():
        return None
    raw = json.loads(file.read_text(encoding="utf-8"))
    w = raw.get("wallet", {})
    wallet = game.Wallet(cash={**game.START_CASH, **w.get("cash", {})},
                         holdings=[game.Holding(**h) for h in w.get("holdings", [])],
                         log=w.get("log", []), started=w.get("started") or raw["origin"])
    return Session(origin=raw["origin"], clock=raw["clock"], wallet=wallet,
                   pending=raw.get("pending", []))


def save(session: Session) -> None:
    file = path()
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text(json.dumps(asdict(session), ensure_ascii=False, indent=1), encoding="utf-8")


def stop() -> None:
    path().unlink(missing_ok=True)


def start(day: str, today: date | None = None) -> Session:
    lo, hi = bounds(today)
    try:
        date.fromisoformat(day)
    except ValueError as exc:
        raise TimeError("날짜를 YYYY-MM-DD 로") from exc
    if not lo <= day <= hi:
        raise TimeError(f"{lo} ~ {hi} 사이에서 고른다")
    return Session(origin=day, clock=day, wallet=game.Wallet(started=day))


def days_of(frame: pd.DataFrame) -> pd.Series:
    """봉마다 그 봉의 달력 날짜(문자열). 저장소 약속상 일봉 ts 의 UTC 날짜가 곧 현지 날짜다."""
    return pd.to_datetime(frame["ts"], unit="ms", utc=True).dt.strftime("%Y-%m-%d")


def cut(frame: pd.DataFrame, clock: str) -> pd.DataFrame:
    """시계 날짜까지의 **확정된** 봉만. **여기가 미래를 막는 유일한 자리다** — 시세를 내보내는 곳은
    전부 이 함수를 지난 것만 쓴다.

    날짜만 보면 안 된다. 시계 끝은 '어제(KST)' 인데 미국 일봉의 어제 날짜 봉은 KST 06:30 쯤에야
    닫힌다 — 새벽에 끝까지 돌리면 장중 값을 그날 종가로 보게 된다(`closed_only` 규칙)."""
    if frame is None or frame.empty:
        return frame
    frame = closed_only(frame)
    return frame[days_of(frame) <= clock]


def quote(frame: pd.DataFrame, clock: str, spark: int) -> dict:
    seen = cut(frame, clock)
    if seen is None or len(seen) < 2:
        raise TimeError("그때는 아직 이 종목 데이터가 없다")
    closes = [float(v) for v in seen["close"].tolist()]
    last_day = days_of(seen.tail(1)).iloc[0]
    return {"price": closes[-1], "prevClose": closes[-2], "spark": closes[-spark:], "asOf": last_day}


def reserved(session: Session, prices: dict[tuple[str, str], float]) -> dict[str, float]:
    """기다리는 사기 주문이 묶어 둔 현금(통화별). 체결값(다음 시가)은 아직 모르므로 **시계 날짜
    종가로 어림한다.** 안 묶으면 현금보다 많이 주문해 두고 다음 날 무더기로 거절당한다."""
    out = {cur: 0.0 for cur in game.START_CASH}
    for o in session.pending:
        price = prices.get((o["provider"], o["symbol"]))
        if o["side"] == "buy" and price:
            out[currency_of(o["provider"])] += o["shares"] * price * (1 + game.FEE)
    return out


def order(session: Session, provider: str, symbol: str, side: str, shares: float,
          prices: dict[tuple[str, str], float] | None = None) -> dict:
    """주문을 접수만 한다. 체결은 다음 봉 시가(`step`).

    `prices`(시계 날짜 종가)를 주면 사기 주문을 **묶인 현금까지 빼고** 미리 걸러 낸다. 어림이라
    체결 때 시가가 뛰면 그래도 거절될 수 있다 — 그건 `step` 이 거절로 알린다."""
    if provider not in game.TRADABLE:
        raise TimeError(f"게임에서는 {provider} 시장을 쓰지 않는다")
    if side not in ("buy", "sell"):
        raise TimeError("사기·팔기 중 하나여야 한다")
    if not shares or shares <= 0:
        raise TimeError("수량은 0보다 커야 한다")
    if side == "sell":
        held = session.wallet.find(provider, symbol)
        queued = sum(o["shares"] for o in session.pending
                     if o["side"] == "sell" and o["provider"] == provider and o["symbol"] == symbol)
        if not held or held.shares + 1e-12 < shares + queued:
            raise TimeError("가진 것보다 많이 팔 수 없다(이미 넣은 팔기 주문 포함)")
    if side == "buy" and prices and prices.get((provider, symbol)):
        cur = currency_of(provider)
        need = shares * prices[(provider, symbol)] * (1 + game.FEE)
        free = session.wallet.cash[cur] - reserved(session, prices)[cur]
        if need > free + 1e-9:
            raise TimeError("현금이 모자란다 — 이미 넣은 사기 주문 몫을 빼고 그날 종가로 어림했다")
    entry = {"placed": session.clock, "provider": provider, "symbol": symbol,
             "side": side, "shares": shares}
    session.pending.append(entry)
    return entry


def step(session: Session, frames: dict[tuple[str, str], pd.DataFrame], days: int,
         today: date | None = None) -> list[dict]:
    """시계를 `days` 일 앞으로. 그 사이 첫 봉의 **시가**에 대기 주문을 넣은 순서대로 체결한다.
    그 사이에 봉이 없는 종목(주말의 주식)은 주문이 그대로 기다린다. 돌려주는 것은 체결·거절 기록."""
    if not 1 <= days <= MAX_STEP:
        raise TimeError(f"한 번에 1~{MAX_STEP}일")
    _, hi = bounds(today)
    if session.clock >= hi:
        raise TimeError("어제까지 왔다 — 더 가면 아직 안 닫힌 날이다")
    new_clock = min((date.fromisoformat(session.clock) + timedelta(days=days)).isoformat(), hi)

    done, waiting = [], []
    for o in session.pending:
        frame = frames.get((o["provider"], o["symbol"]))
        bar = None
        if frame is not None and not frame.empty:
            frame = closed_only(frame)      # 안 닫힌 봉의 시가는 확정값이 아니다
            d = days_of(frame)
            ahead = frame[(d > session.clock) & (d <= new_clock)]
            if len(ahead):
                bar = (days_of(ahead.head(1)).iloc[0], float(ahead["open"].iloc[0]))
        if bar is None:
            waiting.append(o)
            continue
        day, price = bar
        try:
            entry = game.trade(session.wallet, o["provider"], o["symbol"], o["side"], o["shares"], price)
            entry["at"] = day
            done.append(entry)
        except game.TradeError as exc:
            done.append({**o, "at": day, "refused": str(exc)})
    session.pending = waiting
    session.clock = new_clock
    return done


# 성적표의 비교 대상 — "그 통화 돈을 전부 시장 지수에 넣고 들고만 있었으면".
# 원화 판에는 코인도 섞이지만 비교는 코스피로 한다: 이 사람이 원화로 고를 수 있었던 가장 흔한
# 대안이 '국내 시장 전체' 이기 때문이다. 표는 여기 한 벌.
BENCHMARKS: dict[str, dict] = {
    "KRW": {"provider": "yahoo", "symbol": "^KS11", "name": "코스피"},
    "USD": {"provider": "yahoo", "symbol": "^GSPC", "name": "S&P 500"},
    "JPY": {"provider": "yahoo_jp", "symbol": "^N225", "name": "닛케이 225"},
}


def benchmark_growth(frame: pd.DataFrame, origin: str, clock: str) -> float | None:
    """출발 **다음 봉 시가**에 사서 시계 날짜 종가까지 들고 있었을 때의 수익률(%).
    플레이어가 제일 일찍 살 수 있는 것도 그 시가라 같은 출발선이다. 아직 봉이 없으면 None."""
    if frame is None or frame.empty:
        return None
    frame = closed_only(frame)
    d = days_of(frame)
    seen = frame[(d > origin) & (d <= clock)]
    if seen.empty:
        return None
    return (float(seen["close"].iloc[-1]) / float(seen["open"].iloc[0]) - 1) * 100


# ── 지난 여행 기록 ────────────────────────────────────────────────────────────
# 끝낼 때 한 줄. **지우지 않는다** — 알림 기록과 같은 이유로, 맞았는지(여기서는 시장을 이겼는지)를
# 나중에 셀 수 있는 유일한 자료다. 게임 '처음부터' 도 이 파일을 건드리지 않는다.
def log_path():
    return alerts.FOLDER / "timemachine-log.jsonl"


def summary(session: Session, standing: dict, benchmark: dict) -> dict | None:
    """한 번의 여행을 한 줄로. 한 번도 체결되지 않은 여행은 남기지 않는다 — 시계만 돌린 판은
    '시장을 이겼다/졌다' 가 아니라 아무것도 안 한 것이다."""
    trades = [e for e in session.wallet.log if e.get("side") in ("buy", "sell")]
    if not trades:
        return None
    used = sorted({e["currency"] for e in trades})
    return {
        "origin": session.origin, "clock": session.clock,
        "days": (date.fromisoformat(session.clock) - date.fromisoformat(session.origin)).days,
        "ended": pd.Timestamp.now(tz="UTC").isoformat(timespec="seconds"),
        # 매매 횟수는 남기되 **점수에 쓰지 않는다**(많이 사고팔았다고 잘한 게 아니다).
        "trades": len(trades),
        "byCurrency": {cur: {"growth": standing["byCurrency"][cur]["growth"],
                             "benchmark": benchmark.get(cur, {}).get("growth"),
                             "name": benchmark.get(cur, {}).get("name")} for cur in used},
    }


def record(line: dict) -> None:
    file = log_path()
    file.parent.mkdir(parents=True, exist_ok=True)
    with file.open("a", encoding="utf-8") as out:
        out.write(json.dumps(line, ensure_ascii=False) + "\n")


def history(limit: int = 20) -> list[dict]:
    file = log_path()
    if not file.exists():
        return []
    rows = [json.loads(x) for x in file.read_text(encoding="utf-8").splitlines() if x.strip()]
    return rows[::-1][:limit]
