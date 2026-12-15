"""토스 ↔ 공장 대응표(factory/toss_map.py) — 빈칸이 없는지 잰다.

사용자: "토스에 있는 기능이나 문장 어떠한 단어들이 전부 지금 이 프로그램에서 일대일 대응 혹은 일대다 대응
다대다 대응으로 이루어져 있어야 해." 그래서 양쪽 다 잰다 — 토스 낱말이 대응 없이 남아도, 공장 자리가 토스에
하나도 안 이어져도 실패다. `todo` 는 상한으로 묶어 두고, 채울 때마다 상한을 내린다(늘어나면 실패).
"""
from __future__ import annotations

import re
from pathlib import Path

from marketlens.factory import toss_map as m

STATUSES = {"screen", "inner", "rule", "hold", "todo"}
TODO_MAX = 0   # 26단계 7차에 142 → 0. 늘어나면 실패
ROOT = Path(m.__file__).resolve().parents[1]


def test_every_toss_term_has_a_place():
    missing = [t["key"] for t in m.table() if not t["map"]]
    assert not missing, f"대응 없는 토스 낱말 {len(missing)}개: {missing[:20]}"


def test_statuses_and_places_are_known():
    for t in m.table():
        mp = t["map"]
        assert mp["status"] in STATUSES, t["key"]
        unknown = [p for p in mp["places"] if p not in m.PLACES]
        assert not unknown, f"{t['key']} → 없는 자리 {unknown}"
        if mp["status"] in ("screen", "todo"):
            assert mp["places"], f"{t['key']} 는 자리가 있어야 한다"
        if mp["status"] in ("rule", "hold"):
            assert mp["why"], f"{t['key']} 는 왜 안 내는지 적어야 한다"


def test_every_place_maps_back_to_toss():
    used = {p for t in m.table() for p in t["map"]["places"]}
    orphans = [p for p in m.PLACES if p not in used]
    assert not orphans, f"토스 낱말에 안 이어진 공장 자리: {orphans}"


def test_screen_endpoints_are_really_called():
    """「화면」 이라 적은 기능은 실제로 부르거나, 같은 값을 어디서 받는지 적혀 있어야 한다."""
    code = "\n".join(p.read_text(encoding="utf-8") for p in (ROOT).rglob("*.py") if p.name != "toss_map.py")
    for key, mp in m.ENDPOINTS.items():
        if mp["status"] not in ("screen", "inner"):
            continue
        path = key.split(" ", 1)[1]
        stem = re.sub(r"/\{[^}]+\}.*$", "", path) if path.endswith("}") else path
        tail = path.rstrip("/").split("/")[-1]
        called = stem in code or (not tail.startswith("{") and f"/{tail}" in code)
        assert called or mp["why"], f"{key} 를 부르는 코드가 없다 — 같은 값을 어디서 받는지 why 에 적을 것"


def test_todo_only_shrinks():
    todo = [t["key"] for t in m.table() if t["map"]["status"] == "todo"]
    assert len(todo) <= TODO_MAX, f"아직 대응이 빈 토스 낱말 {len(todo)}개(상한 {TODO_MAX}): {todo[:15]}"
