"""토스 ↔ 공장 대응표를 사람이 읽는 표로(docs/TOSS-MAP.md). 표의 원본은 factory/toss_map.py — 이 문서를 손으로 고치지 말 것.

    .venv/Scripts/python scripts/toss_map_doc.py
"""
from __future__ import annotations

import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))
from marketlens.factory import toss_map as m  # noqa: E402

OUT = Path(__file__).resolve().parents[1] / "docs" / "TOSS-MAP.md"
WORD = {"screen": "화면", "inner": "안쪽", "rule": "안 냄", "hold": "보류", "todo": "**아직**"}


def main() -> None:
    rows = m.table()
    n = Counter(r["map"]["status"] for r in rows)
    out = ["# 토스 ↔ 공장 대응표", "",
           "토스증권 Open API 의 기능·필드·상태값(토스 낱말) 전부를 공장 화면의 자리에 잇는다. **원본은 `server/marketlens/factory/toss_map.py`**,",
           "이 문서는 `scripts/toss_map_doc.py` 가 만든다(손으로 고치지 말 것). 빈칸은 `test_toss_map.py` 가 막는다.", "",
           "상태: 화면 = 그림·글판·말로 나온다 · 안쪽 = 화면을 움직이는 데 쓴다 · 안 냄 = 규칙으로 숨긴다 · 보류 = 아직 안 만든 쓰기(조건주문 — 사용자가 말할 때만) · 아직 = 채울 자리", "",
           f"합계 {len(rows)} — " + " · ".join(f"{WORD[k]} {n.get(k, 0)}" for k in WORD), "",
           "## 공장 자리", "", "| 자리 | 뜻 | 이어진 토스 낱말 수 |", "|---|---|---|"]
    for pid, desc in m.PLACES.items():
        out.append(f"| `{pid}` | {desc} | {sum(pid in r['map']['places'] for r in rows)} |")
    for kind, head in (("endpoint", "기능"), ("field", "필드"), ("enum", "상태값")):
        out += ["", f"## 토스 {head}", "", "| 토스 | 토스 낱말 | 상태 | 공장 자리 | 공장 낱말 · 이유 |", "|---|---|---|---|---|"]
        for r in rows:
            if r["kind"] != kind:
                continue
            mp = r["map"]
            note = " · ".join(x for x in (mp["word"], mp["why"]) if x)
            out.append(f"| `{r['key']}` | {r['word']} | {WORD[mp['status']]} | {', '.join(mp['places'])} | {note} |")
    OUT.write_text("\n".join(out) + "\n", encoding="utf-8")
    sys.stdout.reconfigure(encoding="utf-8")
    print(f"{OUT.name}: {len(rows)}줄 · " + " · ".join(f"{WORD[k]} {n.get(k, 0)}" for k in WORD))


if __name__ == "__main__":
    main()
