"""화면에 나가는 오류 글을 한 파일로 모은다(지시 26-4) → docs/ERROR-WORDS.md.

화면 코드(web/src)의 글과 서버가 화면으로 보내는 글(server/marketlens 의 문자열)에서 「못·실패·끊·오류·없어요·안 돼요·막혀」가 든 것만
뽑아, 「무슨 일이 있었나 + 무엇을 하면 되나」 두 마디인지 본다. 할 일 마디는 「주세요·보세요·확인·다시·켜·넣어·골라·기다려·채워져요」 같은 말로 어림한다 —
어림이라 표의 「할 일」 칸이 비어도 다 틀린 건 아니다. 사람이 읽고 고친다.
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BAD = re.compile(r"못 |못했|실패|끊겼|끊겨|오류|없어요|안 돼요|막혀|막았|거절|늦어요|틀렸")
DO = re.compile(r"주세요|보세요|확인|다시|켜|넣어|골라|기다려|채워져요|돌아와요|이어져요|바꿔|열어|눌러|에서 봐요|하면 돼요|됩니다|다음 장")
STR_TS = re.compile(r"(?:\"([^\"\n]{6,})\"|`([^`\n]{6,})`|'([^'\n]{6,})')")
STR_PY = re.compile(r"(?<![a-zA-Z])[fr]?(?:\"([^\"\n]{6,})\"|'([^'\n]{6,})')")
HANGUL = re.compile(r"[가-힣]")


def strip_comment(line: str, py: bool) -> str:
    s = line.strip()
    if py:
        return "" if s.startswith("#") else line.split("  #")[0]
    if s.startswith(("//", "*", "/*", "{/*")):
        return ""
    return line.split(" // ")[0]


def scan(base: Path, pattern: str, py: bool):
    out = []
    for path in sorted(base.rglob(pattern)):
        if "tests" in path.parts or "__pycache__" in path.parts:
            continue
        in_doc = False
        for no, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            if py and raw.strip().startswith(('"""', "'''")):
                in_doc = not in_doc if raw.strip().count('"""') + raw.strip().count("'''") == 1 else in_doc
                continue
            if in_doc:
                continue
            line = strip_comment(raw, py)
            for m in (STR_PY if py else STR_TS).finditer(line):
                text = next(g for g in m.groups() if g)
                if HANGUL.search(text) and BAD.search(text):
                    out.append((path.relative_to(ROOT).as_posix(), no, text.strip()))
    return out


def main() -> int:
    rows = scan(ROOT / "web" / "src", "*.ts*", py=False) + scan(ROOT / "server" / "marketlens", "*.py", py=True)
    seen, uniq = set(), []
    for f, n, t in rows:
        if t not in seen:
            seen.add(t)
            uniq.append((f, n, t))
    lack = [r for r in uniq if not DO.search(r[2])]
    md = ["# 오류 글 전부 (지시 26-4)", "",
          "`.venv/Scripts/python scripts/error_words.py` 가 만든다. 화면 코드와 서버가 화면으로 보내는 글에서 오류 낱말이 든 문자열만 뽑았다.",
          "「할 일」 칸은 어림(「주세요·확인·다시·켜…」가 있나)이다 — 빈 줄을 사람이 읽고, 할 일이 정말 없으면 고친다.", "",
          f"모두 {len(uniq)}개 · 할 일 말이 안 보이는 것 {len(lack)}개", "",
          "12-24 읽은 결과: 할 일이 안 보이는 것 대부분은 화면 글이 아니다 — 서버 로그(`%s` 가 든 줄)·대응표 설명(`toss_map.py`)·학습 스크립트 안 오류,"
          " 또는 할 일이 없는 상태 글(「아직 매도 완료한 종목이 없어요」·「이 주문은 정정할 수 없어요」)이다. 화면에 나가는데 할 일이 없던 것은 붙였다 —"
          " 토스 인증 만료·풀림·로그인 정보(→ 「토스 연결」에서 「연결 확인」), 키 없음, 통합 검색 시간 초과, 알림 신청 실패 둘, 종목 목록·거래내역 못 받음.", "",
          "| 어디 | 글 | 할 일 |", "|---|---|---|"]
    for f, n, t in uniq:
        md.append(f"| `{f}:{n}` | {t.replace('|', '/')} | {'○' if DO.search(t) else ''} |")
    (ROOT / "docs" / "ERROR-WORDS.md").write_text("\n".join(md) + "\n", encoding="utf-8")
    print(f"{len(uniq)}개 · 할 일 없음 {len(lack)}개")
    if "--lack" in sys.argv:
        for f, n, t in lack:
            print(f"{f}:{n}  {t}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
