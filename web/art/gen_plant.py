"""내 주식 공장(21단계) 그림 — 사용자가 처음 보여 준 참고 그림의 **기법**(짙은 1px 외곽선·바닥 그림자·두 톤 타일·작은 기계와 얇은 벨트·
머리 큰 사람·크림 벽·나무 틀·유리 진열장)으로 우리 그림을 새로 그린다. 그 그림의 얼굴·글자·배치를 베끼지 않는다.

사람·소품은 손으로 찍은 글자 격자(`art`)로, 반복 무늬는 `Grid` 로. 팔레트는 `palette.txt` 만 쓴다. 빛은 왼쪽 위.

    python web/art/gen_plant.py
"""
from pixgrid import Grid, write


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


def beacon(frame):
    """경광등 8×8, 4프레임 — 빛이 한 바퀴 돈다(VI). 옛 gen_building.py 에서 옮김."""
    g = Grid(8, 8)
    g.box(1, 2, 6, 5, "r", "k"); g.rect(0, 7, 8, 1, "d")
    lit = [(2, 3), (4, 3), (5, 4), (3, 5)][frame]
    g.rect(lit[0], lit[1], 2, 2, "R"); g.dot(lit[0], lit[1], "Y")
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

def carpet(kind):
    """사무실 카펫 타일 16×16(32단계) — 생산동 주황 타일과 갈리게 차분한 청회색. 진짜 사무실 카펫처럼 칸마다 결이 엇갈린다
    (h = 가로 결, v = 세로 결). 결은 세 줄만, 길이를 고르지 않게(AI 티 금지). 결 끝에 짙은 점을 찍으면 회로 기판처럼 읽혀 뺐다.
    위·왼쪽은 밝은 테 없이, 오른쪽·아래만 짙은 줄눈 한 줄 — 타일 경계는 은은하게."""
    g = Grid(16, 16)
    g.rect(0, 0, 16, 16, "=")
    for r, a, b in ((3, 2, 10), (7, 6, 14), (11, 1, 7)):
        for t in range(a, b):
            g.dot(t, r, ":") if kind == "h" else g.dot(r, t, ":")
    g.rect(15, 0, 1, 16, ";"); g.rect(0, 15, 16, 1, ";")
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

def mine(kind):
    """내 체결 상자 8×8(26단계 8차, 사용자: "빨간 상자는 왜 하역장을 안 내려와?") — 시장 체결(gift)과 갈라 보이게 **금 테**.
    mbuy = 내 매수 체결(빨강, 더미로 들어간다) · msell = 내 매도 체결(파랑, 더미에서 하역장으로 나간다). 크기는 하나(체결 건)."""
    body, top = {"mbuy": ("r", "R"), "msell": ("u", "U")}[kind]
    g = Grid(8, 8)
    g.box(0, 0, 8, 8, body, "y")
    g.rect(1, 1, 6, 3, top)
    g.rect(3, 1, 2, 6, "Q")
    g.dot(1, 1, "Y")
    return g


def carton(kind):
    """하역장 포장 상자 6×6(26단계 5차, 사용자: "상자 놓는거 제대로 놔") — 벨트 끝에서 내린 체결 상자를 같은 크기로 싼 것. 색(빨강·파랑·골판지)은
    벨트 위 그대로라 뜻이 안 바뀐다. 테 1칸을 이웃과 겹쳐(5칸 간격) 쌓으면 팔레트 위에서 틈 없이 맞물린다."""
    body, top, tape = {"up": ("r", "R", "Y"), "down": ("u", "U", "2"), "flat": ("T", "V", "Z"), "msell": ("u", "U", "Q")}[kind]
    g = Grid(6, 6)
    g.box(0, 0, 6, 6, body, "y" if kind == "msell" else "A")   # 내 매도 체결은 하역장에서도 금 테
    g.rect(1, 1, 4, 1, top)
    g.rect(3, 1, 1, 4, tape)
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


def thin(g, ink="A"):
    """사람 외곽선을 1칸으로(26단계 5차, 사용자: "픽셀 주변 테두리 꼭 저렇게 있어야 해?") — Kenney 사람은 자두 먹 테가 2칸이라 작은 그림에서
    몸보다 테가 먼저 보였다. 바깥 테 줄을 걷어 내고, 걷은 자리 바로 안이 테가 아니면(원래 1칸이던 곳) 그 칸만 되살린다."""
    H, W = g.h, g.w
    empty = lambda x, y: not (0 <= x < W and 0 <= y < H) or g.px[y][x] in (".", None)
    outer = [(x, y) for y in range(H) for x in range(W) if g.px[y][x] == ink and any(empty(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))]
    for x, y in outer:
        g.px[y][x] = "."
    for x, y in outer:
        if any(0 <= x + dx < W and 0 <= y + dy < H and g.px[y + dy][x + dx] not in (".", ink) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
            g.px[y][x] = ink
    return g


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
    if pose.startswith("carry") or pose.startswith("cwalk"):
        g.box(4, 10, 8, 5, "T", "A"); g.rect(5, 11, 6, 1, "V"); g.rect(7, 11, 2, 3, "Z")
        g.dot(3, 12, "i"); g.dot(12, 12, "i")
    if pose.startswith("beam") or pose.startswith("bwalk"):
        # 30단계 공사 — 철골 하나를 가슴 앞에 가로로 든다(몸보다 넓다)
        g.rect(0, 10, 16, 3, "A"); g.rect(1, 11, 14, 1, "L"); g.dot(1, 11, "z"); g.dot(14, 11, "z")
        g.dot(4, 12, "i"); g.dot(11, 12, "i")
    if pose == "hup":
        # 30단계 공사 — 오른팔을 들어 망치를 머리 옆으로 올린다(옆 손을 지우고 팔·손·자루·머리를 새로)
        for y in range(11, 15):
            for x in range(12, 16):
                if g.px[y][x] in ("i", "A"):
                    g.px[y][x] = "."
        g.rect(11, 11, 1, 3, "A")
        g.rect(12, 5, 3, 7, "A"); g.rect(13, 6, 1, 5, "B")
        g.rect(13, 4, 2, 2, "i"); g.rect(12, 3, 4, 1, "A")
        g.rect(13, 0, 1, 4, "b")
        # 망치 머리 7×4 — 6×3·밝은 줄 1칸이던 때는 화면에서 막대로만 읽혔다(30단계 마무리)
        g.rect(9, 0, 7, 4, "A"); g.rect(10, 1, 5, 2, "L"); g.rect(10, 1, 5, 1, "2"); g.dot(14, 2, "z")
    if pose == "visor":
        # 30단계 공사 — 용접 가면(눈 줄을 짙은 유리로 덮는다)
        for x in range(3, 13):
            for y in (7, 8):
                if g.px[y][x] not in (".", None, "A"):
                    g.px[y][x] = "J"
        g.rect(4, 7, 2, 1, "z")
    if pose[-1] in "01" and ("walk" in pose):
        # 걷기 두 박자(26단계 5차) — 한 발을 들어 정강이 자리에 신발(T), 디딘 발은 그대로. 박자마다 반대 발.
        fx = (5, 6) if pose[-1] == "0" else (9, 10)
        for x in fx:
            g.px[15][x] = "A"
            g.px[14][x] = "T"
    return thin(g)


def boss(pose):
    """사장 = 플레이어(26단계 5차, 사용자: "사장실이라고 하고 플레이어 캐릭터 하나") — 작업자와 같은 Kenney 몸이지만
    안전모 대신 짙은 갈색 머리(가르마), 작업복 대신 남색 양복 + 흰 셔츠 깃 + 빨간 넥타이. 걷기는 작업자와 같은 규칙(한 발 들기)."""
    g = worker("orange", "walk" + pose[-1] if pose.startswith("walk") else "idle")
    hair = {"P": "b", "Q": "b"}
    for y in range(2, 5):
        for x in range(16):
            ch = g.px[y][x]
            if ch in hair:
                g.px[y][x] = hair[ch]
            elif ch == "T":
                g.px[y][x] = "b"
    g.rect(5, 2, 2, 1, "t"); g.dot(8, 3, "t")                    # 머리 빛(왼쪽 위)
    g.dot(9, 2, "A")                                              # 가르마
    for x in range(16):                                           # 모자 챙 → 이마(피부)와 앞머리
        if g.px[5][x] in ("Q", "T"):
            g.px[5][x] = "b"
        if g.px[6][x] == "Q":
            g.px[6][x] = "T"
    g.dot(4, 6, "b"); g.dot(4, 7, "b"); g.dot(11, 6, "b")        # 옆머리
    for y in range(10, 14):                                       # 양복
        for x in range(16):
            if g.px[y][x] in ("L", "B", "N"):
                g.px[y][x] = "n"
    g.rect(6, 10, 4, 1, "W"); g.dot(7, 11, "R"); g.dot(8, 11, "R"); g.dot(7, 12, "r"); g.dot(8, 12, "r")
    g.dot(5, 11, "u"); g.dot(10, 11, "u")                         # 옷깃 빛
    for y in (13, 14):                                            # 바지
        for x in range(16):
            if g.px[y][x] == "B":
                g.px[y][x] = "n"
    for x in range(16):                                           # 구두(검정)
        if g.px[15][x] == "T":
            g.px[15][x] = "J"
        if g.px[14][x] == "T":
            g.px[14][x] = "J"
    if pose == "blink":
        for y in (7, 8):
            for x in range(16):
                if g.px[y][x] == "J":
                    g.px[y][x] = "I"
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
    사장은 걷는 사장 그림의 위 12줄(머리·양복·넥타이)."""
    if kind in ("boss", "boss_blink"):   # 사장실 책상의 사장 = 걷는 사장(플레이어)과 같은 사람의 머리·어깨(26단계 5차) — 앉았다 일어나도 같은 얼굴
        src, g = boss("blink" if kind == "boss_blink" else "idle"), Grid(16, 12)
        for y in range(12):
            for x in range(16):
                if src.px[y][x] not in (None, "."):
                    g.dot(x, y, src.px[y][x])
        return g
    hair, dark, shirt, shade = {"a": ("b", "1", "W", "2"), "b": ("A", "A", "U", "u"), "c": ("t", "b", "E", "e"),
                                "boss": ("W", "L", "N", "J")}[kind]
    k = thin(kenney(120, {"Q": hair, "P": dark, "L": shirt, "B": shade}))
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

def odesk():
    """사무실 데스크 46×14(26단계 5차, 사용자: "사무실 다시 배치·디자인 — 저기에 필요한 정보를") — 옛 책상(36)과 같은 나무·서랍 짜임을 넓혀
    큰 모니터와 사람이 함께 앉는다. 앞판 가운데 짙은 틈에 데스크 이름(DOM)이 붙는다."""
    g = Grid(46, 14)
    g.rect(2, 12, 43, 2, "q")
    g.rect(0, 0, 46, 4, "k")
    g.rect(1, 1, 44, 1, "C"); g.rect(1, 2, 44, 1, "t")
    g.rect(3, 1, 7, 1, "Z")
    g.rect(1, 3, 44, 9, "k")
    for x0 in (2, 33):
        g.rect(x0, 4, 11, 7, "c"); g.rect(x0, 4, 11, 1, "C"); g.rect(x0, 7, 11, 1, "k")
        g.rect(x0 + 4, 5, 3, 1, "b"); g.rect(x0 + 4, 9, 3, 1, "b")
    g.rect(14, 4, 18, 7, "b"); g.rect(14, 4, 18, 1, "t")
    return g


def bigmon(state):
    """데스크 큰 모니터 28×18 — 짙은 테 1칸, 화면 안쪽 x 2..25 · y 2..12(글은 DOM), 아래 전원 불(켜짐 초록), 받침대."""
    g = Grid(28, 18)
    g.rect(0, 0, 28, 15, "k")
    g.rect(1, 1, 26, 13, "K")
    g.rect(2, 2, 24, 11, "J" if state == "on" else "A")
    g.rect(2, 2, 24, 1, "N" if state == "on" else "A")
    g.dot(24, 13, "j" if state == "on" else "d")
    g.rect(12, 15, 4, 2, "K"); g.rect(9, 17, 10, 1, "k")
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


# ── 사장실(26단계 5차 다시, 사용자: "사장 그냥 책상 하나 만들고 거기 앉게 해 … 사장실 다시 만들고 배당·금고·현금 디자인 다시") ──
# 두꺼운 자두 테를 두르지 않는다 — 나무는 짙은 호두(+), 쇠는 짙은 철판(N) 1칸이 테다. 빛은 왼쪽 위(밝은 줄), 그늘은 오른쪽·아래.

def trophy():
    """배당 진열장 40×42 — 호두나무 장, 위 처마(밝은 윗줄), 유리 둘(왼쪽 ₩ · 오른쪽 $ — 통화를 더하지 않는다), 가운데 나무 칸막이,
    아래 받침 서랍 + 놋쇠 이름판. 유리 안 = 왼쪽 x 3..18 · 오른쪽 x 21..36, y 4..34(바닥 선반 35). 금괴는 장면이 쌓는다."""
    g = Grid(40, 42)
    g.rect(1, 0, 38, 4, "!"); g.rect(0, 1, 40, 2, "!")             # 처마(양옆 1칸 튀어나옴)
    g.rect(1, 0, 38, 1, "%"); g.rect(0, 3, 40, 1, "+")
    g.rect(1, 4, 38, 32, "!")                                      # 몸통
    g.rect(1, 4, 1, 32, "%"); g.rect(38, 4, 1, 32, "+")
    for x0 in (3, 21):                                             # 유리 둘 — 안쪽은 짙은 남색, 위 그늘 한 줄, 아래 선반
        g.rect(x0 - 1, 4, 18, 31, "+")
        g.rect(x0, 4, 16, 31, "J")
        g.rect(x0, 4, 16, 1, "N")
        g.rect(x0, 35, 16, 1, "%")
        for k in range(4):                                         # 유리 빛 — 길이 다른 두 줄(고르지 않게)
            g.dot(x0 + 2 + k, 10 - k, "D")
        g.dot(x0 + 3, 13, "D"); g.dot(x0 + 4, 12, "D")
    g.rect(19, 4, 2, 31, "!"); g.rect(19, 4, 1, 31, "%")           # 가운데 칸막이
    g.rect(1, 36, 38, 5, "!")                                      # 받침
    g.rect(1, 36, 38, 1, "+"); g.rect(2, 37, 36, 1, "%")
    g.rect(16, 38, 8, 2, "y"); g.dot(16, 38, "Y"); g.rect(17, 39, 7, 1, "o")   # 놋쇠 이름판
    g.dot(8, 38, "+"); g.dot(31, 38, "+")                          # 서랍 손잡이 홈
    g.rect(1, 40, 38, 1, "+")
    g.rect(2, 41, 3, 1, "+"); g.rect(35, 41, 3, 1, "+")            # 발
    return g


def vault():
    """내 금고 44×42 — 쇠 유리장(은행 보관함): 짙은 철판 1칸 테, 왼쪽 경첩 둘, 오른쪽 둥근 손잡이 바퀴, 아래 환기 홈.
    유리 안 = x 3..40, y 4..34(바닥 35) — 지폐 묶음 6열 × 8단, 산 값 선은 장면이 긋는다."""
    g = Grid(44, 42)
    g.rect(0, 0, 44, 41, "N")
    g.rect(1, 1, 42, 39, "B")
    g.rect(1, 1, 42, 1, "L"); g.rect(1, 1, 1, 39, "L")             # 빛 받는 위·왼쪽
    g.rect(42, 2, 1, 38, "D"); g.rect(2, 39, 41, 1, "D")
    g.rect(2, 3, 40, 33, "N")                                      # 유리 테
    g.rect(3, 4, 38, 31, "J")
    g.rect(3, 4, 38, 1, "N")
    g.rect(3, 35, 38, 1, "z")                                      # 바닥 턱
    for k in range(5):
        g.dot(6 + k, 12 - k, "D")
    g.dot(8, 14, "D"); g.dot(9, 13, "D")
    for y in (8, 27):                                              # 경첩
        g.rect(0, y, 2, 4, "N"); g.dot(1, y + 1, "L")
    _disc(g, 37, 38, 7, "N"); _disc(g, 37, 38, 5, "L")             # 손잡이 바퀴(받침 오른쪽)
    g.dot(37, 38, "N"); g.dot(35, 38, "D"); g.dot(39, 38, "D"); g.dot(37, 36, "D"); g.dot(37, 40, "D")
    for x in (4, 9, 15, 20, 26, 31, 37):                           # 유리 테 볼트 — 간격을 조금씩 다르게
        g.dot(x, 2, "D"); g.dot(x, 2 if x > 40 else 2, "D")
    for y in (7, 13, 20, 26, 32):
        g.dot(42 - 1, y, "D")
    g.rect(4, 37, 22, 1, "D"); g.rect(4, 37, 22, 1, "D"); g.dot(4, 37, "L")   # 받침 홈 한 줄
    g.rect(2, 41, 4, 1, "N"); g.rect(28, 41, 4, 1, "N")            # 발
    return g


def strongbox():
    """현금 금고 30×34 — 바닥에 놓는 작은 금고(주문 가능 현금). 쇠 몸통, 들어간 문, 위쪽 잔고 창(안쪽 x 6..23, y 5..14 — 글은 DOM),
    아래 다이얼과 손잡이, 짧은 발."""
    g = Grid(30, 34)
    g.rect(0, 0, 30, 32, "N")
    g.rect(1, 1, 28, 30, "B")
    g.rect(1, 1, 28, 1, "L"); g.rect(1, 1, 1, 30, "L")
    g.rect(28, 2, 1, 29, "D"); g.rect(2, 30, 27, 1, "D")
    g.rect(3, 3, 24, 26, "D")                                      # 문 홈
    g.rect(4, 4, 22, 24, "z"); g.rect(4, 4, 22, 1, "B"); g.rect(4, 4, 1, 24, "B")
    g.rect(5, 4, 20, 12, "N"); g.rect(6, 5, 18, 10, "J"); g.rect(6, 5, 18, 1, "N")   # 잔고 창
    g.dot(7, 7, "D"); g.dot(8, 6, "D")
    _disc(g, 10, 22, 7, "N"); _disc(g, 10, 22, 5, "B")              # 다이얼
    g.dot(9, 20, "L"); g.dot(10, 20, "L"); g.dot(10, 22, "N"); g.dot(10, 19, "Q")
    g.rect(16, 21, 7, 3, "N"); g.rect(17, 22, 5, 1, "L")            # 손잡이
    g.rect(2, 32, 4, 2, "N"); g.rect(24, 32, 4, 2, "N")             # 발
    return g


def bdesk():
    """사장 책상 44×24 — 왼쪽 놋쇠 스탠드(위 0..9), 호두나무 상판(10..12, 초록 가죽 상판 띠), 앞판 서랍장 둘 + 가운데 무릎 자리, 바닥 그늘.
    사장(앉은 그림)은 상판 뒤 x 16..31 에 선다(장면이 놓는다)."""
    g = Grid(44, 24)
    g.rect(2, 1, 8, 3, "e"); g.rect(3, 0, 6, 1, "e"); g.rect(3, 1, 5, 1, "j")   # 스탠드 갓(초록 은행원 등)
    g.rect(2, 4, 8, 1, "Y")                                        # 갓 아래 불빛
    g.rect(5, 5, 1, 4, "o"); g.rect(4, 9, 4, 1, "o"); g.dot(5, 5, "y")         # 기둥·받침
    g.rect(0, 10, 44, 3, "!")
    g.rect(0, 10, 44, 1, "%"); g.rect(3, 11, 38, 1, "&"); g.rect(3, 11, 12, 1, "$")   # 가죽 상판(왼쪽 빛)
    g.rect(0, 12, 44, 1, "+")
    g.rect(1, 13, 42, 9, "!")                                      # 앞판
    g.rect(1, 13, 1, 9, "%"); g.rect(42, 13, 1, 9, "+")
    g.rect(15, 13, 14, 9, "+"); g.rect(16, 13, 12, 1, "!")          # 무릎 자리(짙은 틈)
    for x0 in (3, 30):                                             # 서랍 둘씩
        g.rect(x0, 15, 11, 1, "+"); g.rect(x0, 18, 11, 1, "+")
        g.dot(x0 + 5, 14, "y"); g.dot(x0 + 5, 17, "y"); g.dot(x0 + 5, 20, "y")
    g.rect(1, 22, 42, 1, "+")
    g.rect(2, 23, 41, 1, "+")                                      # 바닥 그늘
    return g


def cash(kind="stack"):
    """지폐 묶음 6×3(26단계 5차 — 새 금고 칸에 맞춰 작게). 초록 묶음 + 가운데 띠. gain 산 값 위(번 몫, 빨간 띠), ghost 산 값까지 모자란 몫(파란 점선)."""
    if kind == "ghost":
        return art(["U.U.U.", "U....U", ".U.U.U"])
    band = ("R", "r") if kind == "gain" else ("Y", "y")
    return art(["jj" + band[0] * 2 + "jj", "EE" + band[0] * 2 + "EE", "ee" + band[1] * 2 + "ee"])


def gold():
    """금괴 7×3 — 윗면 밝게, 옆면, 아래 그늘."""
    return art([".YYYYY.", "yQQQQQo", "ooooooo"])


def coin():
    """동전 6×5."""
    return art([
        ".kkkk.",
        "kYYyyk",
        "kYyyok",
        "kyyook",
        ".kkkk.",
    ])


def box(g, x, y, w=14, h=14, label=None, cross=False, tape="Z"):
    """골판지 상자 3/4 — 윗면(V, 가운데 테이프 Z), 앞면(T, 테이프 이음 V), 아래 그늘(1), 자두 테 1칸."""
    top = 4
    g.rect(x + 1, y, w - 2, h, "A"); g.rect(x, y + 1, w, h - 2, "A")
    g.rect(x + 1, y + 1, w - 2, top, "V")
    g.rect(x + 1, y + 1 + top, w - 2, h - 3 - top, "T")
    g.rect(x + 1, y + h - 2, w - 2, 1, "1")
    m = x + w // 2 - 1
    g.rect(m, y + 1, 2, top, tape)                    # 윗면 테이프(색 = 오른·내린 대량 체결)
    g.rect(m, y + 1 + top, 2, 2, "V")                 # 앞 날개 이음 테이프
    g.dot(x + 1, y + 1, "T"); g.dot(x + w - 2, y + 1, "T")   # 윗면 모서리 그늘(Kenney 상자)
    g.rect(x + 1, y + 1 + top, w - 2, 1, "t")         # 윗면·앞면 꺾임
    g.rect(m, y + 1 + top, 2, 1, tape)
    if label:
        lx, ly = label
        g.rect(x + lx, y + ly, 4, 3, "2"); g.rect(x + lx + 1, y + ly + 1, 2, 1, "z")
    if cross:
        g.rect(x + 2, y + h - 5, w - 4, 1, "V")


def dock():
    """하역 문 26×26(오른쪽 벽 아래) — 자두 먹 문틀, 반쯤 올린 철 셔터(살 B/D, 아래 손잡이), 그 아래 어두운 입구, 노랑·먹 빗금 문턱.
    지게차가 여기서 드나든다(26단계 4차 — 예전엔 문 없이 휴지통 옆 빈 바닥에서 나타났다)."""
    g = Grid(26, 26)
    g.rect(0, 0, 26, 24, "A")
    g.rect(2, 2, 22, 22, "J")                                   # 입구 속
    g.rect(2, 2, 22, 12, "B")                                   # 셔터
    for y in range(3, 14, 2):
        g.rect(2, y, 22, 1, "D")
    g.rect(2, 2, 22, 1, "L")
    g.rect(2, 13, 22, 1, "A"); g.rect(11, 12, 4, 1, "N")         # 셔터 아래 끝 + 손잡이
    g.rect(2, 14, 22, 2, "N")                                   # 입구 속 그늘
    g.rect(1, 1, 1, 23, "z"); g.rect(24, 1, 1, 23, "z")          # 문틀 빛
    for x in range(0, 26):                                      # 문턱 빗금
        g.rect(x, 24, 1, 2, "Q" if (x // 3) % 2 == 0 else "A")
    return g


def bin_():
    """휴지통 11×15 — 위 테(밝은 L·그늘 z), 열린 입(J) 위로 구긴 종이 한 뭉치, 몸통 세로 골(B 사이 D), 왼쪽 빛·오른쪽 그늘, 아래 띠, 바닥 그림자."""
    g = Grid(11, 15)
    g.rect(1, 13, 10, 2, "q")
    g.rect(0, 2, 11, 3, "A"); g.rect(1, 3, 9, 1, "L"); g.rect(1, 4, 9, 1, "z")      # 테
    g.rect(2, 2, 7, 1, "J")                                                          # 입
    g.rect(4, 0, 3, 1, "A"); g.rect(3, 1, 5, 2, "A"); g.rect(4, 1, 3, 1, "2"); g.dot(6, 1, "w"); g.rect(4, 2, 2, 1, "w")   # 구긴 종이 뭉치
    g.rect(1, 5, 9, 8, "A")
    g.rect(2, 5, 7, 7, "B")
    for x in (4, 6):
        g.rect(x, 6, 1, 5, "D")
    g.rect(2, 5, 1, 7, "L"); g.rect(8, 5, 1, 7, "z")
    g.rect(2, 11, 7, 1, "D")
    return g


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


CLOCK = {"w": 28, "h": 32, "cx": 13, "cy": 17}


def _spans(d):
    """홀수 지름 d 원의 줄마다 반폭. 계단이 1·2칸씩 고르게 줄어드는 표 — hypot 문턱으로 칸마다 재면 계단이 울퉁불퉁해진다."""
    import math
    r = d / 2
    return [int(math.floor(math.sqrt(max(0, r * r - dy * dy)))) for dy in range(-(d // 2), d // 2 + 1)]


def _disc(g, cx, cy, d, ch):
    for i, h in enumerate(_spans(d)):
        g.rect(cx - h, cy - d // 2 + i, 2 * h + 1, 1, ch)


def clock():
    """사무실 벽시계 28×32(26단계 5차, 사용자: "사무실에 있는 느낌으로") — 자명종(종 둘)을 걷고 벽에 거는 둥근 시계로.
    검은 플라스틱 테 2칸(빛은 왼쪽 위 한 호만) + 흰 판 + 12 눈금(3·6·9·12 는 두 칸, 나머지 한 칸) + 못에 건 고리.
    원은 반폭 표(`_spans`), 지름 27(홀수)이라 가운데가 한 칸 (13, 17) 에 선다. 바늘·초침은 장면이 지금 시각으로 그린다."""
    import math
    W, H, cx, cy = CLOCK["w"], CLOCK["h"], CLOCK["cx"], CLOCK["cy"]
    g = Grid(W, H)
    g.dot(cx, 1, "g"); g.dot(cx, 2, "A"); g.dot(cx, 3, "A")     # 벽 못 + 고리
    _disc(g, cx + 1, cy + 1, 27, "M")                           # 벽 그림자(오른쪽 아래 한 칸)
    _disc(g, cx, cy, 27, "A")                                   # 외곽선
    s25 = _spans(25)
    for i, h in enumerate(s25):                                 # 테 — 짙은 회색, 왼쪽 위 호만 한 단계 밝게
        y = cy - 12 + i
        for x in range(cx - h, cx + h + 1):
            d = (x - cx) + (y - cy)
            g.dot(x, y, "g" if d < -12 else "d" if d < 10 else "K")
    _disc(g, cx, cy, 21, "A")                                   # 판 안쪽 턱
    _disc(g, cx, cy, 19, "W")                                   # 흰 판
    s19 = _spans(19)
    for i, h in enumerate(s19):                                 # 판 오른쪽 아래 가장자리 그늘 한 칸(유리 안 깊이)
        y = cy - 9 + i
        for x in (cx + h,):
            if y > cy - 3:
                g.dot(x, y, "w")
        if i == len(s19) - 1:
            g.rect(cx - h, y, 2 * h + 1, 1, "w")
    for k in range(12):                                         # 눈금 12 — 반지름 8, 넷은 안쪽으로 한 칸 더
        a = k / 12 * 2 * math.pi
        x, y = cx + round(math.sin(a) * 8), cy - round(math.cos(a) * 8)
        g.dot(x, y, "A" if k % 3 == 0 else "g")
        if k % 3 == 0:
            g.dot(cx + round(math.sin(a) * 7), cy - round(math.cos(a) * 7), "A")
    g.dot(cx - 5, cy - 6, "w"); g.dot(cx - 6, cy - 5, "w")      # 유리 빛 — 왼쪽 위 두 점(눈금과 안 닿게)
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
    """정수기 12×24 — 물통(둥근 어깨·빛 한 줄·물 높이 줄), 목, 흰 몸통(오른쪽 그늘 w), 꼭지 홈(짙음) 안 꼭지 하나 + 물받이 살, 발판."""
    g = Grid(12, 24)
    g.rect(1, 22, 10, 2, "q")
    # 물통
    g.rect(3, 0, 6, 1, "A"); g.rect(2, 1, 8, 6, "A")
    g.rect(3, 1, 6, 5, "S"); g.rect(3, 1, 6, 1, "2"); g.rect(3, 4, 6, 2, "s"); g.rect(4, 2, 1, 2, "2")
    g.rect(4, 6, 4, 2, "A"); g.rect(5, 6, 2, 1, "s")             # 목
    # 몸통
    g.rect(1, 8, 10, 14, "A")
    g.rect(2, 9, 8, 12, "2"); g.rect(9, 9, 1, 12, "w"); g.rect(2, 9, 7, 1, "W")
    g.rect(3, 11, 6, 6, "A"); g.rect(4, 12, 4, 4, "J")            # 꼭지 홈
    g.rect(5, 12, 2, 2, "B"); g.dot(5, 12, "L"); g.dot(6, 14, "s")   # 꼭지 + 물방울
    g.rect(4, 15, 4, 1, "D")                                      # 물받이 살
    g.rect(2, 19, 8, 1, "w"); g.rect(2, 20, 8, 1, "z")
    return g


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


# ── 30단계 라인 공사 현장(사용자: "매수 되기 전까지 … 바쁘게 공장 라인 만드는 것 같은 모션으로, 공사중인 것처럼") ──
# 안 가진 종목에 건 매수 주문 = 그 라인이 들어설 빈 자리에서 공사 중. 기계 자리에 철골 뼈대, 벨트 자리에 깔다 만 레일, 오른쪽에 철골 더미,
# 앞에 주황·흰 바리케이드(노랑·검정 줄무늬는 '유의' 테이프 뜻이라 안 쓴다). 크기·자리는 실제 라인(기계 28×18·벨트 44×9)과 같다 — 체결되면 그 자리에 그대로 선다.
def site_frame():
    """기계 뼈대 28×18 — 기계와 같은 발자국. 기둥 둘(Kenney 철골 기둥 116 을 4px 로) + 위·가운데 보 + 가새 + 아래쪽에 붙이다 만 판."""
    g = Grid(28, 18)
    g.rect(0, 16, 28, 2, "A"); g.rect(1, 16, 26, 1, "D")                       # 기초판
    for x0 in (0, 24):                                                         # 기둥(구멍 뚫린 철골)
        g.rect(x0, 0, 4, 16, "A"); g.rect(x0 + 1, 1, 1, 15, "L"); g.rect(x0 + 2, 1, 1, 15, "B")
        for y in range(3, 15, 4):
            g.dot(x0 + 2, y, "N")
    g.rect(0, 0, 28, 4, "A"); g.rect(1, 1, 26, 1, "L"); g.rect(1, 2, 26, 1, "B")   # 위 보
    for x in range(4, 24, 5):
        g.dot(x + 2, 2, "N")
    g.rect(4, 8, 20, 3, "A"); g.rect(4, 9, 20, 1, "z")                        # 가운데 보
    for k in range(5):                                                         # 가새(아래 오른쪽 칸, 왼쪽 아래 → 오른쪽 위)
        g.rect(14 + 2 * k, 15 - k, 2, 1, "z"); g.rect(14 + 2 * k, 16 - k, 2, 1, "A")
    g.rect(4, 11, 10, 5, "B"); g.rect(4, 11, 10, 1, "L"); g.rect(4, 11, 1, 5, "L")  # 붙인 판(기계 몸 왼쪽 아래)
    g.rect(13, 11, 1, 5, "D")
    for (x, y) in ((6, 13), (11, 13)):
        g.dot(x, y, "N")                                                       # 판 볼트
    return g


def site_rail():
    """깔다 만 벨트 레일 44×9 — 앞 16px 은 철판을 깔았고(갈매기 없음 = 아직 안 돈다), 그 뒤는 옆 레일과 받침대만, 끝 10px 은 아직 비었다."""
    g = Grid(44, 9)
    g.rect(0, 0, 34, 2, "A"); g.rect(0, 2, 34, 1, "L")
    g.rect(0, 7, 34, 2, "A"); g.rect(0, 7, 34, 1, "D")
    g.rect(0, 3, 16, 4, "B"); g.rect(0, 3, 16, 1, "L")                         # 깐 철판
    for x in range(20, 34, 6):                                                 # 받침대(가로대)
        g.rect(x, 3, 2, 4, "A"); g.dot(x, 3, "z")
    g.rect(33, 0, 1, 9, "A")
    return g


def site_bits(kind):
    """공사 소품 16×10 — pile(철골 더미) · barrier(주황·흰 바리케이드) · cone(고깔 둘)."""
    g = Grid(16, 10)
    if kind == "pile":
        for k, (x, y) in enumerate(((0, 6), (1, 3), (2, 0))):
            g.rect(x, y, 14, 3, "A"); g.rect(x + 1, y + 1, 12, 1, "L" if k == 2 else "B")
            g.dot(x + 1, y + 1, "z"); g.dot(x + 12, y + 1, "z")
        g.rect(1, 9, 3, 1, "t"); g.rect(10, 9, 3, 1, "t")                      # 받침목
    elif kind == "barrier":
        g.rect(0, 1, 16, 5, "A")
        for x in range(1, 15):
            for y in range(2, 5):
                g.dot(x, y, "P" if ((x + y) // 3) % 2 == 0 else "2")
        for x in (2, 12):
            g.rect(x, 6, 2, 3, "A"); g.dot(x + 1, 6, "D")
            g.rect(x - 1, 9, 4, 1, "A")
    elif kind == "cone":
        for x0 in (0, 9):
            g.rect(x0 + 2, 1, 3, 2, "A"); g.dot(x0 + 3, 2, "P")
            g.rect(x0 + 1, 3, 5, 3, "A"); g.rect(x0 + 2, 3, 3, 1, "2"); g.rect(x0 + 2, 4, 3, 2, "P"); g.dot(x0 + 2, 4, "Q")
            g.rect(x0, 6, 7, 3, "A"); g.rect(x0 + 1, 6, 5, 1, "2"); g.rect(x0 + 1, 7, 5, 1, "P")
    return g


def site_tool(kind):
    """작업자 손에 쥐는 것 8×8 — hdown(내려친 망치) · torch(용접봉) · hit(망치 불꽃) · spark0..2(용접 불꽃)."""
    rows = {
        "hdown": ["........", "........", ".....AAA", "AAAAAALA", "bbbbbALA", "AAAAAAzA", ".....AAA", "........"],
        "torch": ["........", "........", "........", "....A...", "...AzA..", "..ANA...", ".ANA....", "..A....."],
        "hit": ["........", "...Y....", ".Q...Q..", "...Y....", ".Y.2.Y..", "...Y....", "..Q.Q...", "........"],
        "spark0": ["........", "........", "...2....", "..2Y2...", "...2.Y..", ".Y......", "........", "........"],
        "spark1": ["........", ".....Y..", "..Y.....", "...22...", "...22.S.", "........", "..Y.....", "........"],
        "spark2": ["........", "........", ".S......", "...2Y...", "..Y2....", "....Y...", "........", "........"],
    }[kind]
    return art(rows)


# 우리 그림(사무실·창고 소품)을 생산동(Kenney) 그림체 색으로 — 외곽선 먹 → 자두 먹, 중성 회색 → 푸른 철판.
KCOL = {"k": "A", "K": "N", "d": "D", "g": "z", "G": "B", "l": "L", "w": "2"}


def kc(g):
    for row in g.px:
        for x, ch in enumerate(row):
            row[x] = KCOL.get(ch, ch)
    return g


# ── 종목 로고 — 회사 대표 색 판 + 무늬를 둥근 13×13 도트 판에 한 칸씩 손으로 찍는다 ──
# 바탕 글자 '.' 는 판 색(bg), 판 밖은 둥글게 깎고 1px 자두 외곽선(A). 무늬는 11×11 안에. 그림을 받아 줄이지 않는다(2026-12-16 —
# 토스 앱 그림을 받던 자동 로고를 걷음). 8배 확대 시안을 여럿 찍어 보고 고른 꼴이다: 글자 로고(삼성·코카콜라)는 11칸에 안 남아 상징 모양으로.
# 손그림은 널리 알려진 대형 종목만(공개 저장소 — 주인 보유가 드러나지 않게). 나머지는 서버가 코드로 찍는 모노그램(`server/marketlens/factory/logos.py`).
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
    # 나스닥100(QQQ·QQQM) — 토스도 글자 판이라 "100". 1·0·0 = 1+3+3칸, 사이 한 칸 = 9칸 → 양옆 한 칸씩 남아 가운데(26단계 4차 —
    # 예전 판은 1에 깃을 달아 10칸이 되면서 오른쪽 0 이 테에 붙었다)
    "QQQ": ("7", [
        "...........",
        "...........",
        "...........",
        ".W.WWW.WWW.",
        ".W.W.W.W.W.",
        ".W.W.W.W.W.",
        ".W.W.W.W.W.",
        ".W.WWW.WWW.",
        "...........",
        "...........",
        "...........",
    ]),
    # 마이크로소프트 — 네 칸 창(빨강·연두·하늘·노랑), 원 안에 4×4 넷
    "MSFT": ("W", [
        "...........",
        ".RRRR.pppp.",
        ".RRRR.pppp.",
        ".RRRR.pppp.",
        ".RRRR.pppp.",
        "...........",
        ".9999.QQQQ.",
        ".9999.QQQQ.",
        ".9999.QQQQ.",
        ".9999.QQQQ.",
        "...........",
    ]),
    # 엔비디아 — 짙은 판에 연두 눈 소용돌이, 오른쪽은 꽉 찬 덩어리
    "NVDA": ("J", [
        "...........",
        "...........",
        "....ppppppp",
        "..pp....ppp",
        ".p..ppp..pp",
        "p..p..pp.pp",
        ".p..p..p.pp",
        "..p..ppp.pp",
        "...pp...ppp",
        ".....pppppp",
        "...........",
    ]),
    # 팔란티어 — 고리 하나 + 아래 얕은 그릇
    "PLTR": ("J", [
        "...........",
        "....WWW....",
        "...W...W...",
        "..W.....W..",
        "..W.....W..",
        "...W...W...",
        "....WWW....",
        "...........",
        ".WW.....WW.",
        "...WWWWW...",
        "...........",
    ]),
    # 코카콜라 — 빨간 판에 흰 리본 물결 하나(글자 로고는 11칸에 안 남는다)
    "KO": ("4", [
        "...........",
        "...........",
        "...........",
        "...........",
        "WW.........",
        "WWWWW......",
        "..WWWWWW...",
        ".....WWWWWW",
        "........WWW",
        "...........",
        "...........",
    ]),
    # 알파벳(구글) — 네 색 G: 위 빨강·왼쪽 노랑·아래 연두·오른쪽과 가로대 하늘
    "GOOGL": ("W", [
        "...........",
        "...RRRRR...",
        "..RR...RR..",
        ".QR........",
        ".QQ........",
        ".QQ..99999.",
        ".QQ....999.",
        "..pp...99..",
        "...ppppp...",
        "...........",
        "...........",
    ]),
    # 아마존 — 짙은 판에 주황 웃음 화살
    "AMZN": ("J", [
        "...........",
        "...........",
        "...........",
        "...........",
        "8........8.",
        "88......888",
        ".888888888.",
        "..888888.8.",
        "...........",
        "...........",
        "...........",
    ]),
    # 메타 — 흰 판에 파란 무한 고리
    "META": ("W", [
        "...........",
        "...........",
        "...........",
        "..uu...uu..",
        ".u..u.u..u.",
        ".u...u...u.",
        ".u..u.u..u.",
        "..uu...uu..",
        "...........",
        "...........",
        "...........",
    ]),
    # 넷플릭스 — 검은 판에 빨간 N, 세로 기둥은 짙은 빨강(접힌 띠)
    "NFLX": ("J", [
        "...........",
        "...........",
        "..44...rr..",
        "..444..rr..",
        "..rr44.rr..",
        "..rr.44rr..",
        "..rr..444..",
        "..rr...44..",
        "...........",
        "...........",
        "...........",
    ]),
    # 삼성전자 — 흰 판에 기운 파란 타원 + 가운데 흰 줄(글자 자리). 글자는 11칸에 안 남는다
    "005930": ("W", [
        "...........",
        "...........",
        "......7777.",
        "...7777777.",
        ".777777777.",
        ".77WWWWW77.",
        ".777777777.",
        ".7777777...",
        ".7777......",
        "...........",
        "...........",
    ]),
    # SK — 흰 판에 행복날개: 위 주황 큰 날개, 아래 빨간 작은 날개
    "000660": ("W", [
        "...........",
        "........88.",
        "......8888.",
        "....888888.",
        "...888888..",
        "..88888....",
        "..4.88.....",
        ".444.......",
        ".4444......",
        "..4444.....",
        "...........",
    ]),
    # 현대차 — 남색 판에 기운 흰 H
    "005380": ("3", [
        "...........",
        "...........",
        "...........",
        "...WW...WW.",
        "..WW...WW..",
        "..WWWWWWW..",
        ".WW...WW...",
        ".WW...WW...",
        "...........",
        "...........",
        "...........",
    ]),
    # LG — 빨간 판에 흰 얼굴(동그라미·눈·L·G 가로대)
    "373220": ("4", [
        "...........",
        "...WWWWW...",
        "..W.....W..",
        ".W.W.W...W.",
        ".W...W...W.",
        ".W...W.WWW.",
        ".W...WWW.W.",
        "..W.....W..",
        "...WWWWW...",
        "...........",
        "...........",
    ]),
    # 네이버 — 초록 판에 굵은 흰 N
    "035420": ("x", [
        "...........",
        "...........",
        "..WW...WW..",
        "..WWW..WW..",
        "..WWWW.WW..",
        "..WW.WWWW..",
        "..WW..WWW..",
        "..WW...WW..",
        "...........",
        "...........",
        "...........",
    ]),
    # 카카오 — 노란 판에 갈색 말풍선(테와 같은 먹색이면 구멍으로 읽혀 호두색)
    "035720": ("X", [
        "...........",
        "...........",
        "..!!!!!!!..",
        ".!!!!!!!!!.",
        ".!!!!!!!!!.",
        ".!!!!!!!!!.",
        "..!!!!!!!..",
        "...!!......",
        "...!.......",
        "...........",
        "...........",
    ]),
}
LOGOS["QQQM"] = LOGOS["QQQ"]
LOGOS["GOOG"] = LOGOS["GOOGL"]
LOGOS["005935"] = LOGOS["005930"]          # 삼성전자우
LOGOS["017670"] = LOGOS["000660"]          # SK텔레콤 — 같은 SK 날개
LOGOS["034730"] = LOGOS["000660"]          # SK
LOGOS["051910"] = LOGOS["373220"]          # LG화학
LOGOS["066570"] = LOGOS["373220"]          # LG전자
LOGOS["003550"] = LOGOS["373220"]          # LG
# 35단계 — 유명 종목 넓게(`brand_logos.py`). 손그림이 이미 있는 종목은 손그림이 먼저.
from brand_logos import BRAND, GROUP
for _k, _v in BRAND.items():
    LOGOS.setdefault(_k, _v)
for _src, _alias in GROUP.items():
    for _k in _alias:
        LOGOS.setdefault(_k, LOGOS[_src])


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


def forklift(k=0):
    """지게차 30×20(오른쪽을 본다) — 안전 지붕·기둥 둘, 안전모 운전자, Kenney 노랑 몸통(위 빛·아래 주황 띠), 뒤 평형추, 앞 마스트(레일 둘), 포크, 바퀴 둘(뒤 작음·앞 큼).
    짐(8×8)은 장면이 포크 위 x 22, y 9 에 얹는다."""
    g = Grid(30, 20)
    # 그림자는 장면이 따로 그린다(26단계 5차) — 바닥이 타일·콘크리트로 바뀌어 한 색으로 구우면 콘크리트 위에서 주황 띠가 됐다.
    # 안전 지붕
    g.rect(4, 0, 14, 2, "A"); g.rect(5, 0, 12, 1, "B")
    g.rect(5, 1, 1, 8, "A"); g.rect(15, 1, 2, 8, "A"); g.rect(16, 2, 1, 6, "D")
    # 운전자 — 안전모(Q 위·P 챙, 빛 한 점), 얼굴(i, 눈 한 점, 그늘 I), 작업복(u)
    g.rect(8, 1, 5, 1, "A")
    g.rect(7, 2, 7, 1, "A"); g.rect(8, 2, 5, 1, "Q"); g.dot(9, 2, "Y")
    g.rect(7, 3, 8, 1, "A"); g.rect(8, 3, 6, 1, "P")
    g.rect(8, 4, 5, 3, "A"); g.rect(9, 4, 3, 2, "i"); g.dot(11, 4, "A"); g.dot(9, 5, "I")
    g.rect(7, 7, 7, 2, "A"); g.rect(8, 7, 5, 2, "u"); g.dot(8, 7, "U")
    # 몸통 + 평형추
    g.rect(0, 9, 19, 7, "A")
    g.rect(1, 10, 17, 1, "Y"); g.rect(1, 11, 17, 2, "Q"); g.rect(1, 13, 17, 2, "P")
    g.rect(0, 8, 6, 8, "A"); g.rect(1, 9, 4, 6, "z"); g.rect(1, 9, 4, 1, "L"); g.rect(1, 14, 4, 1, "N")
    g.rect(13, 11, 3, 1, "A")                                   # 계기판 홈
    # 마스트(레일 둘) + 포크
    g.rect(19, 0, 4, 18, "A"); g.rect(20, 1, 1, 16, "B"); g.rect(21, 1, 1, 16, "D")
    g.rect(20, 6, 2, 1, "A")
    g.rect(22, 16, 8, 2, "A"); g.rect(23, 16, 6, 1, "G")
    # 바퀴 — 뒤(지름 5) 앞(지름 7). 프레임 k(0..3)마다 바퀴살 점이 시계 방향으로 한 칸(위→오른쪽→아래→왼쪽) —
    # 장면이 간 거리(2칸에 한 프레임)로 고르므로 미끄러지지 않고 굴러간다.
    rim = [(0, -1), (1, 0), (0, 1), (-1, 0)][k % 4]
    _disc(g, 4, 16, 5, "A"); _disc(g, 4, 16, 3, "N"); g.dot(4, 16, "D"); g.dot(4 + rim[0], 16 + rim[1], "L")
    _disc(g, 14, 15, 7, "A"); _disc(g, 14, 15, 5, "N"); g.dot(14, 15, "D")
    g.dot(14 + 2 * rim[0], 15 + 2 * rim[1], "L"); g.dot(14 - 2 * rim[0], 15 - 2 * rim[1], "z")
    return g


if __name__ == "__main__":
    H = "# gen_plant.py 가 만든다 — 손으로 고치지 말 것."
    write("p_tile", (16, 16), [(k, tile(k)) for k in ("a", "b")], H)
    write("p_carpet", (16, 16), [(k, carpet(k)) for k in ("h", "v")], H)
    write("p_machine", (28, 18), [(k, machine(k)) for k in ("on", "up", "down", "off", "alarm")], H)
    write("p_belt", (16, 9), [(f"b{k}", belt(k)) for k in range(4)], H)
    write("p_trunk", (10, 16), [(f"t{k}", trunk(k)) for k in range(4)], H)
    write("p_gift", (8, 8), [(f"{k}_{s}", gift(k, s)) for k in ("up", "down", "flat") for s in ("s", "m", "l")]
          + [(f"{k}_l", mine(k)) for k in ("mbuy", "msell")], H)
    write("p_rack", (28, 28), [("rack", rack())], H)
    write("p_crate", (8, 6), [(k, crate(k)) for k in ("box", "up", "down", "ghost")], H)
    write("p_boss", (16, 16), [(p, boss(p)) for p in ("idle", "blink")], H)
    write("p_worker", (16, 16), [(f"{h}_{p}", worker(h, p)) for h in KHATS for p in ("idle", "blink", "carry", "walk0", "walk1", "cwalk0", "cwalk1")]
          + [(f"orange_{p}", worker("orange", p)) for p in ("beam", "bwalk0", "bwalk1", "visor", "hup")], H)
    write("p_seated", (16, 12), [(k, seated(k)) for k in ("a", "b", "c", "boss", "boss_blink")], H)
    write("p_odesk", (46, 14), [("desk", kc(odesk()))], H)
    write("p_bigmon", (28, 18), [(k, kc(bigmon(k))) for k in ("on", "off")], H)
    write("p_plant", (12, 16), [("pot", kc(plant()))], H)
    write("p_board", (84, 38), [("board", kc(board()))], H)
    write("p_cash", (6, 3), [(k, cash(k)) for k in ("stack", "gain", "ghost")], H)
    write("p_gold", (7, 3), [("bar", gold())], H)
    write("p_carton", (6, 6), [(k, carton(k)) for k in ("up", "down", "flat", "msell")], H)
    write("p_trophy", (40, 42), [("case", trophy())], H)
    write("p_vault", (44, 42), [("case", vault())], H)
    write("p_strongbox", (30, 34), [("box", strongbox())], H)
    write("p_bdesk", (44, 24), [("desk", bdesk())], H)
    write("p_coin", (6, 5), [("coin", kc(coin()))], H)
    write("p_dock", (26, 26), [("door", dock())], H)
    write("p_bin", (11, 15), [("bin", kc(bin_()))], H)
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
    write("p_site", (28, 18), [("frame", site_frame())], H)
    write("p_rail", (44, 9), [("rail", site_rail())], H)
    write("p_sitebits", (16, 10), [(k, site_bits(k)) for k in ("pile", "barrier", "cone")], H)
    write("p_tool", (8, 8), [(k, site_tool(k)) for k in ("hdown", "torch", "hit", "spark0", "spark1", "spark2")], H)
    write("p_lift", (30, 20), [(f"w{k}", forklift(k)) for k in range(4)], H)
    write("beacon", (8, 8), [(f"b{k}", beacon(k)) for k in range(4)], H)
    write("p_logo", (13, 13), [(k, logo(k)) for k in LOGOS], H)
    print("ok")
