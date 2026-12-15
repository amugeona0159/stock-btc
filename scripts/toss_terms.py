"""토스증권 Open API 명세 → 토스 낱말 목록(server/marketlens/factory/toss_terms.json).

토스가 내는 기능(엔드포인트)·필드·상태값과 그 한글 낱말을 한 줄씩 뽑는다. 명세 원문은 저장소에 넣지 않고
이름과 한글 낱말 한 토막만 남긴다. 대응표(factory/toss_map.py)는 이 목록을 **하나도 빠짐없이** 덮어야 하고
test_toss_map.py 가 그걸 잰다 — 토스가 명세를 늘리면 이 스크립트를 다시 돌려 빈칸이 검사에 걸리게 한다.

    .venv/Scripts/python scripts/toss_terms.py <openapi.json>
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "server" / "marketlens" / "factory" / "toss_terms.json"


def first(text: str | None) -> str:
    t = (text or "").strip().split("\n")[0].strip()
    t = re.split(r"(?<=[.다])\s", t)[0]
    return t.rstrip(".").strip()[:60]


def enum_words(desc: str | None) -> dict[str, str]:
    """설명의 `- VALUE: 뜻` 줄이나 `| VALUE | 뜻 |` 표에서 값마다 뜻을 꺼낸다."""
    out: dict[str, str] = {}
    for line in (desc or "").split("\n"):
        m = re.match(r"\s*-\s*`?([A-Z0-9_]+)`?\s*:\s*(.+)", line) or re.match(r"\s*\|\s*`?([A-Z0-9_]+)`?\s*\|\s*([^|]+)\|", line)
        if m:
            out[m.group(1)] = first(m.group(2))
    return out


def build(spec: dict) -> list[dict]:
    terms: list[dict] = []
    for path, ops in spec["paths"].items():
        for method, op in ops.items():
            terms.append({"key": f"{method.upper()} {path}", "kind": "endpoint", "word": first(op.get("summary"))})
    for name, s in spec["components"]["schemas"].items():
        if "enum" in s:
            words = enum_words(s.get("description"))
            for v in s["enum"]:
                terms.append({"key": f"{name}={v}", "kind": "enum", "word": words.get(v, v)})
        for field, p in (s.get("properties") or {}).items():
            terms.append({"key": f"{name}.{field}", "kind": "field", "word": first(p.get("description") or p.get("title")) or field})
            vals = p.get("enum") or (p.get("items") or {}).get("enum")
            if vals:
                words = enum_words(p.get("description"))
                for v in vals:
                    terms.append({"key": f"{name}.{field}={v}", "kind": "enum", "word": words.get(v, v)})
    seen, uniq = set(), []
    for t in terms:
        if t["key"] not in seen:
            seen.add(t["key"])
            uniq.append(t)
    return uniq


def main() -> None:
    spec = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    terms = build(spec)
    OUT.write_text(json.dumps(terms, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    kinds = {k: sum(t["kind"] == k for t in terms) for k in ("endpoint", "field", "enum")}
    sys.stdout.reconfigure(encoding="utf-8")
    print(f"{len(terms)}개 → {OUT.name} {kinds}")


if __name__ == "__main__":
    main()
