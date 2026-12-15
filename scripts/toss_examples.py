"""토스 Open API 명세에서 **예시 응답만** 뽑아 가상 토스(`server/marketlens/sandbox/vtoss.py`)가 쓰는 표로 둔다.

    .venv/Scripts/python scripts/toss_examples.py <openapi.json>

가상 토스는 응답 모양을 지어내지 않는다 — 명세가 보여 준 예시를 그대로 내거나, 그 모양에 장부 값만 바꿔 끼운다
(CLAUDE.md 「픽스처는 생산 코드가 만드는 것만 흉내낸다」). 토스가 명세를 고치면 이걸 다시 돌린다.
뽑는 것: 경로·메서드·응답 코드마다 예시 {이름: 값}. 예시가 하나뿐이면 이름은 `_`.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "server" / "marketlens" / "sandbox" / "toss_examples.json"
# 공개 저장소라 예시 종목도 「널리 알려진 것」만 남긴다(CLAUDE.md 로고·예시 규칙) — 미국 심볼은 아래 둘만 두고
# 나머지는 MSFT 로 바꿔 적는다(어느 종목을 바꿨는지도 저장소에 안 남게 이름을 적지 않는다).
KEEP_US = {"AAPL", "NVDA"}


def examples(spec: dict) -> dict:
    out: dict = {}
    for path, ops in spec.get("paths", {}).items():
        for method, op in ops.items():
            if not isinstance(op, dict):
                continue
            for code, res in (op.get("responses") or {}).items():
                body = ((res or {}).get("content") or {}).get("application/json") or {}
                named = {k: v.get("value") for k, v in (body.get("examples") or {}).items() if isinstance(v, dict)}
                if "example" in body:
                    named = {"_": body["example"], **named}
                if named:
                    out.setdefault(f"{method.upper()} {path}", {})[str(code)] = named
    return out


def main() -> None:
    spec = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    got = examples(spec)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps({"version": (spec.get("info") or {}).get("version"), "examples": got}, ensure_ascii=False, indent=1) + "\n"
    text = re.sub(r'"symbol": "([A-Z][A-Z.]*)"',
                  lambda m: m.group(0) if m.group(1) in KEEP_US | {"KOSPI", "KOSDAQ"} else '"symbol": "MSFT"', text)
    OUT.write_text(text, encoding="utf-8")
    print(f"{OUT.name}: 경로·메서드 {len(got)}개")


if __name__ == "__main__":
    main()
