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


# ── 바닥·벽 ──────────────────────────────────────────────

def tile(kind):
    """주황 타일 16×16 — 두 톤(위·왼쪽 밝은 테), 오른쪽·아래 줄눈. 점을 찍지 않는다(줄지어 얼룩으로 보였다).
    b 는 밝은 테가 한 칸 더 두꺼운 타일 — 같은 판이 끝없이 되풀이되지 않게 아주 조금만 다르다."""
    g = Grid(16, 16)
    g.rect(0, 0, 16, 16, "H")
    g.rect(0, 0, 15, 1, "h"); g.rect(0, 0, 1, 15, "h")
    if kind == "b":
        g.rect(1, 1, 3, 1, "h"); g.rect(1, 1, 1, 3, "h")
    g.rect(15, 0, 1, 16, "q"); g.rect(0, 15, 16, 1, "q")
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

def machine(state):
    """라인 기계(포장기) 24×18 — 밝은 금속 함체(왼쪽 위 빛·오른쪽 아래 그늘·깎은 모서리), 위에 라인 색 띠(장면이 칠한다),
    왼쪽 화면(장면이 선을 그린다 — 꺼지면 짙은 회색 유리에 빛 한 줄), 오른쪽 위 둥근 등 둘(왼쪽 = 가동, 오른쪽 = 오늘 방향),
    오른쪽 아래 배출구(고무 커튼) — 벨트가 여기서 나간다, 체결 상자가 이 기계에서 나오는 모습. state: on · up · down · off · alarm."""
    g = Grid(24, 18)
    g.rect(1, 16, 22, 1, "q"); g.rect(2, 17, 20, 1, "q")          # 바닥 그림자
    g.rect(2, 15, 3, 2, "k"); g.rect(19, 15, 3, 2, "k")           # 발
    g.box(0, 0, 24, 16, "G", "k")
    g.dot(0, 0, "."); g.dot(23, 0, "."); g.dot(0, 15, "."); g.dot(23, 15, ".")
    g.rect(1, 1, 22, 3, "W")                                   # 색 띠 자리(장면이 덮는다)
    g.rect(1, 4, 22, 1, "k")
    g.rect(1, 5, 22, 1, "l"); g.rect(1, 5, 1, 9, "l")           # 빛
    g.rect(22, 5, 1, 10, "g"); g.rect(2, 14, 21, 1, "g")         # 그늘
    off = state == "off"
    g.box(3, 6, 12, 8, "d" if off else "n", "k")                 # 화면
    if off:
        g.dot(11, 7, "g"); g.dot(12, 7, "G"); g.dot(10, 8, "g"); g.dot(11, 8, "g"); g.dot(9, 9, "g")
    else:
        g.rect(4, 7, 10, 1, "K")
        g.dot(13, 12, "s")
    run = {"on": "E", "up": "E", "down": "E", "alarm": "R", "off": "d"}[state]
    day = {"on": "g", "up": "R", "down": "U", "alarm": "R", "off": "d"}[state]
    # 둥근 등 4×4(가운데 2×2 가 색, 켜지면 왼쪽 위 한 칸이 반짝)
    lit = {"E": "j", "R": "Y", "U": "S", "g": "G", "d": "d"}
    for lx, col in ((15, run), (19, day)):
        g.rect(lx + 1, 5, 2, 1, "k"); g.rect(lx + 1, 8, 2, 1, "k"); g.rect(lx, 6, 1, 2, "k"); g.rect(lx + 3, 6, 1, 2, "k")
        g.rect(lx + 1, 6, 2, 2, col)
        if state != "off":
            g.dot(lx + 1, 6, lit[col])
    g.box(16, 9, 7, 6, "K", "k")                                 # 배출구
    for x in (17, 19, 21):
        g.rect(x, 10, 1, 4, "d")
    g.rect(17, 10, 5, 1, "k")
    return g

def belt(frame):
    """벨트 16×8, 4프레임 — 위 레일(빛), 짙은 띠에 롤러 마디가 오른쪽으로 흐른다, 아래 레일, 바닥 그림자 두 줄."""
    g = Grid(16, 8)
    g.rect(0, 0, 16, 1, "k"); g.rect(0, 1, 16, 1, "G")
    g.rect(0, 2, 16, 2, "K")
    for x in range((frame * 2) % 4, 16, 4):
        g.rect(x, 2, 1, 2, "d")
    g.rect(0, 4, 16, 1, "g"); g.rect(0, 5, 16, 1, "k")
    g.rect(0, 6, 16, 1, "q")
    return g

def trunk(frame):
    """세로 벨트 8×16, 4프레임 — 왼쪽 레일 빛, 짙은 띠에 마디가 아래로 흐른다, 오른쪽 레일 그늘."""
    g = Grid(8, 16)
    g.rect(0, 0, 1, 16, "k"); g.rect(1, 0, 1, 16, "l")
    g.rect(2, 0, 4, 16, "K")
    for y in range((frame * 2) % 4, 16, 4):
        g.rect(2, y, 4, 1, "d")
    g.rect(6, 0, 1, 16, "g"); g.rect(7, 0, 1, 16, "k")
    return g

def gift(kind, size):
    """벨트 위 상자(체결 하나) — 리본 색이 방향: up 빨강 · down 파랑 · flat 갈색. 크기 s 5·m 6·l 8."""
    n = {"s": 5, "m": 6, "l": 8}[size]
    g = Grid(8, 8)
    y0 = 8 - n
    g.box(0, y0, n, n, "c", "k")
    g.rect(1, y0 + 1, n - 2, 1, "C")
    rib = {"up": "R", "down": "U", "flat": "t"}[kind]
    mid = n // 2
    g.rect(mid, y0 + 1, 1, n - 2, rib); g.rect(1, y0 + mid, n - 2, 1, rib)
    return g


def crate(kind):
    """창고 더미 상자 8×6 — box 원금 안 · up 번 몫(빨간 띠) · down 빠져나감(파란 띠) · ghost 잃은 몫(파란 점선 빈 자리)."""
    g = Grid(8, 6)
    if kind == "ghost":
        # 빈 자리 — 속은 비우고(바닥 타일이 비친다) 파란 점선 테두리만. 채워진 상자로 읽히면 안 된다.
        for x in range(0, 8, 2):
            g.dot(x, 0, "u"); g.dot(x + 1, 5, "u")
        for y in range(0, 6, 2):
            g.dot(0, y + 1, "u"); g.dot(7, y, "u")
        return g
    g.box(0, 0, 8, 6, "c", "k")
    g.rect(1, 1, 6, 1, "C")
    band = {"box": "t", "up": "R", "down": "U"}[kind]
    g.rect(3, 1, 2, 4, band)
    if kind == "up":
        g.dot(3, 1, "Y")
    return g


def rack():
    """창고 더미 선반 28×28 — 상자(8×6) 3열 × 4단이 안에 들어간다. 양옆 가는 기둥(볼트 점), 위 가로대, 아래 받침과 그림자.
    안은 비워 둔다(빈 자리 = 잃은 몫 점선이 바닥 위에 보이게)."""
    g = Grid(28, 28)
    g.rect(0, 0, 28, 1, "k"); g.rect(1, 1, 26, 1, "g")
    g.rect(0, 0, 1, 27, "k"); g.rect(27, 0, 1, 27, "k")
    g.rect(1, 1, 1, 25, "G")
    g.rect(26, 1, 1, 25, "g")
    for y in range(5, 25, 6):
        g.dot(1, y, "d")
    for y in (7, 13, 19):                                         # 층마다 보(상자가 놓이면 가려진다)
        g.rect(1, y, 26, 1, "G"); g.rect(1, y + 1, 26, 1, "k")
    g.rect(0, 26, 28, 1, "k")
    g.rect(1, 27, 27, 1, "q")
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


def worker(hat, pose):
    rows = {"idle": WORKER, "blink": WORKER_BLINK, "carry": WORKER_CARRY}[pose]
    main, dark = HATS[hat]
    return art(rows, {"X": main, "x": dark})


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
    if kind == "boss":
        return art(BOSS)
    hair, shirt = {"a": ("b", "W"), "b": ("k", "U"), "c": ("t", "E")}[kind]
    return art(SEATED, {"H": hair, "S": shirt})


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


def case(kind):
    """유리 진열장 64×56 — 회색 쇠틀, 짙은 유리(사선 빛 두 줄), 오른쪽 눈금. 안의 금괴·지폐 묶음은 장면이 쌓는다.
    kind: gold(배당) · cash(내 금고)."""
    g = Grid(64, 56)
    g.rect(2, 53, 60, 3, "q")
    g.box(0, 0, 64, 54, "g", "k")
    g.rect(1, 1, 62, 1, "l"); g.rect(1, 1, 1, 52, "G"); g.rect(62, 1, 1, 52, "d")
    g.box(4, 6, 56, 44, "n", "k")
    for k in range(14):
        g.dot(10 + k, 22 - k, "w"); g.dot(14 + k, 22 - k, "w")
    for y in (14, 22, 30, 38):
        g.rect(54, y, 4, 1, "W")
    g.rect(4, 50, 56, 2, "d")
    g.rect(20, 1, 24, 4, "e" if kind == "cash" else "t"); g.rect(20, 1, 24, 1, "E" if kind == "cash" else "c")   # 이름판 자리(글은 DOM)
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
    """창 32×22 — 짙은 외곽선, 회색 쇠틀(밝은 위·왼쪽), 하늘빛 유리 넷, 사선 빛, 아래 창턱 그림자.
    frame 은 유리 칸을 비워 둔다 — 장면이 그 아래에 날씨 색(하늘)을 칠한다. glass 는 맑은 날 그림(범례용)."""
    g = Grid(32, 22)
    g.rect(1, 20, 30, 2, "M")
    g.box(0, 0, 32, 20, "G", "k")
    g.rect(1, 1, 30, 1, "l")
    for gx, gy in ((3, 3), (17, 3), (3, 11), (17, 11)):
        g.box(gx, gy, 12, 7, "S", "u")
        if kind == "frame":
            g.rect(gx + 1, gy + 1, 10, 5, ".")
        g.dot(gx + 3, gy + 4, "W"); g.dot(gx + 4, gy + 3, "W"); g.dot(gx + 7, gy + 5, "w"); g.dot(gx + 8, gy + 4, "w")
    g.rect(1, 18, 30, 1, "d")
    return g


def clock():
    """벽시계 24×24 — 지름 23(가운데 한 칸이 중심 11,11), 먹색 테 + 회색 띠 + 흰 판, 눈금 열둘(3·6·9·12 는 길게),
    아래에 그림자 한 줄. 바늘·초침은 장면이 지금 시각으로 그린다."""
    import math
    g = Grid(24, 24)
    c = 11
    for y in range(24):
        for x in range(24):
            r = math.hypot(x - c, y - c)
            if r <= 11.4:
                g.dot(x, y, "k" if r > 10.4 else "d" if r > 9.5 else "W")
            elif math.hypot(x - c, y - c - 1) <= 11.4:
                g.dot(x, y, "M")
    for h in range(12):
        a = h / 12 * 2 * math.pi
        for rr in ((8.6,) if h % 3 else (6.8, 7.8, 8.8)):
            g.dot(round(c + math.sin(a) * rr), round(c - math.cos(a) * rr), "d" if h % 3 else "k")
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
    """정수기 12×24 — 위 파란 물통(빛 한 줄), 흰 몸통, 회색 꼭지 둘(빨강·파랑은 오름·내림 뜻이 있어 안 쓴다)."""
    return art([
        "...kkkkkk...",
        "..kSSSSwSk..",
        "..kSSSSwSk..",
        "..kSSSSSSk..",
        "..kuSSSSuk..",
        "...kkkkkk...",
        ".kkkkkkkkkk.",
        ".kWWWWWWWlk.",
        ".kWkkWWkkWk.",
        ".kWdkWWkdWk.",
        ".kWWWWWWWlk.",
        ".kWWWWWWWlk.",
        ".kWWWWWWWlk.",
        ".kWWWWWWWlk.",
        ".kWWWWWWWlk.",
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


if __name__ == "__main__":
    H = "# gen_plant.py 가 만든다 — 손으로 고치지 말 것."
    write("p_tile", (16, 16), [(k, tile(k)) for k in ("a", "b")], H)
    write("p_wood", (16, 8), [(k, wood_floor(k)) for k in ("a", "b")], H)
    write("p_cream", (16, 16), [(k, cream(k)) for k in ("plain", "low")], H)
    write("p_machine", (24, 18), [(k, machine(k)) for k in ("on", "up", "down", "off", "alarm")], H)
    write("p_belt", (16, 8), [(f"b{k}", belt(k)) for k in range(4)], H)
    write("p_trunk", (8, 16), [(f"t{k}", trunk(k)) for k in range(4)], H)
    write("p_gift", (8, 8), [(f"{k}_{s}", gift(k, s)) for k in ("up", "down", "flat") for s in ("s", "m", "l")], H)
    write("p_rack", (28, 28), [("rack", rack())], H)
    write("p_crate", (8, 6), [(k, crate(k)) for k in ("box", "up", "down", "ghost")], H)
    write("p_worker", (12, 16), [(f"{h}_{p}", worker(h, p)) for h in HATS for p in ("idle", "blink", "carry")], H)
    write("p_seated", (12, 11), [(k, seated(k)) for k in ("a", "b", "c", "boss")], H)
    write("p_desk", (36, 14), [("desk", desk())], H)
    write("p_monitor", (14, 11), [(k, monitor(k)) for k in ("up", "down", "flat", "off")], H)
    write("p_plant", (12, 16), [("pot", plant())], H)
    write("p_poster", (18, 22), [("chart", poster())], H)
    write("p_board", (84, 38), [("board", board())], H)
    write("p_case", (64, 56), [(k, case(k)) for k in ("gold", "cash")], H)
    write("p_cash", (8, 5), [("stack", cash())], H)
    write("p_gold", (8, 5), [("bar", gold())], H)
    write("p_coin", (6, 5), [("coin", coin())], H)
    write("p_boxes", (26, 22), [("pile", boxes())], H)
    write("p_cart", (18, 14), [("cart", cart())], H)
    write("p_bin", (9, 11), [("bin", bin_())], H)
    write("p_window", (32, 22), [(k, window(k)) for k in ("frame", "glass")], H)
    write("p_clock", (24, 24), [("face", clock())], H)
    write("p_banner", (120, 36), [("sign", banner())], H)
    write("p_cabinet", (14, 22), [("cab", cabinet())], H)
    write("p_cooler", (12, 24), [("cool", cooler())], H)
    write("p_phone", (10, 7), [("phone", phone())], H)
    print("ok")
