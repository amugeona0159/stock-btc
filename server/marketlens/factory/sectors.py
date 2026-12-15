"""내 종목의 업종(23단계) — 토스 앱 종목 화면의 '업종' 을 라인 명판 위 딱지로.

토스 종목 정보에는 업종 칸이 없고, 섹터 → 종목 목록만 있다. 그래서 **나무를 위에서 좁혀 내려간다**:
대분류(depth 0, 십여 개)의 종목 목록에서 내 종목을 찾고 → 찾은 대분류 아래 중분류(depth 1)만 다시 훑는다.
딱지는 중분류 이름(없으면 대분류) + 그 업종의 오늘 등락(섹터 랭킹 TOP_GAINERS 1d — 대·중분류만 있다).

- 섹터 분류는 자주 안 바뀐다(명세: 하루 한 번 권장) — 종목→업종 표는 **하루 묵혀** `store_data/sector_map.json` 에 둔다.
  서버를 다시 켜도 그날은 다시 훑지 않는다.
- 훑기는 뒤에서(화면 요청을 막지 않는다). 다 되기 전에는 빈 표 — 딱지가 늦게 붙을 뿐이다.
- 한 종목이 여러 섹터에 들 수 있다 — 시가총액 순 목록에서 **먼저 찾은(섹터 번호가 작은) 하나**만 쓴다.
- ETF(QQQ 등)는 섹터 종목 목록에 없다 → 딱지 없음.
"""
from __future__ import annotations

import asyncio
import datetime as dt
import json
from pathlib import Path
from typing import Any

from ..providers import toss
from .floor import _cached

STORE = Path(__file__).resolve().parents[3] / "store_data" / "sector_map.json"
RANK_TTL = 300.0
KST = dt.timezone(dt.timedelta(hours=9))

_map: dict[str, Any] = {}          # {"date": "YYYY-MM-DD", "kr": {sym: {id, name}}, "us": {...}, "asked": {"kr": [...], "us": [...]}}
_task: asyncio.Task | None = None


def _today() -> str:
    return dt.datetime.now(KST).date().isoformat()


def _load() -> None:
    global _map
    if _map:
        return
    try:
        _map = json.loads(STORE.read_text(encoding="utf-8"))
    except Exception:  # noqa: BLE001
        _map = {}


def _save() -> None:
    try:
        STORE.parent.mkdir(parents=True, exist_ok=True)
        STORE.write_text(json.dumps(_map, ensure_ascii=False), encoding="utf-8")
    except Exception:  # noqa: BLE001
        pass


def tree(rows: list[dict]) -> tuple[list[dict], dict[str, list[dict]]]:
    """섹터 목록 → (대분류들, {대분류 id: 그 아래 중분류들}) — 번호 순."""
    key = lambda r: int(r["sectorId"]) if str(r.get("sectorId", "")).isdigit() else 10 ** 9
    tops = sorted([r for r in rows if r.get("depth") == 0], key=key)
    kids: dict[str, list[dict]] = {}
    for r in sorted([r for r in rows if r.get("depth") == 1], key=key):
        kids.setdefault(str(r.get("parentSectorId")), []).append(r)
    return tops, kids


async def _find(symbols: list[str], country: str, tops: list[dict], kids: dict[str, list[dict]]) -> dict[str, dict]:
    """대분류 → 중분류로 좁혀 {심볼: {id, name}}. 실패한 섹터는 건너뛴다."""
    want = set(symbols)
    found: dict[str, dict] = {}

    async def members(sid: str) -> set[str]:
        try:
            return {str(x.get("symbol")) for x in await toss.sector_stocks(sid, country)}
        except Exception:  # noqa: BLE001
            return set()

    for top in tops:
        left = want - set(found)
        if not left:
            break
        inside = await members(str(top["sectorId"])) & left
        if not inside:
            continue
        for sym in inside:
            found[sym] = {"id": str(top["sectorId"]), "name": str(top["name"])}
        for mid in kids.get(str(top["sectorId"]), []):
            hit = await members(str(mid["sectorId"])) & inside
            for sym in hit:
                if found[sym]["id"] == str(top["sectorId"]):      # 중분류는 처음 찾은 것 하나만
                    found[sym] = {"id": str(mid["sectorId"]), "name": str(mid["name"])}
            inside -= hit
            if not inside:
                break
    return found


async def _scan(asked: dict[str, list[str]]) -> None:
    global _map
    try:
        tops, kids = tree(await toss.sectors())
        out: dict[str, Any] = {"date": _today(), "asked": asked}
        for m, country in (("kr", "KR"), ("us", "US")):
            out[m] = await _find(asked.get(m, []), country, tops, kids) if asked.get(m) else {}
        _map = out
        _save()
    except Exception:  # noqa: BLE001 — 다음 요청에 다시
        pass


def _need(asked: dict[str, list[str]]) -> bool:
    if _map.get("date") != _today():
        return True
    have = _map.get("asked") or {}
    return any(not set(v) <= set(have.get(m, [])) for m, v in asked.items())


def _num(v) -> float | None:
    try:
        return None if v is None else float(v)
    except (TypeError, ValueError):
        return None


def changes_of(rows: list[dict]) -> dict[str, float]:
    """섹터 랭킹 → {sectorId: 오늘 등락(소수 비율)}."""
    out = {}
    for r in rows:
        try:
            out[str(r["sectorId"])] = float(r["changeRate"])
        except (KeyError, TypeError, ValueError):
            continue
    return out


async def of(pairs: list[tuple[str, str]]) -> dict:
    """{ready, sectors: {심볼: {name, change}}} — 표가 없거나 묵었으면 뒤에서 훑기를 시작하고, 있는 만큼만 답한다."""
    global _task
    _load()
    asked = {"kr": sorted({s for p, s in pairs if p == "toss_kr"}), "us": sorted({s for p, s in pairs if p == "toss_us"})}
    if _need(asked) and (_task is None or _task.done()):
        merged = {m: sorted(set(asked[m]) | set((_map.get("asked") or {}).get(m, []))) if _map.get("date") == _today() else asked[m] for m in asked}
        _task = asyncio.create_task(_scan(merged))
    out: dict[str, dict] = {}
    for m, country in (("kr", "KR"), ("us", "US")):
        got = {s: v for s, v in (_map.get(m) or {}).items() if s in asked[m]}
        if not got:
            continue
        try:
            rows = await _cached("sector", country, RANK_TTL, lambda c=country: toss.sector_rankings("TOP_GAINERS", c))
        except Exception:  # noqa: BLE001
            rows = []
        ch = changes_of(rows)
        size = {str(r.get("sectorId")): r for r in rows if r.get("sectorId") is not None}   # 섹터 거래대금·시가총액(26단계 7차)
        for s, v in got.items():
            r = size.get(str(v["id"])) or {}
            out[s] = {"name": v["name"], "change": ch.get(v["id"]), "amount": _num(r.get("tradingAmount")), "cap": _num(r.get("marketCapitalization")),
                      "currency": r.get("currency")}
    return {"ready": not _need(asked), "sectors": out}
