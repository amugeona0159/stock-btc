"""손님 눈에 보이는 글을 한 파일로 뽑는다(지시 21-2) — docs/SCREEN-WORDS.md.

web/src 의 .ts/.tsx 에서 한글이 든 문자열·JSX 글을 주석을 빼고 뽑는다. 화면에 안 나가는 글(콘솔·주석)이
조금 섞여도 괜찮다 — 빠지는 것보다 낫다. 낱말표(같은 것 여러 이름)·말투 검사가 이 목록을 읽는다.
"""
import re, sys, pathlib
ROOT = pathlib.Path(__file__).resolve().parents[1]
HAN = re.compile(r"[가-힣]")
def strip_comments(src: str) -> str:
    out, i, n = [], 0, len(src)
    q = None
    while i < n:
        c = src[i]
        if q:
            out.append(c)
            if c == "\\": out.append(src[i + 1:i + 2]); i += 2; continue
            if c == q: q = None
            i += 1; continue
        if c in "\"'`": q = c; out.append(c); i += 1; continue
        if src.startswith("//", i):
            j = src.find("\n", i); j = n if j < 0 else j; i = j; continue
        if src.startswith("/*", i):
            j = src.find("*/", i + 2); j = n if j < 0 else j + 2
            out.append("\n" * src.count("\n", i, j)); i = j; continue
        if src.startswith("{/*", i): pass
        out.append(c); i += 1
    return "".join(out)
LIT = re.compile(r"\"((?:[^\"\\\n]|\\.)*)\"|'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`|>([^<>{}]*[가-힣][^<>{}]*)<")
def words(path: pathlib.Path):
    src = strip_comments(path.read_text(encoding="utf-8"))
    for m in LIT.finditer(src):
        t = next(g for g in m.groups() if g is not None)
        t = " ".join(t.split())
        if HAN.search(t):
            yield src.count("\n", 0, m.start()) + 1, t
def main():
    rows = []
    for p in sorted((ROOT / "web/src").rglob("*.ts*")):
        rel = p.relative_to(ROOT).as_posix()
        for ln, t in words(p):
            rows.append((rel, ln, t))
    if "--print" in sys.argv:
        for r in rows: print(f"{r[0]}:{r[1]}\t{r[2]}")
        return
    out = ["# 화면 글 전부 (scripts/screen_words.py 가 만든다 — 손으로 고치지 말 것)", "",
           f"{len(rows)}줄. 주석은 뺐다. 화면에 안 나가는 글이 조금 섞여 있을 수 있다.", ""]
    cur = None
    for f, ln, t in rows:
        if f != cur: out += ["", f"## {f}", ""]; cur = f
        out.append(f"- {ln}: {t.replace('|', '¦')}")
    (ROOT / "docs/SCREEN-WORDS.md").write_text("\n".join(out) + "\n", encoding="utf-8")
    print(len(rows))
if __name__ == "__main__": main()
