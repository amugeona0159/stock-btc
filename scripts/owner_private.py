"""공개 전 점검 시험(`server/tests/test_public_repo.py`)이 찾을 '주인 보유 종목' 목록을 만든다.

떠 있는 이 PC 서버(127.0.0.1:8000)의 토스 계좌에서 보유 종목 이름·기호를 읽어
`alerts/owner-private.txt`(git 무시)에 한 줄씩 쓴다. 저장소에는 아무것도 안 남는다.
널리 알려진 것(추천 표 `screen/names.py` 에 이름이 있는 종목, 날씨 대용 QQQ·SPY)은 빼고 쓴다 —
그건 저장소 여기저기에 예시로 나와도 주인 보유가 드러나지 않는다.

    .venv/Scripts/python scripts/owner_private.py
"""
from __future__ import annotations

import json
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "server"))
OUT = ROOT / "alerts" / "owner-private.txt"
WIDE = {"QQQ", "SPY"}


def main() -> int:
    from marketlens.screen import names
    with urllib.request.urlopen("http://127.0.0.1:8000/api/factory/account", timeout=30) as r:
        items = json.load(r).get("items") or []
    if not items:
        sys.stderr.write("보유 종목을 못 읽었어요 — 서버(8000)와 토스 연결을 확인해 주세요\n")
        return 1
    lines = []
    for it in items:
        sym, name = str(it.get("symbol") or ""), str(it.get("name") or "")
        if sym in WIDE or names.of(sym):
            continue
        lines += [x for x in (name, sym) if x]
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text("# 공개 저장소에 나오면 안 되는 주인 보유 종목(이름·기호) — scripts/owner_private.py 가 씀\n"
                   + "\n".join(lines) + "\n", encoding="utf-8")
    sys.stderr.write(f"{len(lines)}줄 썼어요 → {OUT.relative_to(ROOT)}\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
