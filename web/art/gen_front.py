"""단면 공장(앞에서 본 모습) 격자 만들기 — 21단계(docs/FACTORY.md). 사용자가 처음 보여 준 '주식 공장' 그림의 구도를
우리 그림으로 새로 그린다: 주황 벽돌 안벽, 바깥 벽의 창·시계·간판, 모니터 달린 기계, 옆에서 본 벨트, 세로 벨트, 칠판, 금고.

빛은 왼쪽 위. 외곽선은 검정이 아니라 그 색의 짙은 쪽(`docs/WORLD.md`). 글자는 그리지 않는다(DOM 이 얹는다).

    python web/art/gen_front.py
"""
from gen_vehicles import Grid, write


def brick(kind):
    """안벽 벽돌 16×16 — 벽돌 8×4, 한 줄씩 반 장 어긋나게. 줄눈은 밝은 모래색, 벽돌 아래쪽에 그늘 한 줄."""
    g = Grid(16, 16)
    g.rect(0, 0, 16, 16, "c")
    for row in range(4):
        y = row * 4
        off = 0 if row % 2 == 0 else 4
        for x0 in range(-8 + off, 16, 8):
            x1, x2 = max(0, x0), min(16, x0 + 7)
            if x2 <= x1:
                continue
            g.rect(x1, y, x2 - x1, 3, "O")
            g.rect(x1, y + 2, x2 - x1, 1, "o")
    if kind == "b":                                   # 몇 장만 살짝 어둡게 — 같은 무늬가 줄지어 보이지 않게
        g.rect(1, 4, 6, 2, "o"); g.rect(9, 12, 6, 2, "o")
    return g


def outer(kind):
    """바깥 벽(맨 위 띠) 16×16 — 밝은 벽돌. 안벽보다 연해서 '바깥' 으로 읽힌다."""
    g = Grid(16, 16)
    g.rect(0, 0, 16, 16, "C")
    for row in range(4):
        y = row * 4
        off = 0 if row % 2 == 0 else 4
        for x0 in range(-8 + off, 16, 8):
            x1, x2 = max(0, x0), min(16, x0 + 7)
            if x2 > x1:
                g.rect(x1, y + 3, x2 - x1, 1, "c")
        g.rect(0, y + 3, 16, 1, "c")
    if kind == "b":
        g.rect(2, 1, 5, 2, "W")
    return g


def window():
    """창 32×22 — 흰 틀, 유리는 비워 둔다(장면이 그 뒤에 날씨 하늘을 칠한다). 창턱 그늘."""
    g = Grid(32, 22)
    g.box(0, 0, 32, 20, ".", "w")
    g.rect(1, 1, 30, 1, "W")
    g.rect(15, 1, 2, 18, "w"); g.rect(1, 9, 30, 2, "w")
    g.rect(15, 1, 1, 18, "W"); g.rect(1, 9, 30, 1, "W")
    g.rect(0, 20, 32, 2, "l"); g.rect(0, 21, 32, 1, "G")
    return g


def glass():
    """창 유리 위 빛줄기 32×22 — 하늘 위에 얹는다(사선 두 줄)."""
    g = Grid(32, 22)
    for k in range(6):
        g.dot(3 + k, 7 - k, "W"); g.dot(5 + k, 7 - k, "W")
        g.dot(19 + k, 7 - k, "W")
    return g


def clock():
    """시계 16×16 — 판만. 바늘은 장면이 지금 시각으로 그린다."""
    g = Grid(16, 16)
    for y in range(16):
        for x in range(16):
            d = (x - 7.5) ** 2 + (y - 7.5) ** 2
            if d <= 56:
                g.dot(x, y, "b")
            if d <= 40:
                g.dot(x, y, "W")
    for x, y in ((7, 2), (8, 2), (13, 7), (13, 8), (7, 13), (8, 13), (2, 7), (2, 8)):
        g.dot(x, y, "k")
    g.rect(3, 3, 2, 1, "w")
    return g


def banner():
    """가운데 간판 120×36 — 나무 틀 안의 어두운 화면에 촛대 차트. 제목 글자는 DOM."""
    g = Grid(120, 36)
    g.box(0, 0, 120, 36, "t", "k")
    g.rect(1, 1, 118, 1, "c")
    g.box(4, 4, 112, 28, "n", "k")
    for x in range(8, 112, 8):
        for y in range(8, 30, 6):
            g.dot(x, y, "u")
    candles = [(10, 20, 6, "E"), (18, 17, 7, "E"), (26, 19, 5, "r"), (34, 14, 8, "E"), (42, 16, 5, "r"),
               (50, 11, 9, "E"), (58, 13, 6, "r"), (66, 9, 8, "E"), (74, 11, 5, "r"), (82, 7, 9, "E"),
               (90, 9, 5, "r"), (98, 6, 7, "E"), (106, 5, 6, "E")]
    for x, top, h, c in candles:
        g.rect(x + 1, top - 2, 1, h + 4, c)
        g.rect(x, top, 3, h, c)
        if c == "E":
            g.dot(x, top, "j")
    g.rect(4, 4, 112, 1, "K")
    return g


def machine(state):
    """라인 기계 32×28(앞모습) — 회색 함체 + 모니터(화면은 장면이 시세 선을 그린다) + 상태등 + 오른쪽 배출구.
    state: on(초록 등) · off(꺼짐) · alarm(빨강 등)."""
    g = Grid(32, 28)
    g.box(1, 2, 28, 22, "G", "d")
    g.rect(2, 3, 26, 1, "l"); g.rect(2, 3, 1, 20, "l")
    g.rect(27, 4, 1, 19, "g"); g.rect(2, 22, 26, 1, "g")
    g.box(4, 5, 20, 13, "n" if state != "off" else "K", "k")          # 모니터
    g.rect(5, 6, 18, 1, "K")
    lamp = {"on": "E", "up": "R", "down": "U", "off": "d", "alarm": "R"}[state]
    g.box(25, 6, 3, 3, lamp, "k")
    if state == "on":
        g.dot(25, 6, "j")
    if state == "up":
        g.dot(25, 6, "Y")
    if state == "down":
        g.dot(25, 6, "S")
    if state == "alarm":
        g.dot(25, 6, "Y")
    g.rect(25, 11, 3, 1, "d"); g.rect(25, 13, 3, 1, "d")               # 환기구
    g.box(28, 14, 4, 6, "g", "k"); g.rect(29, 15, 2, 4, "K")          # 배출구(벨트로)
    g.rect(5, 20, 10, 2, "g"); g.rect(5, 20, 10, 1, "l")              # 손잡이 판
    g.rect(3, 24, 3, 4, "k"); g.rect(23, 24, 3, 4, "k")               # 다리
    g.rect(2, 27, 26, 1, "d")
    return g


def belt(frame):
    """옆에서 본 벨트 16×10, 4프레임 — 위 벨트면(검정)에 무늬가 오른쪽으로 흐르고, 옆판의 롤러 점이 돈다."""
    g = Grid(16, 10)
    g.rect(0, 0, 16, 2, "K")
    for x in range(frame * 2 % 8, 16, 8):
        g.rect(x, 0, 3, 1, "d")
    g.rect(0, 2, 16, 5, "g"); g.rect(0, 2, 16, 1, "G"); g.rect(0, 6, 16, 1, "d")
    for x in range(2 + frame, 16, 4):
        g.dot(x, 4, "d"); g.dot(x - 1 if x else x, 4, "K")
    g.rect(0, 7, 16, 1, "k")
    g.rect(3, 8, 2, 2, "d"); g.rect(11, 8, 2, 2, "d")                 # 받침
    return g


def trunk(frame):
    """세로 벨트 10×16, 4프레임 — 라인들의 상자가 모여 아래로 내려간다."""
    g = Grid(10, 16)
    g.rect(0, 0, 2, 16, "G"); g.rect(0, 0, 1, 16, "l")
    g.rect(8, 0, 2, 16, "g"); g.rect(9, 0, 1, 16, "d")
    g.rect(2, 0, 6, 16, "K")
    for y in range(frame * 2 % 8, 16, 8):
        g.rect(2, y, 6, 1, "d"); g.rect(2, y + 1, 6, 1, "d")
    return g


def catwalk():
    """라인 발판 16×6 — 사람이 서는 쇠 발판(위 밝은 줄 + 구멍 줄 + 아래 그늘)."""
    g = Grid(16, 6)
    g.rect(0, 0, 16, 1, "l"); g.rect(0, 1, 16, 3, "g")
    for x in range(1, 16, 3):
        g.dot(x, 2, "d")
    g.rect(0, 4, 16, 1, "d"); g.rect(0, 5, 16, 1, "k")
    return g


def board():
    """칠판 84×32 — 나무 틀 + 짙은 초록 판(옅은 지운 자국). 숫자·글은 DOM 이 얹는다."""
    g = Grid(84, 32)
    g.box(0, 0, 84, 32, "t", "k")
    g.rect(1, 1, 82, 1, "c")
    g.box(3, 3, 78, 26, "e", "k")
    g.rect(4, 4, 76, 1, "E")
    for x, y, w in ((10, 20, 14), (44, 12, 10), (60, 23, 12)):
        g.rect(x, y, w, 1, "E")
    g.rect(30, 29, 24, 2, "b"); g.rect(36, 28, 4, 1, "W")              # 분필 받침
    return g


def case():
    """진열장·금고 72×60 — 짙은 쇠틀 + 유리(사선 빛) + 받침. 안의 금괴·동전은 장면이 쌓는다."""
    g = Grid(72, 60)
    g.box(0, 0, 72, 54, "d", "k")
    g.rect(1, 1, 70, 1, "g")
    g.box(4, 4, 64, 46, "K", "k")
    for k in range(10):
        g.dot(10 + k, 30 - 2 * k, "g"); g.dot(11 + k, 30 - 2 * k, "g")
        g.dot(18 + k, 30 - 2 * k, "d")
    g.rect(0, 54, 72, 4, "g"); g.rect(0, 54, 72, 1, "G"); g.rect(4, 58, 6, 2, "k"); g.rect(62, 58, 6, 2, "k")
    return g


def crate(kind):
    """창고 더미 상자 12×7 — 평가액 한 몫(원금의 1/6). box = 원금 안, up = 원금 위(번 몫, 굵은 빨간 띠), down = 빠져나가는 상자(파란 띠),
    ghost = 원금 아래 빈 자리(어두운 구멍 + 파란 점선 테두리 — 있어야 할 상자가 없다)."""
    g = Grid(12, 7)
    if kind == "ghost":
        g.rect(1, 1, 10, 5, "n")
        for x in range(0, 12, 2):
            g.dot(x, 0, "U"); g.dot(x + 1, 6, "U")
        for y in range(0, 7, 2):
            g.dot(0, y, "U"); g.dot(11, y + 1, "U")
        return g
    g.box(0, 0, 12, 7, "c", "t")
    g.rect(1, 1, 10, 1, "C"); g.rect(10, 2, 1, 4, "t")
    band = {"box": "C", "up": "R", "down": "U"}[kind]
    g.rect(4, 0, 4, 7, band)
    if kind == "up":
        g.rect(4, 0, 4, 1, "Y"); g.rect(3, 0, 1, 7, "r"); g.rect(8, 0, 1, 7, "r")
    if kind == "down":
        g.rect(4, 0, 4, 1, "S")
    return g


def gold():
    """금괴 8×5 — 윗면 밝게, 앞면 진하게."""
    g = Grid(8, 5)
    g.rect(1, 0, 6, 2, "Y"); g.rect(0, 2, 8, 3, "y"); g.rect(0, 4, 8, 1, "o"); g.dot(1, 0, "W")
    return g


def coin():
    """배당 동전 6×4."""
    g = Grid(6, 4)
    g.rect(1, 0, 4, 1, "Y"); g.rect(0, 1, 6, 2, "y"); g.rect(1, 3, 4, 1, "o")
    return g


def pillar():
    """기둥 8×16 — 생산동과 사무 쪽을 나누는 나무 기둥."""
    g = Grid(8, 16)
    g.rect(0, 0, 8, 16, "t"); g.rect(0, 0, 2, 16, "c"); g.rect(7, 0, 1, 16, "b")
    g.rect(0, 7, 8, 1, "b")
    return g


if __name__ == "__main__":
    write("f_brick", (16, 16), [(k, brick(k)) for k in ("a", "b")], "# 안벽 벽돌. gen_front.py 가 만든다.")
    write("f_outer", (16, 16), [(k, outer(k)) for k in ("a", "b")], "# 바깥 벽. gen_front.py 가 만든다.")
    write("f_window", (32, 22), [("frame", window()), ("glass", glass())], "# 창. gen_front.py 가 만든다.")
    write("f_clock", (16, 16), [("face", clock())], "# 시계판. gen_front.py 가 만든다.")
    write("f_banner", (120, 36), [("sign", banner())], "# 간판. gen_front.py 가 만든다.")
    write("f_machine", (32, 28), [(k, machine(k)) for k in ("on", "off", "alarm", "up", "down")], "# 라인 기계. gen_front.py 가 만든다.")
    write("f_crate", (12, 7), [(k, crate(k)) for k in ("box", "up", "down", "ghost")], "# 창고 더미 상자. gen_front.py 가 만든다.")
    write("f_belt", (16, 10), [(f"b{k}", belt(k)) for k in range(4)], "# 옆에서 본 벨트. gen_front.py 가 만든다.")
    write("f_trunk", (10, 16), [(f"t{k}", trunk(k)) for k in range(4)], "# 세로 벨트. gen_front.py 가 만든다.")
    write("f_catwalk", (16, 6), [("walk", catwalk())], "# 라인 발판. gen_front.py 가 만든다.")
    write("f_board", (84, 32), [("board", board())], "# 칠판. gen_front.py 가 만든다.")
    write("f_case", (72, 60), [("case", case())], "# 진열장·금고. gen_front.py 가 만든다.")
    write("f_gold", (8, 5), [("bar", gold())], "# 금괴. gen_front.py 가 만든다.")
    write("f_coin", (6, 4), [("coin", coin())], "# 배당 동전. gen_front.py 가 만든다.")
    write("f_pillar", (8, 16), [("wood", pillar())], "# 나무 기둥. gen_front.py 가 만든다.")
    print("ok")
