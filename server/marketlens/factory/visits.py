"""견학 도감 — 차트 옆 큰 공장으로 **구경한** 종목(`docs/FACTORY.md` 13단계).

산 종목이 아니라 본 종목을 모은다. 산 것을 모으면 "도감을 채우려고 더 산다" 가 되는데, 그건 이 저장소가
처음부터 막아 온 것(매매 횟수를 목표로 만들지 않는다)과 같은 함정이다.
- 전체 개수·남은 칸·보상이 없다. 처음 본 날 · 마지막으로 본 날만 적는다.
- 파일 하나(`alerts/factory-visits.json`), 지우지 않는다.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone

from ..alerts import store as alerts


def path():
    return alerts.FOLDER / "factory-visits.json"


def load() -> dict[str, dict]:
    file = path()
    if not file.exists():
        return {}
    try:
        return json.loads(file.read_text(encoding="utf-8"))
    except ValueError:
        return {}


def visit(provider: str, symbol: str, now: datetime | None = None) -> dict:
    """한 번 들렀다고 적는다. 같은 날 여러 번은 마지막 시각만 바뀐다."""
    at = (now or datetime.now(timezone.utc)).isoformat(timespec="seconds")
    rows = load()
    key = f"{provider}:{symbol}"
    row = rows.get(key) or {"provider": provider, "symbol": symbol, "first": at}
    row["last"] = at
    rows[key] = row
    file = path()
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")
    return row
