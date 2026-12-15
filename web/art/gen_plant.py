"""내 주식 공장(21단계) 그림 — 사용자가 처음 보여 준 참고 그림의 **기법**(짙은 1px 외곽선·바닥 그림자·두 톤 타일·작은 기계와 얇은 벨트·
머리 큰 사람·크림 벽·나무 틀·유리 진열장)으로 우리 그림을 새로 그린다. 그 그림의 얼굴·글자·배치를 베끼지 않는다.

사람·소품은 손으로 찍은 글자 격자(`art`)로, 반복 무늬는 `Grid` 로. 팔레트는 `palette.txt` 만 쓴다. 빛은 왼쪽 위.

    python web/art/gen_plant.py
"""
from gen_vehicles import Grid, write


def art(rows, sub=None):
    """글자 격자 → Grid. `sub` 로 자리표시 글자(X·x 모자 색 등)를 바꾼다."""
    w = max(len(r) for r in rows)
    g = Grid(w, len(rows))
    for y, r in enumerate(rows):
        assert len(r) == w, (len(r), w, r)
        for x, ch in enumerate(r):
            ch = (sub or {}).get(ch, ch)
            if ch != ".":
                g.dot(x, y, ch)
    return g


# ── Kenney Tiny Factory(CC0) — 생산동 그림체의 바탕 ─────────────
# 원본 `kenney/tiny-factory.png`(16×16 칸, 12열). 칸을 팔레트 글자 격자로 옮겨 우리 줄기(build_sprites)로 굽는다 — 그림 줄기는 하나.
# 팔레트에 없는 색이 나오면 멈춘다(색이 조용히 늘지 않게).
from pathlib import Path as _Path
_KEN = None


def _palette_rev():
    rev = {}
    for line in (_Path(__file__).parent / "palette.txt").read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        ch, col = line.split()[:2]
        if col.startswith("#"):
            rev.setdefault(col.lower(), ch)
    return rev


def kenney(i, sub=None):
    """Tiny Factory 칸 i → Grid(16×16). `sub` 로 글자를 바꾼다(모자 색 등)."""
    global _KEN
    from PIL import Image
    if _KEN is None:
        _KEN = (Image.open(_Path(__file__).parent / "kenney" / "tiny-factory.png").convert("RGBA"), _palette_rev())
    im, rev = _KEN
    x0, y0 = (i % 12) * 16, (i // 12) * 16
    g = Grid(16, 16)
    for y in range(16):
        for x in range(16):
            r, gg, b, a = im.getpixel((x0 + x, y0 + y))
            if a == 0:
                continue
            ch = rev["#%02x%02x%02x" % (r, gg, b)]
            g.dot(x, y, (sub or {}).get(ch, ch))
    return g


# ── 바닥·벽 ──────────────────────────────────────────────

def tile(kind):
    """생산동·사무실 바닥 16×16(23단계, 사용자 "디자인 이쁘게") — 참고 그림처럼 정사각 타일, 줄눈은 **바닥과 가까운 색**(a)으로 은은하게:
    위·왼쪽 밝은 테(h 반 줄), 오른쪽·아래 줄눈. b 는 한 칸 짙은 타일(장면이 다섯 칸에 하나 섞는다).
    예전 줄눈 타일은 줄눈이 진해(q) 바둑판처럼 시끄러웠다 — 그래서 진한 색은 안 쓴다."""
    g = Grid(16, 16)
    g.rect(0, 0, 16, 16, "V" if kind == "a" else "0")
    g.rect(0, 0, 15, 1, "~" if kind == "a" else "V"); g.rect(0, 0, 1, 15, "~" if kind == "a" else "V")
    g.rect(15, 0, 1, 16, "a"); g.rect(0, 15, 16, 1, "a")
    return g

def wood_floor(kind):
    """사무실 나무 바닥 16×8 — 널 한 장(위 밝은 줄, 아래 줄눈), 이음매는 줄마다 엇갈린다."""
    g = Grid(16, 8)
    g.rect(0, 0, 16, 8, "c")
    g.rect(0, 0, 16, 1, "C"); g.rect(0, 7, 16, 1, "t")
    x = 5 if kind == "a" else 11
    g.rect(x, 1, 1, 6, "t"); g.dot(x + 1, 1, "C")
    return g


def cream(kind):
    """크림 벽 16×16 — 거의 민무늬. low 는 아래 걸레받이(나무)."""
    g = Grid(16, 16)
    g.rect(0, 0, 16, 16, "m")
    if kind == "low":
        g.rect(0, 12, 16, 4, "t"); g.rect(0, 12, 16, 1, "c"); g.rect(0, 15, 16, 1, "b")
    return g


# ── 라인 ─────────────────────────────────────────────────

def lamp(g, x, y, col, lit):
    """둥근 등 4×4 — 외곽선 고리, 가운데 2×2 색, 켜지면 왼쪽 위 한 칸 반짝."""
    for (dx, dy) in ((1, 0), (2, 0), (0, 1), (3, 1), (0, 2), (3, 2), (1, 3), (2, 3)):
        g.dot(x + dx, y + dy, "A")
    g.rect(x + 1, y + 1, 2, 2, col)
    if lit:
        g.dot(x + 1, y + 1, lit)


def machine(state):
    """라인 기계(포장기) 28×18 — Kenney 그림체(2px 자두 외곽선·푸른 철판). 위 3줄은 라인 색 띠(장면이 칠한다),
    왼쪽 화면(장면이 최근 체결가 선을 그린다 — 꺼지면 짙은 유리에 빛 한 줄), 오른쪽 위 둥근 등 둘(왼쪽 = 가동, 오른쪽 = 오늘 방향),
    오른쪽 아래 배출구(고무 커튼, 오른쪽이 열려 벨트로 이어진다). state: on · up · down · off · alarm."""
    g = Grid(28, 18)
    g.rect(0, 0, 28, 18, "A")
    for (x, y) in ((0, 0), (27, 0), (0, 17), (27, 17)):
        g.dot(x, y, ".")
    g.rect(2, 2, 24, 3, "W")                                   # 색 띠 자리(장면이 덮는다)
    g.rect(2, 5, 24, 1, "D")
    g.rect(2, 6, 24, 10, "B")
    g.rect(2, 6, 24, 1, "L"); g.rect(2, 6, 1, 10, "L")         # 빛
    g.rect(25, 7, 1, 9, "D"); g.rect(3, 15, 23, 1, "D")         # 그늘
    off = state == "off"
    g.rect(3, 7, 12, 8, "A")                                   # 화면
    g.rect(4, 8, 10, 6, "N" if off else "J")
    if off:
        for (x, y) in ((11, 9), (12, 9), (10, 10), (11, 10), (9, 11)):
            g.dot(x, y, "z")
    run = {"on": "E", "up": "E", "down": "E", "alarm": "R", "off": "N"}[state]
    day = {"on": "L", "up": "R", "down": "U", "alarm": "R", "off": "N"}[state]
    hi = {"E": "j", "R": "Y", "U": "S", "L": "2", "N": None}
    lamp(g, 16, 7, run, None if off else hi[run])
    lamp(g, 21, 7, day, None if off else hi[day])
    g.rect(15, 11, 13, 5, "A")                                 # 배출구
    g.rect(16, 12, 12, 4, "N")
    for x in (17, 19, 21, 23):
        g.rect(x, 12, 1, 3, "z")
    return g

def belt(frame):
    """벨트 16×9, 4프레임 — Kenney 컨베이어를 얇게: 위 2px 외곽선, 밝은 레일, 철판 띠에 갈매기(>)가 오른쪽으로 흐른다, 그늘, 아래 외곽선."""
    g = Grid(16, 9)
    g.rect(0, 0, 16, 2, "A"); g.rect(0, 2, 16, 1, "L")
    g.rect(0, 3, 16, 4, "B")
    for x0 in range(frame * 2 - 8, 16, 8):
        for (dx, dy) in ((0, 0), (1, 0), (1, 1), (2, 1), (1, 2), (2, 2), (0, 3), (1, 3)):
            g.dot(x0 + dx, 3 + dy, "L")
    g.rect(0, 7, 16, 1, "D"); g.rect(0, 8, 16, 1, "A")
    return g

def trunk(frame):
    """세로 벨트 10×16, 4프레임 — 같은 그림체, 갈매기(v)가 아래로 흐른다."""
    g = Grid(10, 16)
    g.rect(0, 0, 2, 16, "A"); g.rect(2, 0, 1, 16, "L")
    g.rect(3, 0, 4, 16, "B")
    for y0 in range(frame * 2 - 8, 16, 8):
        for (dx, dy) in ((0, 0), (3, 0), (0, 1), (1, 1), (2, 1), (3, 1), (1, 2), (2, 2)):
            g.dot(3 + dx, y0 + dy, "L")
    g.rect(7, 0, 1, 16, "D"); g.rect(8, 0, 2, 16, "A")
    return g

def gift(kind, size):
    """벨트 위 상자(체결 하나) 크기 s 5·m 6·l 8 — 상자 **전체 색이 방향**(사용자 2026-12-15: "판매는 파란 박스, 사는 건 빨간 박스, 많이 사면 큰 박스").
    up = 빨간 상자(값이 올라 체결 — 사는 쪽이 붙은 것으로 추정) · down = 파란 상자(내려 체결 — 파는 쪽) · flat = 골판지(값 그대로).
    가운데 흰 띠는 포장 테이프(상자로 읽히게). 토스 체결에는 사고판 쪽이 없어 직전 체결가와 견준다(틱 규칙) — 범례가 '추정' 이라 밝힌다."""
    n = {"s": 5, "m": 6, "l": 8}[size]
    g = Grid(8, 8)
    y0 = 8 - n
    body, top, tape = {"up": ("r", "R", "Y"), "down": ("u", "U", "2"), "flat": ("T", "V", "Z")}[kind]
    g.box(0, y0, n, n, body, "A")
    g.rect(1, y0 + 1, n - 2, max(1, (n - 2) // 2), top)
    mid = (n - 1) // 2
    g.rect(mid, y0 + 1, 1 if n < 8 else 2, n - 2, tape)
    return g

def crate(kind):
    """창고 선반 상자 8×6 — box 원금 안 · up 번 몫(빨간 띠) · down 빠져나감(파란 띠) · ghost 잃은 몫(파란 점선 빈 자리)."""
    g = Grid(8, 6)
    if kind == "ghost":
        # 빈 자리 — 속은 비우고(바닥이 비친다) 파란 점선 테두리만. 채워진 상자로 읽히면 안 된다.
        for x in range(0, 8, 2):
            g.dot(x, 0, "u"); g.dot(x + 1, 5, "u")
        for y in range(0, 6, 2):
            g.dot(0, y + 1, "u"); g.dot(7, y, "u")
        return g
    g.box(0, 0, 8, 6, "T", "A")
    g.rect(1, 1, 6, 2, "V")
    band = {"box": "Z", "up": "R", "down": "U"}[kind]
    g.rect(3, 1, 2, 4, band)
    if kind == "up":
        g.dot(3, 1, "Y")
    return g

def rack():
    """창고 선반 28×28 — 상자(8×6) 3열 × 4단이 안에 들어간다(안쪽 x2..25, y2..25). Kenney 그림체: 2px 기둥(볼트 점), 위 가로대,
    층마다 보(상자가 놓이면 가려진다), 아래 받침. 안은 비워 둔다(빈 자리 = 잃은 몫 점선이 바닥 위에 보이게)."""
    g = Grid(28, 28)
    g.rect(0, 0, 28, 2, "A"); g.rect(2, 1, 24, 1, "L")
    g.rect(0, 0, 2, 28, "A"); g.rect(26, 0, 2, 28, "A")
    g.rect(1, 1, 1, 26, "B"); g.rect(26, 1, 1, 26, "D")
    for y in range(4, 26, 5):
        g.dot(1, y, "N"); g.dot(26, y, "N")
    for y in (7, 13, 19):
        g.rect(2, y, 24, 1, "L"); g.rect(2, y + 1, 24, 1, "D")
    g.rect(0, 26, 28, 2, "A"); g.rect(2, 26, 24, 1, "D")
    return g

# ── 사람(머리 큰 꼬마) ───────────────────────────────────

WORKER = [
    "....kkkk....",
    "..kkXXXXkk..",
    ".kXXXYXXXXk.",
    "kxxxxxxxxxxk",
    ".kbbbbbbbbk.",
    ".kbffffffbk.",
    ".kfkffffkfk.",
    ".kffffffffk.",
    "..kfffFffk..",
    "...kkkkkk...",
    "..kuuWWuuk..",
    ".kfuuuuuufk.",
    ".kkuuuuuukk.",
    "..knnkknnk..",
    "..knnk.knk..",
    "..kkk..kkk..",
]
WORKER_BLINK = WORKER[:6] + [".kfkkffkkfk.", ".kffffffffk."] + WORKER[8:]
WORKER_CARRY = WORKER[:10] + [
    "..kuuWWuuk..",
    ".kckkkkkkck.",
    ".kcCtCCtCck.",
    ".kcttttttck.",
    "..knnk.knk..",
    "..kkk..kkk..",
]
# 모자·기계 띠 색은 라인을 가르는 이름표일 뿐이다 — 빨강·파랑은 오름·내림의 뜻이 있어 쓰지 않는다.
HATS = {"yellow": ("y", "o"), "green": ("j", "e"), "white": ("W", "G"), "orange": ("O", "r")}


# 생산동 작업자 = Kenney 안전모 작업자(칸 120). 모자 색만 라인마다 바꾼다(이름표일 뿐 — 빨강·파랑은 오름·내림이라 안 쓴다).
KHATS = {"orange": {}, "yellow": {"P": "Q", "Q": "Y"}, "green": {"P": "e", "Q": "E"}, "white": {"P": "L", "Q": "W"}}


def worker(hat, pose):
    """16×16 — idle · blink(눈 감음) · carry(상자를 가슴 앞에 든다: 체결 상자가 나올 때)."""
    g = kenney(120, KHATS[hat])
    if pose == "blink":
        for x in range(16):
            if g.px[7][x] == "J":
                g.px[7][x] = "I"
            if g.px[8][x] == "J":
                g.px[8][x] = "I"
        g.rect(6, 8, 1, 1, "A"); g.rect(10, 8, 1, 1, "A")
    if pose == "carry":
        g.box(4, 10, 8, 5, "T", "A"); g.rect(5, 11, 6, 1, "V"); g.rect(7, 11, 2, 3, "Z")
        g.dot(3, 12, "i"); g.dot(12, 12, "i")
    return g


# 책상 뒤 사람(머리·어깨만 12×11) — 직원 셋(머리 색·옷), 사장(흰 안전모 + 넥타이).
SEATED = [
    "...kkkkkk...",
    "..kHHHHHHk..",
    ".kHHHHHHHHk.",
    ".kHffffffHk.",
    ".kfkffffkfk.",
    ".kffffffffk.",
    "..kffFFffk..",
    "...kkkkkk...",
    "..kSSWWSSk..",
    ".kSSSSSSSSk.",
    ".kSSSSSSSSk.",
]
BOSS = [
    "...kkkkkk...",
    "..kWWWWWWk..",
    ".kWWWYWWWWk.",
    "kGGGGGGGGGGk",
    ".kbffffffbk.",
    ".kfkffffkfk.",
    "..kffFFffk..",
    "...kkkkkk...",
    "..knnWWnnk..",
    ".knnnWRnnnk.",
    ".knnnnRnnnk.",
]


def seated(kind):
    """책상 뒤 사람 16×12 — Kenney 작업자(칸 120)의 머리·어깨만. 직원은 안전모를 머리카락 색으로, 옷 색을 바꾼다.
    사장은 흰 안전모 그대로 + 넥타이(노랑 — 빨강·파랑은 오름·내림이라 안 쓴다)."""
    hair, dark, shirt, shade = {"a": ("b", "1", "W", "2"), "b": ("A", "A", "U", "u"), "c": ("t", "b", "E", "e"),
                                "boss": ("W", "L", "N", "J")}[kind]
    k = kenney(120, {"Q": hair, "P": dark, "L": shirt, "B": shade})
    g = Grid(16, 12)
    for y in range(12):
        for x in range(16):
            ch = k.px[y][x]
            if ch != ".":
                g.dot(x, y, ch)
    if kind == "boss":
        g.dot(7, 10, "Q"); g.dot(8, 10, "Q"); g.dot(7, 11, "y"); g.dot(8, 11, "y")
    return g


# ── 사무실·창고 소품 ─────────────────────────────────────

def desk():
    """사무 책상 앞모습 36×14 — 나무 상판(밝은 윗면), 앞판, 다리 사이 그늘."""
    g = Grid(36, 14)
    g.rect(1, 12, 34, 2, "q")
    g.box(0, 0, 36, 4, "c", "k"); g.rect(1, 1, 34, 1, "C")
    g.box(2, 3, 32, 9, "t", "k"); g.rect(3, 4, 30, 1, "c")
    g.rect(14, 6, 8, 1, "b")                                    # 서랍 손잡이
    return g


def monitor(state):
    """책상 모니터 14×11 — 화면은 오름(빨간 선)·내림(파란 선)·꺼짐. 시장 지수 방향."""
    g = Grid(14, 11)
    g.box(0, 0, 14, 8, "n" if state != "off" else "K", "k")
    g.rect(1, 1, 12, 1, "K")
    if state in ("up", "down"):
        c = "R" if state == "up" else "S"
        pts = [(2, 6), (4, 5), (6, 6), (8, 4), (10, 3), (11, 2)] if state == "up" else [(2, 2), (4, 3), (6, 2), (8, 4), (10, 5), (11, 6)]
        for x, y in pts:
            g.dot(x, y, c)
        for (x1, y1), (x2, y2) in zip(pts, pts[1:]):
            if x2 - x1 == 2:
                g.dot(x1 + 1, (y1 + y2) // 2, c)
    g.rect(6, 8, 2, 2, "d"); g.rect(4, 10, 6, 1, "k")
    return g


def plant():
    """화분 12×16 — 잎 세 덩이(밝은 왼쪽 위), 테라코타 화분."""
    return art([
        "....kkk.....",
        "...kjjEk....",
        ".kkkjEEkkk..",
        "kjjEkEkjjEk.",
        "kjEEEkEEEEk.",
        ".kEEeEeEEek.",
        "..kkEeeEkk..",
        "...kkeekk...",
        "..kkkkkkkk..",
        "..kOOOOOok..",
        "...kOOOok...",
        "...kOoOok...",
        "...kooook...",
        "....kkkk....",
        "...qqqqqq...",
        "............",
    ])


def poster():
    """벽 차트 포스터 18×22 — 흰 종이에 오르는 막대 넷(빨강, 한국식 오름)과 선."""
    g = Grid(18, 22)
    g.box(0, 0, 18, 22, "t", "k"); g.box(2, 2, 14, 18, "W", "w")
    for i, h in enumerate((4, 6, 8, 11)):
        x = 4 + i * 3
        g.rect(x, 17 - h, 2, h, "R" if i % 2 else "r")
    for x, y in ((4, 11), (7, 9), (10, 7), (13, 4)):
        g.dot(x, y, "E"); g.dot(x + 1, y, "E")
    return g


def board():
    """칠판 84×38 — 나무 틀 + 짙은 초록 판 + 분필 받침. 글은 DOM."""
    g = Grid(84, 38)
    g.box(0, 0, 84, 36, "t", "k")
    g.rect(1, 1, 82, 1, "c")
    g.box(3, 3, 78, 30, "v", "k")
    g.rect(4, 4, 76, 1, "e")
    g.rect(28, 35, 28, 3, "t"); g.rect(28, 37, 28, 1, "k"); g.rect(34, 35, 4, 1, "W")
    return g


def _plate(g, x, y, w, h, face="B", hi="L", band="D"):
    """Kenney Ancient 판 짜임 — 모서리 한 칸 깎은 자두 먹 테 + 안쪽 꺾임 한 칸, 왼쪽·위 밝은 테 1칸, 아래 그늘 띠 2칸."""
    g.rect(x + 1, y, w - 2, h, "A"); g.rect(x, y + 1, w, h - 2, "A")
    g.rect(x + 1, y + 1, w - 2, h - 2, face)
    for cx, cy in ((x + 1, y + 1), (x + w - 2, y + 1), (x + 1, y + h - 2), (x + w - 2, y + h - 2)):
        g.dot(cx, cy, "A")
    g.rect(x + 2, y + 1, w - 4, 1, hi); g.rect(x + 1, y + 2, 1, h - 5, hi)
    g.rect(x + 2, y + h - 3, w - 4, 2, band)


def _rivet(g, x, y):
    g.dot(x, y, "N"); g.dot(x - 1, y - 1, "L")


def case(kind):
    """유리 진열장 64×56 — Kenney 철판 틀(`_plate`), 리벳은 일부러 고르지 않은 간격, 짙은 유리(안쪽 오른쪽·아래가 빛 받는 턱),
    유리 빛은 길이가 다른 짧은 줄 둘, 오른쪽 눈금은 길고 짧게 번갈아. 안의 금괴·지폐 묶음은 장면이 쌓는다(유리 안 = x 5..58, y 7..49).
    kind: gold(배당) · cash(내 금고) — 그림은 같고 이름판(DOM)이 다르다."""
    g = Grid(64, 56)
    g.rect(2, 53, 60, 3, "q")                                   # 바닥 그림자
    _plate(g, 0, 0, 64, 54)
    for x in (6, 15, 49, 58):                                   # 위 리벳 — 가운데는 이름판 자리
        _rivet(g, x, 3)
    for x in (8, 27, 40, 56):
        g.dot(x, 51, "N")                                       # 아래 띠 리벳
    g.rect(4, 6, 56, 44, "A")                                   # 유리 테
    g.rect(5, 7, 54, 42, "J")
    g.rect(5, 48, 54, 1, "N"); g.rect(58, 7, 1, 42, "N")        # 안쪽 턱(빛 받는 쪽)
    g.rect(4, 50, 56, 1, "L")                                   # 받침 턱
    for k in range(6):                                          # 유리 빛 — 긴 줄 하나, 떨어진 짧은 줄 하나
        g.dot(9 + k, 19 - k, "W")
    for k in range(3):
        g.dot(12 + k, 21 - k, "L")
    g.dot(54, 9, "N"); g.dot(55, 9, "N"); g.dot(55, 10, "N")    # 오른쪽 위 구석 반사
    for y, n in ((14, 3), (22, 2), (30, 3), (38, 2)):            # 눈금
        g.rect(57 - n, y, n, 1, "L")
    return g


def cash():
    """지폐 묶음 8×5 — 초록 묶음, 가운데 띠."""
    g = Grid(8, 5)
    g.box(0, 0, 8, 5, "E", "e"); g.rect(1, 1, 6, 1, "j"); g.rect(3, 0, 2, 5, "Y")
    return g


def gold():
    """금괴 8×5."""
    g = Grid(8, 5)
    g.rect(1, 0, 6, 2, "Y"); g.rect(0, 2, 8, 3, "y"); g.rect(0, 4, 8, 1, "o"); g.dot(1, 0, "W")
    g.dot(0, 2, "k"); g.dot(7, 2, "k")
    return g


def coin():
    """동전 6×5."""
    return art([
        ".kkkk.",
        "kYYyyk",
        "kYyyok",
        "kyyook",
        ".kkkk.",
    ])


def boxes():
    """창고 상자 더미 26×22 — 아래 둘, 위 하나."""
    g = Grid(26, 22)
    g.rect(1, 20, 24, 2, "q")
    for x, y in ((0, 10), (13, 10), (6, 0)):
        g.box(x, y, 13, 11, "c", "k"); g.rect(x + 1, y + 1, 11, 1, "C"); g.rect(x + 5, y + 1, 3, 9, "C")
    return g


def cart():
    """손수레 18×14."""
    return art([
        "...............kk.",
        "..............k.k.",
        ".............k....",
        "kkkkkkkkkkkkk.....",
        "kGGGGGGGGGGGk.....",
        "kGllllllllllk.....",
        "kGGGGGGGGGGGk.....",
        "kkkkkkkkkkkkk.....",
        "..kk......kk......",
        ".kddk....kddk.....",
        ".kdgk....kdgk.....",
        "..kk......kk......",
        "..................",
        ".qqqqqqqqqqqq.....",
    ])


def bin_():
    """휴지통 9×11."""
    return art([
        "kkkkkkkkk",
        "kGGGGGGGk",
        "kkkkkkkkk",
        ".kglglgk.",
        ".kglglgk.",
        ".kglglgk.",
        ".kglglgk.",
        ".kglglgk.",
        ".kkkkkkk.",
        "..qqqqq..",
        ".........",
    ])


# ── 위 띠: 창·시계·전광판 ────────────────────────────────

def window(kind):
    """공장 창 34×26 — Kenney 철판 창틀(2px 자두 먹 테, 밝은 위·왼쪽, 짙은 아래·오른쪽), 가운데 십자 창살로 유리 넷,
    유리 위·왼쪽에 틀 그늘 한 줄, 아래 튀어나온 창턱(밝은 윗면) + 벽에 진 그림자.
    frame 은 유리 칸(4..30 × 4..20)을 비워 둔다 — 장면이 그 아래에 하늘(날씨·밤·먼 건물 윤곽)을 그린다. glass 는 맑은 날 그림(범례용)."""
    g = Grid(34, 26)
    g.rect(1, 24, 32, 2, "M")                    # 벽에 진 그림자
    g.rect(0, 0, 34, 23, "A")
    g.rect(1, 1, 32, 21, "B")
    g.rect(1, 1, 32, 1, "L"); g.rect(1, 1, 1, 21, "L")       # 빛은 왼쪽 위
    g.rect(1, 21, 32, 1, "D"); g.rect(32, 1, 1, 21, "D")
    g.rect(3, 3, 28, 1, "N"); g.rect(3, 3, 1, 18, "N")      # 유리 위·왼쪽 틀 그늘
    if kind == "frame":
        g.rect(4, 4, 27, 17, ".")
    else:
        g.rect(4, 4, 27, 17, "S")
        for k in range(4):
            g.dot(6 + k, 8 - k, "2"); g.dot(20 + k, 18 - k, "2")
    g.rect(16, 3, 2, 18, "B"); g.dot(17, 3, "D"); g.rect(17, 4, 1, 17, "D")   # 세로 창살(오른쪽 그늘)
    g.rect(3, 11, 28, 2, "B"); g.rect(4, 12, 27, 1, "D"); g.rect(16, 11, 1, 1, "L")   # 가로 창살
    g.rect(3, 21, 28, 1, "A")
    # 창턱 — 틀보다 한 칸씩 튀어나온 철판
    g.rect(0, 22, 34, 2, "A"); g.rect(1, 22, 32, 1, "L"); g.rect(1, 23, 32, 1, "z")
    return g


CLOCK = {"w": 28, "h": 32, "cx": 13, "cy": 18}


def _spans(d):
    """홀수 지름 d 원의 줄마다 반폭. 계단이 1·2칸씩 고르게 줄어드는 표 — hypot 문턱으로 칸마다 재면 계단이 울퉁불퉁해진다."""
    import math
    r = d / 2
    return [int(math.floor(math.sqrt(max(0, r * r - dy * dy)))) for dy in range(-(d // 2), d // 2 + 1)]


def _disc(g, cx, cy, d, ch):
    for i, h in enumerate(_spans(d)):
        g.rect(cx - h, cy - d // 2 + i, 2 * h + 1, 1, ch)


def clock():
    """공장 벽시계 28×32 — 에셋 시계의 짜임(깨끗한 원 외곽·테 한 겹·크림 판·눈금 넷은 굵게·가운데 한 점)을 따른다.
    원은 반폭 표(`_spans`)로 한 줄씩 찍어 계단을 고르게, 지름은 홀수라 가운데가 한 칸에 선다. 종 둘은 다리로 테에 붙는다(장 단계가 바뀌면 장면이 흔든다).
    판 가운데 = (13, 18). 바늘·초침은 장면이 지금 시각으로 그린다."""
    W, H, cx, cy = CLOCK["w"], CLOCK["h"], CLOCK["cx"], CLOCK["cy"]
    g = Grid(W, H)
    _disc(g, cx + 1, cy + 1, 25, "M")                       # 벽 그림자(오른쪽 아래 한 칸)
    bell = ["...A...", "..AQA..", ".AYQQA.", "AQYQQQA", "AQQQQyA", "AAAAAAA"]
    for bx, mir in ((0, False), (21, True)):
        for y, row in enumerate(bell):
            for x, ch in enumerate(row[::-1] if mir else row):
                if ch != ".":
                    g.dot(bx + x, 2 + y, ch)
        for x, y in (((4, 8), (5, 8), (5, 9)) if not mir else ((22, 8), (21, 8), (21, 9))):
            g.dot(x, y, "A")                                 # 다리 — 종 밑에서 테까지
    g.rect(cx - 1, 2, 3, 3, "A"); g.dot(cx, 3, "B"); g.dot(cx, 5, "A")   # 망치 받침
    _disc(g, cx, cy, 25, "A")
    s23, s21 = _spans(23), _spans(21)
    for i, h in enumerate(s23):                              # 철판 테 2칸 — 빛은 왼쪽 위
        y = cy - 11 + i
        for x in range(cx - h, cx + h + 1):
            d = (x - cx) + (y - cy)
            g.dot(x, y, "L" if d < -4 else "D" if d > 4 else "B")
    _disc(g, cx, cy, 19, "A")
    _disc(g, cx, cy, 17, "m")
    for dx, dy in ((0, -7), (0, -6), (7, 0), (6, 0), (0, 7), (0, 6), (-7, 0), (-6, 0)):
        g.dot(cx + dx, cy + dy, "A")                         # 3·6·9·12 — 두 칸
    for dx, dy in ((4, -6), (6, -4), (6, 4), (4, 6), (-4, 6), (-6, 4), (-6, -4), (-4, -6)):
        g.dot(cx + dx, cy + dy, "z")
    g.rect(cx - 5, cy - 3, 1, 2, "W"); g.dot(cx - 4, cy - 4, "W")   # 유리 빛 — 왼쪽 위 짧은 호(눈금과 안 닿게)
    return g


def banner():
    """가운데 전광판 120×36 — 나무 틀, 짙은 화면, 옅은 격자. 그림(지금 열린 시장 지수의 최근 일봉 종가 선)은 장면이, 글은 DOM 이."""
    g = Grid(120, 36)
    g.box(0, 0, 120, 34, "t", "k"); g.rect(1, 1, 118, 1, "c")
    g.box(3, 3, 114, 28, "n", "k")
    for y in (9, 15, 21):
        for x in range(5, 115, 3):
            g.dot(x, y, "K")
    g.rect(2, 34, 116, 2, "M")
    return g


def phone():
    """책상 전화 10×7 — 먹색 수화기, 회색 몸통. 울릴 때 장면이 흔든다."""
    return art([
        ".kkkkkkkk.",
        "kddkkkkddk",
        ".kk....kk.",
        ".kggggggk.",
        "kgglWlWggk",
        "kggggggggk",
        ".kkkkkkkk.",
    ])



def cabinet():
    """서류함 14×22 — 회색 서랍 셋(손잡이·이름표), 바닥 그림자."""
    g = Grid(14, 22)
    g.rect(1, 20, 12, 2, "q")
    g.box(0, 0, 14, 20, "G", "k"); g.rect(1, 1, 12, 1, "l")
    for k in range(3):
        y = 2 + k * 6
        g.box(2, y, 10, 5, "l", "d"); g.rect(5, y + 2, 4, 1, "k"); g.dot(3, y + 1, "W")
    return g


def cooler():
    """정수기 12×24 — 위 파란 물통(빛 한 줄), 흰 몸통, 가운데 꼭지 하나와 아래 물받이(꼭지 둘은 눈처럼 읽혔다; 빨강·파랑은 오름·내림이라 안 쓴다)."""
    return art([
        "...kkkkkk...",
        "..kSSSSwSk..",
        "..kSSSSwSk..",
        "..kSSSSSSk..",
        "..kuSSSSuk..",
        "...kkkkkk...",
        ".kkkkkkkkkk.",
        ".kWWWWWWWlk.",
        ".kWWWWWWWlk.",
        ".kWWkkkkWlk.",
        ".kWWkddkWlk.",
        ".kWWWkkWWlk.",
        ".kWWWWWWWlk.",
        ".kWkkkkkkWk.",
        ".kWkggggkWk.",
        ".kWWWWWWWlk.",
        ".kWWWWWWWlk.",
        ".kllllllllk.",
        ".kkkkkkkkkk.",
        "..qqqqqqqq..",
        "............",
        "............",
        "............",
        "............",
    ])


# ── 22단계: 토스 계좌의 나머지(대기 주문·조건주문·주문 가능 현금) ─────────────

def slip(side):
    """작업 지시서(대기 주문) 7×9 — 클립보드: 자두 먹 테, 위 집게(사는 주문 빨강·파는 주문 파랑 — 토스와 같은 한국식), 흰 종이에 줄 셋."""
    clip = "R" if side == "buy" else "U"
    return art([
        "..AAA..",
        ".A" + clip * 3 + "A.",
        "AAAAAAA",
        "A22222A",
        "A2zzz2A",
        "A22222A",
        "A2zz22A",
        "A22222A",
        "AAAAAAA",
    ])


def capsule(cur):
    """기송관 캡슐(24단계 돈 길) 5×8 — 은행과 금고를 잇는 관을 타는 철 통. 가운데 띠 = 통화(원화 노랑·달러 초록). 빨강·파랑은 오름·내림이라 안 쓴다."""
    band = "Q" if cur == "krw" else "E"
    hi = "Y" if cur == "krw" else "j"
    return art([
        ".AAA.",
        "ALLBA",
        "ALBDA",
        "A" + hi + band + band + "A",
        "A" + band + band + "eA" if cur == "usd" else "A" + band + band + "yA",
        "ALBDA",
        "ABBDA",
        ".AAA.",
    ])


def envelope():
    """결제 대기 봉투(24단계) 9×7 — 산·판 돈이 아직 결제(국내 D+2) 안 됐다. 크림 종이 + 노랑 봉인, 금고 지붕에 얹는다."""
    return art([
        "AAAAAAAAA",
        "A2mmmmm2A",
        "AM2mmm2MA",
        "AmM2Q2MmA",
        "AmmMQMmmA",
        "AmmmmmmmA",
        "AAAAAAAAA",
    ])


def sensor(state):
    """감시 센서(조건주문) 9×7 — 선반 위에 얹는 작은 철판 상자, 앞 렌즈, 위 램프(감시 중 노랑·쉬는 중 회색)."""
    lamp = "Q" if state == "on" else "z"
    hi = "Y" if state == "on" else "B"
    return art([
        "...AAA...",
        "..A" + lamp + hi + lamp + "A..",
        ".AAAAAAA.",
        "ALLBBBBDA",
        "ALAJJABDA",
        "ABBBBBDDA",
        ".AAAAAAA.",
    ])


def safe():
    """현금 금고(주문 가능 현금) 36×42 — Kenney 철판 몸통(`_plate`), 한 칸 들어간 문(밝은 위·왼쪽 = 튀어나온 문), 경첩 둘, 고른 원 다이얼(`_disc`),
    손잡이, 발, 바닥 그림자. 리벳 간격은 일부러 고르지 않다. 돈이 얼마인지는 그림이 아니라 글(DOM)이 말한다."""
    g = Grid(36, 42)
    g.rect(2, 39, 34, 3, "q")                                   # 바닥 그림자
    g.rect(3, 37, 6, 2, "A"); g.rect(27, 37, 6, 2, "A")          # 발
    _plate(g, 0, 0, 36, 38)
    for x, y in ((4, 3), (31, 3), (4, 33), (31, 33)):
        _rivet(g, x, y)
    # 문 — 자두 먹 홈 한 줄, 그 안 문판(위·왼쪽 밝음, 아래·오른쪽 그늘)
    g.rect(6, 5, 24, 28, "A")
    g.rect(7, 6, 22, 26, "z")
    g.rect(7, 6, 22, 1, "B"); g.rect(7, 6, 1, 26, "B")
    g.rect(8, 31, 21, 1, "D"); g.rect(28, 7, 1, 25, "D")
    for y in (9, 25):                                           # 경첩
        g.rect(5, y, 3, 4, "A"); g.dot(6, y + 1, "L"); g.dot(6, y + 2, "B")
    cx, cy = 15, 19                                             # 다이얼
    _disc(g, cx, cy, 11, "A")
    _disc(g, cx, cy, 9, "B")
    for i, h in enumerate(_spans(9)):                           # 왼쪽 위 빛
        y = cy - 4 + i
        for x in range(cx - h, cx + h + 1):
            if (x - cx) + (y - cy) < -3:
                g.dot(x, y, "L")
            elif (x - cx) + (y - cy) > 3:
                g.dot(x, y, "D")
    _disc(g, cx, cy, 3, "N")
    for dx, dy in ((0, -3), (3, 0), (0, 3), (-3, 0)):
        g.dot(cx + dx, cy + dy, "A")
    g.dot(cx, cy - 4, "Q")                                      # 눈금 표시
    g.rect(23, 13, 4, 13, "A"); g.rect(24, 14, 1, 11, "L"); g.rect(25, 14, 1, 11, "D")   # 손잡이
    g.rect(24, 18, 2, 3, "Q"); g.dot(24, 18, "Y")
    return g


def pallet():
    """입고 대기 팔레트(안 가진 종목에 걸어 둔 매수 주문) 28×12 — 나무 팔레트 위에 투명 비닐로 싼 상자 셋(점선 = 아직 안 들어온 것)."""
    g = Grid(28, 12)
    g.rect(1, 11, 26, 1, "q")
    g.rect(0, 8, 28, 3, "A")
    g.rect(1, 8, 26, 1, "c"); g.rect(1, 9, 26, 1, "t")
    for x in (2, 12, 23):
        g.rect(x, 9, 3, 1, "b")
    for k in range(3):
        x = 1 + k * 9
        for i in range(0, 8, 2):
            g.dot(x + i, 1, "u"); g.dot(x + i, 7, "u")
        for j in range(1, 8, 2):
            g.dot(x, j, "u"); g.dot(x + 7, j, "u")
        g.dot(x + 7, 1, "u"); g.dot(x + 7, 7, "u")
    return g


# 우리 그림(사무실·창고 소품)을 생산동(Kenney) 그림체 색으로 — 외곽선 먹 → 자두 먹, 중성 회색 → 푸른 철판.
KCOL = {"k": "A", "K": "N", "d": "D", "g": "z", "G": "B", "l": "L", "w": "2"}


def kc(g):
    for row in g.px:
        for x, ch in enumerate(row):
            row[x] = KCOL.get(ch, ch)
    return g


# ── 23단계 종목 로고 — 토스 로고 판(정사각 바탕색 + 흰 무늬)을 둥근 13×13 도트 판으로 손으로 다시 그린다 ──
# 바탕 글자 '.' 는 판 색(bg), 판 밖은 둥글게 깎고 1px 자두 외곽선(A). 무늬는 11×11 안에.
# 25단계: 손그림은 널리 알려진 종목만(공개 저장소 — 주인 보유가 드러나지 않게). 나머지는 서버 자동 로고(`server/marketlens/factory/logos.py`), 그것도 없으면 글자 배지.
LOGOS = {
    "AAPL": ("5", [
        "...........",
        "......W....",
        ".....W.....",
        "...WW.WW...",
        "..WWWWWWW..",
        "..WWWWWW...",
        "..WWWWWW...",
        "..WWWWWWW..",
        "...WWWWWW..",
        "....WW.W...",
        "...........",
    ]),
    # 테슬라 — 위 아치 + 끝이 벌어진 T
    "TSLA": ("6", [
        "...........",
        "...........",
        "..WWWWWWW..",
        "...........",
        "..WWWWWWW..",
        "..W.WWW.W..",
        ".....W.....",
        ".....W.....",
        ".....W.....",
        ".....W.....",
        "...........",
    ]),
    # 나스닥100(QQQ·QQQM) — 토스도 글자 판이라 "100"
    "QQQ": ("7", [
        "...........",
        "...........",
        "...........",
        "..W.WWW.WWW",
        ".WW.W.W.W.W",
        "..W.W.W.W.W",
        "..W.W.W.W.W",
        "..W.WWW.WWW",
        "...........",
        "...........",
        "...........",
    ]),
}
LOGOS["QQQM"] = LOGOS["QQQ"]


def logo(sym):
    bg, rows = LOGOS[sym]
    g = Grid(13, 13)
    c = 6.0
    inside = lambda x, y: (x - c) ** 2 + (y - c) ** 2 <= 5.6 ** 2
    for y in range(13):
        for x in range(13):
            if inside(x, y):
                ch = rows[y - 1][x - 1] if 1 <= y <= 11 and 1 <= x <= 11 else "."
                g.dot(x, y, bg if ch == "." else ch)
    for y in range(13):
        for x in range(13):
            if not inside(x, y) and any(0 <= x + dx < 13 and 0 <= y + dy < 13 and inside(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                g.dot(x, y, "A")
    return g


def forklift():
    """작은 지게차 24×13(오른쪽을 본다, 왼쪽은 장면이 뒤집는다) — 대량 체결 때 창고 바닥을 오간다(23단계).
    Kenney 노랑 몸통 + 자두 외곽, 위 안전 지붕 아래 안전모 운전자, 뒤 평형추, 앞 마스트와 포크, 둥근 바퀴 둘. 짐은 장면이 포크 위에 얹는다(x 15, y 1)."""
    g = Grid(24, 13)
    g.rect(1, 0, 10, 1, "A"); g.rect(1, 0, 1, 6, "A"); g.rect(10, 0, 1, 6, "A")     # 안전 지붕·기둥
    g.rect(2, 1, 8, 1, "D")
    g.rect(5, 2, 4, 1, "A"); g.rect(5, 3, 1, 2, "A"); g.rect(8, 3, 1, 2, "A")       # 운전자: 안전모 + 얼굴
    g.rect(6, 2, 2, 1, "P"); g.rect(6, 3, 2, 2, "i"); g.dot(7, 4, "I")
    g.rect(0, 5, 14, 5, "A")                                                          # 몸통
    g.rect(1, 6, 12, 3, "Q"); g.rect(1, 6, 12, 1, "Z"); g.rect(1, 8, 12, 1, "P")
    g.rect(1, 6, 3, 3, "D"); g.rect(1, 6, 3, 1, "L")                                  # 평형추
    g.rect(13, 0, 3, 11, "A"); g.rect(14, 1, 1, 9, "D")                               # 마스트
    g.rect(15, 9, 9, 2, "A"); g.rect(16, 9, 7, 1, "G")                                # 포크
    for x0 in (1, 8):                                                                  # 둥근 바퀴(4×4)
        g.rect(x0 + 1, 9, 2, 1, "A"); g.rect(x0, 10, 4, 2, "A"); g.rect(x0 + 1, 12, 2, 1, "A")
        g.rect(x0 + 1, 10, 2, 2, "g"); g.dot(x0 + 1, 10, "G")
    return g


if __name__ == "__main__":
    H = "# gen_plant.py 가 만든다 — 손으로 고치지 말 것."
    write("p_tile", (16, 16), [(k, tile(k)) for k in ("a", "b")], H)
    write("p_wood", (16, 8), [(k, wood_floor(k)) for k in ("a", "b")], H)
    write("p_cream", (16, 16), [(k, cream(k)) for k in ("plain", "low")], H)
    write("p_machine", (28, 18), [(k, machine(k)) for k in ("on", "up", "down", "off", "alarm")], H)
    write("p_belt", (16, 9), [(f"b{k}", belt(k)) for k in range(4)], H)
    write("p_trunk", (10, 16), [(f"t{k}", trunk(k)) for k in range(4)], H)
    write("p_gift", (8, 8), [(f"{k}_{s}", gift(k, s)) for k in ("up", "down", "flat") for s in ("s", "m", "l")], H)
    write("p_rack", (28, 28), [("rack", rack())], H)
    write("p_crate", (8, 6), [(k, crate(k)) for k in ("box", "up", "down", "ghost")], H)
    write("p_worker", (16, 16), [(f"{h}_{p}", worker(h, p)) for h in KHATS for p in ("idle", "blink", "carry")], H)
    write("p_seated", (16, 12), [(k, seated(k)) for k in ("a", "b", "c", "boss")], H)
    write("p_desk", (36, 14), [("desk", kc(desk()))], H)
    write("p_monitor", (14, 11), [(k, kc(monitor(k))) for k in ("up", "down", "flat", "off")], H)
    write("p_plant", (12, 16), [("pot", kc(plant()))], H)
    write("p_poster", (18, 22), [("chart", kc(poster()))], H)
    write("p_board", (84, 38), [("board", kc(board()))], H)
    write("p_case", (64, 56), [(k, kc(case(k))) for k in ("gold", "cash")], H)
    write("p_cash", (8, 5), [("stack", kc(cash()))], H)
    write("p_gold", (8, 5), [("bar", kc(gold()))], H)
    write("p_coin", (6, 5), [("coin", kc(coin()))], H)
    write("p_boxes", (26, 22), [("pile", kc(boxes()))], H)
    write("p_cart", (18, 14), [("cart", kc(cart()))], H)
    write("p_bin", (9, 11), [("bin", kc(bin_()))], H)
    write("p_window", (34, 26), [(k, window(k)) for k in ("frame", "glass")], H)
    write("p_clock", (CLOCK["w"], CLOCK["h"]), [("face", clock())], H)
    write("p_banner", (120, 36), [("sign", kc(banner()))], H)
    cab = kenney(72)   # Kenney 철제 서랍장 — 원래 칸은 바닥 테가 없다(타일로 이어 쓰는 칸). 따로 세우면 바닥이 뚫려 보여 맨 아래 줄을 외곽선으로 닫는다(25단계)
    cab.px[15] = list(".AAAAAAAAAAAAAA.")
    write("p_cabinet", (16, 16), [("cab", cab)], H)
    write("p_cooler", (12, 24), [("cool", kc(cooler()))], H)
    write("p_phone", (10, 7), [("phone", kc(phone()))], H)
    write("p_slip", (7, 9), [(k, slip(k)) for k in ("buy", "sell")], H)
    write("p_capsule", (5, 8), [(k, capsule(k)) for k in ("krw", "usd")], H)
    write("p_envelope", (9, 7), [("env", envelope())], H)
    write("p_sensor", (9, 7), [(k, sensor(k)) for k in ("on", "off")], H)
    write("p_safe", (36, 42), [("safe", safe())], H)
    write("p_pallet", (28, 12), [("wait", pallet())], H)
    write("p_lift", (24, 13), [("lift", forklift())], H)
    write("p_logo", (13, 13), [(k, logo(k)) for k in LOGOS], H)
    print("ok")
