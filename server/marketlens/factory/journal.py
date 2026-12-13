"""공장 일지 — 그날 공장이 한 일을 한 장으로(`docs/FACTORY.md` 11단계).

새로 재지 않는다. `pulse.replay` 가 분마다 계산해 둔 그림 값(작업자·입고/출고·경광등)을 **모으기만** 한다 —
다시 보기 화면과 일지가 같은 숫자를 말해야 하므로 규칙은 한 벌이다.

- 보상이 아니다. 점수·등급·부품과 무관하고, 문장은 일어난 일만 적는다(명령형 금지).
- 주식은 **끝난 정규장**만 남긴다(장 중에 남기면 반쪽 일지가 그날 기록이 된다). 코인은 장이 없어 남기지 않고
  '최근 6시간' 을 그때그때 보여 준다.
- 기록은 지우지 않는다(`alerts/factory-journal.jsonl`). 같은 (종목, 날짜)는 한 번만.
"""
from __future__ import annotations

import json

import pandas as pd

from ..alerts import store as alerts

BUCKET_MIN = 30          # 시간대별 붐빔 막대 한 칸
KEEP = 30                # 화면에 돌려줄 지난 일지 수


def summarize(rep: dict, zone: str | None = None) -> dict | None:
    """`pulse.replay` 결과 → 일지 한 장. 프레임이 없으면 None."""
    frames = rep.get("frames") or []
    if not frames:
        return None
    flows = {"in": 0, "out": 0, "even": 0}
    alarms, prev = 0, False
    for f in frames:
        flows[f["flow"] if f["flow"] in flows else "even"] += 1
        if f["alarm"] and not prev:          # 켜진 횟수 — 켜져 있던 분이 아니라
            alarms += 1
        prev = bool(f["alarm"])
    busiest = max(frames, key=lambda f: (f["workers"], f.get("rvol") or 0.0))
    start = frames[0]["at"]
    buckets: list[dict] = []
    for f in frames:
        k = (f["at"] - start) // (BUCKET_MIN * 60_000)
        while len(buckets) <= k:
            buckets.append({"at": start + len(buckets) * BUCKET_MIN * 60_000, "sum": 0, "n": 0})
        buckets[k]["sum"] += f["workers"]
        buckets[k]["n"] += 1
    first, last = frames[0]["price"], frames[-1]["price"]
    day = (pd.Timestamp(start, unit="ms", tz="UTC").tz_convert(zone).date().isoformat()
           if zone and rep.get("session") == "session" else None)
    return {
        "day": day, "session": rep.get("session"), "from": start, "to": frames[-1]["at"],
        "minutes": len(frames),
        "avgWorkers": round(sum(f["workers"] for f in frames) / len(frames), 2),
        "busiest": {"at": busiest["at"], "workers": busiest["workers"]},
        "inMinutes": flows["in"], "outMinutes": flows["out"], "evenMinutes": flows["even"],
        "alarms": alarms,
        "change": (last / first - 1.0) * 100.0 if first else None,
        "buckets": [{"at": b["at"], "workers": round(b["sum"] / b["n"], 2)} for b in buckets if b["n"]],
    }


def path():
    return alerts.FOLDER / "factory-journal.jsonl"


def past(provider: str, symbol: str, limit: int = KEEP) -> list[dict]:
    file = path()
    if not file.exists():
        return []
    rows = [json.loads(x) for x in file.read_text(encoding="utf-8").splitlines() if x.strip()]
    mine = [r for r in rows if r.get("provider") == provider and r.get("symbol") == symbol]
    return sorted(mine, key=lambda r: r["day"], reverse=True)[:limit]


def keep(provider: str, symbol: str, page: dict) -> bool:
    """끝난 장의 일지를 한 번만 남긴다. 남겼으면 True."""
    if not page.get("day"):
        return False
    if any(r["day"] == page["day"] for r in past(provider, symbol, limit=10_000)):
        return False
    file = path()
    file.parent.mkdir(parents=True, exist_ok=True)
    with file.open("a", encoding="utf-8") as out:
        out.write(json.dumps({"provider": provider, "symbol": symbol, **page}, ensure_ascii=False) + "\n")
    return True
