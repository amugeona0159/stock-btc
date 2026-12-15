"""사무동 게시판 — 물류센터 사무동 벽에 붙는 두 가지(docs/FACTORY.md 20단계).

- **누가 실어 왔나**(국내공장): 레인마다 외국인·기관·개인의 순매수 수량. 센터로 치면 "어느 운송사가 짐을 들여왔고(순매수)
  어느 운송사가 실어 갔나(순매도)". **마지막으로 확정된 날**을 기준으로 내고, 오늘 장중 잠정 값이 있으면 따로 붙인다
  (토스가 장중에는 개인을 비워 두고 외국인·기관만 잠정으로 준다 — 둘을 섞으면 '오늘' 처럼 읽힌다).
- **환율**(해외공장): 달러/원. 해외공장의 짐값은 달러라 원화로 얼마인지가 바뀐다 — 오름·내림은 토스 표기 그대로.

숫자는 그대로 넘긴다. 점수를 매기거나 "따라 사라" 는 말을 만들지 않는다 — 화면이 일어난 일만 적는다.
묵힘: 투자자 10분(하루 한 번 확정되고 장중 잠정은 몇 분 단위), 환율 60초. 같은 것을 동시에 물으면 한 번만 부른다(`floor._cached`).
"""
from __future__ import annotations

from typing import Any

from ..providers import toss
from .floor import _cached

FLOW_TTL = 600.0
FX_TTL = 60.0
WHO = ("foreigner", "institution", "individual")


def _net(part: Any) -> int | None:
    if not isinstance(part, dict):
        return None
    try:
        return int(float(part.get("netBuyVolume")))
    except (TypeError, ValueError):
        return None


def flows_of(records: list[dict]) -> dict:
    """토스 투자자별 매매(최신부터) → {day: 마지막 확정일 {date, foreigner, institution, individual},
    today: 장중 잠정 {date, at, foreigner, institution} | None}. 확정 = 세 주체가 다 찬 줄."""
    day = today = None
    for r in records:
        nets = {w: _net(r.get(w)) for w in WHO}
        if all(v is not None for v in nets.values()):
            day = {"date": r.get("date"), **nets}
            break
        if today is None and (nets["foreigner"] is not None or nets["institution"] is not None):
            today = {"date": r.get("date"), "at": r.get("updatedAt"),
                     "foreigner": nets["foreigner"], "institution": nets["institution"]}
    if today and day and today["date"] == day["date"]:
        today = None
    return {"day": day, "today": today}


async def flows(symbol: str) -> dict:
    rows = await _cached("investor", symbol, FLOW_TTL, lambda: toss.investor_trading(symbol))
    return flows_of(rows)


def fx_of(body: dict) -> dict | None:
    try:
        rate = float(body["rate"])
    except (KeyError, TypeError, ValueError):
        return None
    change = str(body.get("rateChangeType") or "").upper()
    return {"pair": f"{body.get('baseCurrency', 'USD')}/{body.get('quoteCurrency', 'KRW')}", "rate": rate,
            "change": "up" if change == "UP" else "down" if change == "DOWN" else "flat", "at": body.get("validFrom"),
            "mid": _f2(body.get("midRate")), "bp": _f2(body.get("basisPoint"))}   # 매매기준율·그 대비(26단계 7차)


def _f2(v) -> float | None:
    try:
        return None if v is None else float(v)
    except (TypeError, ValueError):
        return None


async def fx() -> dict | None:
    return fx_of(await _cached("fx", "USD/KRW", FX_TTL, lambda: toss.exchange_rate("USD", "KRW")))
