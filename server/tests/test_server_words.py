"""서버가 화면으로 보내는 글도 낱말표(docs/WORDS.md)를 따른다 — 화면 코드는 saycheck S9 가 본다(지시 28-3)."""
import ast
from pathlib import Path

SRC = Path(__file__).resolve().parents[1] / "marketlens"
BANNED = ["산 것 적기", "살 만한", "기대 순위", "외인", "섹터", "허락", "못 불러왔", "못 읽었", "불러오는 중", "매매를 세웠",
          "사려는 ", "팔려는 ", "가진 종목 없음", "진입가", "주수", "출입증", "조건주문 고치기", "읽었다", "소식이 없", "레짐"]
SKIP = {"toss_map.py", "vtoss.py"}      # 대응표 설명 · 연습용 토스


def test_no_retired_words_in_server_text():
    hits = []
    for path in SRC.rglob("*.py"):
        if path.name in SKIP:
            continue
        tree = ast.parse(path.read_text(encoding="utf-8"))
        docs = {id(n.value) for n in ast.walk(tree) if isinstance(n, ast.Expr)}
        for node in ast.walk(tree):
            if isinstance(node, ast.Constant) and isinstance(node.value, str) and id(node) not in docs:
                hits += [f"{path.name}:{node.lineno} {w}" for w in BANNED if w in node.value]
    assert hits == []
