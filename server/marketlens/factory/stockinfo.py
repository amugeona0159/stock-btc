"""공장 화면이 쓰는 종목 정보 — **토스 종목 기본 정보**(`toss.stock_info`)를 한 번 받아 서버가 떠 있는 동안 기억한다.

- 상장 시장(KOSPI·KOSDAQ·NASDAQ·NYSE…) → 창밖 날씨가 어느 지수를 볼지(`outside.py`).
- 이름 → 이름 표(`screen/names.py`)에 없는 종목의 이름표. 공장에서 "247540" 대신 "에코프로비엠".

이름 표 규칙("실행 중에 조회하지 않는다")은 아침 추천 때문이다 — Actions 는 토스에 못 닿고 추천 파일은 얼린다.
공장 화면은 이 PC 에서 토스로 도는 화면이라 **토스 이름을 그대로** 쓴다(지어내지 않는 건 같다). 표에 있으면 표가 먼저다 —
추천·알림과 같은 종목이 다른 이름으로 보이지 않게.

종목은 토스 심볼(국내 6자리·미국 티커)만 묻는다. 코인·야후 접미사 심볼은 토스 종목이 아니다.
"""
from __future__ import annotations

import asyncio

from ..providers import toss

TOSS_PROVIDERS = ("toss_kr", "toss_us")
TIMEOUT = 5.0

_info: dict[str, dict] = {}


async def learn(pairs: list[tuple[str, str]]) -> None:
    """모르는 토스 종목을 한 번에 묻는다. 실패하면 조용히 넘어가고 다음 요청에 다시(표·티커로 내려간다)."""
    unknown = [s for p, s in dict.fromkeys(pairs) if p in TOSS_PROVIDERS and s not in _info]
    if not unknown or not toss.client.configured:
        return
    try:
        _info.update(await asyncio.wait_for(toss.stock_info(unknown), TIMEOUT))
    except Exception:                                           # noqa: BLE001
        pass


def listing(symbol: str) -> str:
    return (_info.get(symbol) or {}).get("market") or ""


def name(symbol: str) -> str | None:
    return (_info.get(symbol) or {}).get("name")


STATUS_TTL = 600.0


def standing_of(row: dict | None) -> dict | None:
    """종목 상장 상태 → 라인에 걸 것(24단계). 평소(상장·거래 중)면 None.

    {kind: "delisted"|"suspended"|"liquidation"|"scheduled", delistDate}"""
    if not row:
        return None
    if row.get("status") == "DELISTED":
        return {"kind": "delisted", "delistDate": row.get("delistDate")}
    if row.get("liquidation"):
        return {"kind": "liquidation", "delistDate": row.get("delistDate")}
    if row.get("suspended"):
        return {"kind": "suspended", "delistDate": None}
    if row.get("status") == "SCHEDULED":
        return {"kind": "scheduled", "delistDate": None}
    return None


async def standing(symbols: list[str]) -> dict:
    """여러 종목 상장 상태 — 10분 묵힘(거래정지는 하루에도 바뀐다). {sym: 걸 것 | None}. 실패하면 빈 표."""
    from .floor import _cached
    if not symbols or not toss.client.configured:
        return {}
    key = ",".join(sorted(symbols))
    try:
        rows = await _cached("stock-status", key, STATUS_TTL, lambda: toss.stock_info(sorted(symbols)))
    except Exception:  # noqa: BLE001
        return {}
    return {s: standing_of(rows.get(s)) for s in symbols}
