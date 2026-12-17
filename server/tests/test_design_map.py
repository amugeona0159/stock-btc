"""대응 설계(docs/DESIGN-MAP.md) — 토스 명세 낱말이 전부 물건에 이어져 있나."""
import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def _load():
    spec = importlib.util.spec_from_file_location("design_map", ROOT / "scripts" / "design_map.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_every_toss_term_lands_on_an_object():
    m = _load()
    tg = m.targets()
    assert len(tg) == len(m.TERMS)
    assert [k for k, v in tg.items() if not v] == []
    assert {o for v in tg.values() for o, _ in v} <= set(m.O)


def test_every_endpoint_is_mapped_and_known():
    m = _load()
    eps = {t["key"] for t in m.TERMS if t["kind"] == "endpoint"}
    assert eps == set(m.EP)
