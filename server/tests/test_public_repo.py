"""공개 전 점검 — git 이 추적하는 파일(= 공개 저장소에 올라가는 것)에 새면 안 되는 것이 없는지.

지시함 1-4. 넷을 본다:
1. `.env` 의 값(토스 키·DART 키·연락처) — 실패 문장에는 **키 이름만** 쓴다(값을 찍으면 그게 또 샌다).
2. `alerts/` — 주문 기록·견학 도감·알림 같은 이 PC 의 기록. 하나도 추적되면 안 된다.
3. 토스 시세가 찍힌 캡처 — `.gitignore` 와 같은 이름 꼴. 처음 보는 그림 묶음도 실패시켜 한 번 들여다보게 한다.
4. 주인 보유 종목 이름·기호 — 목록은 `alerts/owner-private.txt`(git 무시, `scripts/owner_private.py` 가 이 PC 서버에서 만든다).
   없으면 이 칸만 건너뛴다(Actions 처럼 계좌가 없는 곳). 로고 표처럼 **일부러 넓게 그린 표**에는 나와도 된다 —
   유명 종목 여럿 사이에 섞여 주인 것이 드러나지 않게 하는 게 그 표의 규칙이다(.claude/rules/factory.md 「로고」).
저장소 **기록(지난 커밋)** 은 보지 않는다 — 지운 캡처·옛 인계 글은 기록에 남아 있다(docs/TOSS-TERMS.md).
"""
from __future__ import annotations

import fnmatch
import re
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
BINARY = (".png", ".jpg", ".jpeg", ".gif", ".ico", ".pkl", ".woff", ".woff2", ".ttf", ".otf", ".zip")

# 비밀이 아닌 켜고 끄는 값 — 저장소 곳곳에 같은 글자가 나와도 새는 게 아니다.
NOT_SECRET = {"FACTORY_BRAND_LOGOS", "MARKET_LENS_WATCH", "TOSS_VIRTUAL"}

# 토스 시세가 찍히는 그림(2026-12-22 에 64장 뺌 — .gitignore 와 같은 꼴).
TOSS_SHOTS = ["screenshots/app-*", "screenshots/chart-screen.png", "screenshots/chart-screen-buy.png", "screenshots/factory-*", "screenshots/gamecheck-*",
              "screenshots/idle-*", "screenshots/journal-*", "screenshots/live-*", "screenshots/outside-*",
              "screenshots/portrait-*", "screenshots/qty-*", "screenshots/replay-kr*", "screenshots/visits.png"]
# 들여다보고 남긴 묶음 — 끼운 응답(가짜 숫자)이나 토스 아닌 시세(바이낸스·야후)로 찍힌다.
KNOWN_SHOTS = ("chart-", "i12", "mini", "mock-", "phone", "plant-", "readme-", "report-", "solo-", "weather-", "web")

# 일부러 넓게 그린 표(유명 종목 수십 개) — 여기 섞인 이름은 주인 보유를 드러내지 않는다.
WIDE_TABLES = {"web/art/brand_logos.py", "web/art/gen_plant.py", "web/art/p_logo.txt", "web/art/palette.txt",
               "web/public/sprites/sprites.json", "web/src/plant/atlas.gen.ts"}


def tracked() -> list[str]:
    out = subprocess.run(["git", "-c", "core.quotepath=off", "ls-files", "-z"], cwd=ROOT, capture_output=True, check=True)
    return [f for f in out.stdout.decode("utf-8").split("\0") if f]


def texts() -> dict[str, str]:
    got = {}
    for f in tracked():
        if f.lower().endswith(BINARY):
            continue
        p = ROOT / f
        try:
            got[f] = p.read_text(encoding="utf-8")
        except (UnicodeDecodeError, FileNotFoundError, IsADirectoryError):
            continue
    return got


def env_values() -> dict[str, str]:
    p = ROOT / ".env"
    if not p.exists():
        return {}
    vals = {}
    for line in p.read_text(encoding="utf-8").splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            k, v = line.split("=", 1)
            k, v = k.strip(), v.strip().strip('"').strip("'")
            if k not in NOT_SECRET and len(v) >= 6:
                vals[k] = v
    return vals


def test_env_values_are_not_tracked():
    assert ".env" not in tracked()
    vals = env_values()
    if not vals:
        pytest.skip(".env 가 없어 볼 값이 없어요")
    files = texts()
    # 코드에 적힌 공개 기본값(`os.environ.get("키", "값")`)과 같으면 비밀이 아니다 — .env 가 기본값을 그대로 둔 것.
    defaults = {m.group(1): m.group(2) for t in files.values()
                for m in re.finditer(r'environ\.get\(\s*"([A-Z_]+)"\s*,\s*"([^"]*)"', t)}
    vals = {k: v for k, v in vals.items() if defaults.get(k) != v}
    leaks = sorted({(k, f) for f, t in files.items() for k, v in vals.items() if v in t})
    assert not leaks, "추적 파일에 .env 값이 있어요(키 이름만 적음): " + ", ".join(f"{k} → {f}" for k, f in leaks)


def test_no_alerts_files_are_tracked():
    got = [f for f in tracked() if f.startswith("alerts/")]
    assert not got, f"alerts/ 는 이 PC 기록이라 올리면 안 돼요: {got}"


def test_no_toss_price_captures_are_tracked():
    shots = [f for f in tracked() if f.startswith("screenshots/") and f.lower().endswith(BINARY)]
    toss = [f for f in shots if any(fnmatch.fnmatch(f, pat) for pat in TOSS_SHOTS)]
    assert not toss, f"토스 시세가 찍히는 그림이에요: {toss}"
    new = [f for f in shots if not Path(f).name.startswith(KNOWN_SHOTS)]
    assert not new, (f"처음 보는 그림 묶음이에요 — 토스 시세가 찍혔는지 열어 보고, 괜찮으면 KNOWN_SHOTS 에, "
                     f"찍혔으면 .gitignore 와 TOSS_SHOTS 에 더해 주세요: {new}")


def owner_names() -> list[str]:
    p = ROOT / "alerts" / "owner-private.txt"
    if not p.exists():
        return []
    return [l.strip() for l in p.read_text(encoding="utf-8").splitlines() if l.strip() and not l.startswith("#")]


def test_owner_holdings_are_not_in_public_files():
    names = owner_names()
    if not names:
        pytest.skip("alerts/owner-private.txt 가 없어요 — 이 PC 에서 scripts/owner_private.py 로 만들어 주세요")
    pats = {n: re.compile(r"(?<![0-9A-Za-z가-힣])" + re.escape(n) + r"(?![0-9A-Za-z가-힣])") for n in names}
    leaks = sorted({(f, i) for f, t in texts().items() if f not in WIDE_TABLES
                    for i, (n, pat) in enumerate(pats.items()) if pat.search(t)})
    # 이름 대신 목록 줄 번호만 적는다 — 실패 문장이 로그로 나가도 보유가 안 드러나게.
    assert not leaks, "주인 보유 종목이 공개 파일에 있어요(owner-private.txt 줄 번호): " + ", ".join(f"{f} ← {i + 2}줄" for f, i in leaks)
