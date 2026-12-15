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


def is_kr_symbol(sym: str) -> bool:
    """국내 종목코드인가 — 6자리, 숫자로 시작, 영문·숫자만. 2024년부터 신규 상장·스팩에 영문이 섞인 코드(0126Z0·0015G0),
    우선주는 끝자리 영문(00680K). 숫자만 보면(`isdigit`) 이 종목들이 미국 종목으로 잘못 간다(토스 명세: "숫자 또는 영문·숫자 조합").
    미국 티커는 숫자로 시작하지 않는다고 본다. 시장 칸(`marketCountry`·`currency`)이 있으면 그걸 먼저 쓴다."""
    s = str(sym or "")
    return len(s) == 6 and s[0].isdigit() and s.isalnum() and s.isascii()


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

    {kind: "delisted"|"suspended"|"liquidation"|"otc"|"scheduled", delistDate, market}

    **장외(otc)** — 토스가 상장 시장을 US_ETC·KR_ETC(나스닥·뉴욕·아멕스·코스피·코스닥 밖)로 주는 종목. 상장폐지된 뒤 장외로 옮겨 가
    거래되는 종목도 토스에선 `status=ACTIVE` 로 온다(예: 팅고 그룹 TIOG — 사용자 2026-12-15 "상장폐지 됐는데 거래하는 곳이 있다").
    그래서 상태만 보면 놓친다 — 시장 칸을 같이 본다. 토스 Open API 는 이런 종목의 캔들·체결·호가를 안 주고, 보유의 현재가가 0 으로 온다."""
    if not row:
        return None
    if row.get("status") == "DELISTED":
        return {"kind": "delisted", "delistDate": row.get("delistDate")}
    if row.get("liquidation"):
        return {"kind": "liquidation", "delistDate": row.get("delistDate")}
    if row.get("suspended"):
        return {"kind": "suspended", "delistDate": None}
    if row.get("market") in ("US_ETC", "KR_ETC"):
        return {"kind": "otc", "delistDate": row.get("delistDate"), "market": row.get("market")}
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


async def raw_standing(symbols: list[str]) -> dict:
    """확인용 — 토스 종목 정보의 상장 칸 원문(시장·상태·상장폐지일·거래정지). 계좌 정보는 없다."""
    from .floor import _cached
    key = ",".join(sorted(symbols))
    rows = await _cached("stock-status", key, STATUS_TTL, lambda: toss.stock_info(sorted(symbols)))
    return {s: rows.get(s) for s in symbols}
