"""건물·설비 격자 만들기 — 바닥·외벽·도크 문·컨베이어·랙·상자·경광등, 그리고 작업자 그림을 색만 바꾼 경비원.
크기(docs/WORLD.md): 1칸 16px ≈ 1.5m. 도크 문 2칸(3m) · 컨베이어 폭 10px(≈0.9m) · 랙 3칸 × 3단.

    python web/art/gen_building.py
"""
from pathlib import Path

from gen_vehicles import Grid, write

HERE = Path(__file__).parent


def floor(kind):
    """창고 바닥(콘크리트). kind: plain · r/b/rb(줄눈 — 판 2×2칸마다 오른쪽·아래·둘 다) · line(노란 안전선)."""
    g = Grid(16, 16)
    g.rect(0, 0, 16, 16, "G")
    for x, y in ((3, 4), (11, 2), (7, 11), (13, 13), (1, 9)):
        g.dot(x, y, "l")
    for x, y in ((9, 6), (4, 14), (14, 8)):
        g.dot(x, y, "g")
    if kind in ("b", "rb"):
        g.rect(0, 15, 16, 1, "g")
    if kind in ("r", "rb"):
        g.rect(15, 0, 1, 16, "g")
    if kind == "line":
        g.rect(0, 0, 3, 16, "y"); g.rect(0, 0, 1, 16, "o")
    return g


def wall(kind):
    """남쪽 외벽(앞면이 보인다) 16×32: 위 4px 벽머리 + 앞면 28px 콘크리트 판."""
    g = Grid(16, 32)
    g.rect(0, 0, 16, 4, "d"); g.rect(0, 0, 16, 1, "g")
    g.rect(0, 4, 16, 28, "g")
    g.rect(0, 4, 16, 1, "G")
    g.rect(0, 18, 16, 1, "d")                     # 판 이음
    if kind == "panel":
        g.rect(15, 4, 1, 28, "d")
    if kind == "sign":                            # 번호판 자리(글자는 화면 DOM)
        g.box(2, 8, 12, 8, "W", "k")
    g.rect(0, 30, 16, 2, "K")                     # 바닥에 닿는 그늘
    return g


def back_wall():
    """북쪽(뒤) 벽머리 16×12 — 위에서 내려다보면 윗면만 보인다. 창 한 줄."""
    g = Grid(16, 12)
    g.rect(0, 0, 16, 12, "g"); g.rect(0, 0, 16, 2, "d"); g.rect(0, 11, 16, 1, "d")
    g.box(3, 3, 10, 6, "s", "d"); g.rect(4, 4, 4, 1, "S")
    return g


def dock(open_):
    """도크 문 32×32(2칸·3m). 0 닫힘 · 1 반 · 2 열림. 열리면 안쪽이 아니라 **바깥 마당 쪽 빛**이 든다 —
    안에서 보면 그 틈으로 바깥(날씨)이 보이게 화면이 하늘색을 그 자리에 칠한다(문 안쪽은 투명)."""
    g = Grid(32, 32)
    g.rect(0, 0, 32, 4, "d"); g.rect(0, 0, 32, 1, "g")
    g.rect(0, 4, 32, 28, "g")
    g.box(3, 5, 26, 25, "K", "k")                 # 문틀
    if open_ < 2:
        h = 24 if open_ == 0 else 12              # 셔터가 내려온 높이
        g.rect(4, 6, 24, h, "l")
        for y in range(7, 6 + h, 3):
            g.rect(4, y, 24, 1, "G")              # 골함석 줄
        g.rect(4, 5 + h, 24, 1, "d")              # 셔터 끝
        if open_ == 1:
            g.rect(4, 6 + h, 24, 23 - h, ".")
    else:
        g.rect(4, 6, 24, 23, ".")                 # 열림 — 화면이 바깥 빛을 칠한다
        g.rect(4, 6, 24, 2, "l")                  # 말려 올라간 셔터
    g.rect(1, 22, 2, 8, "k"); g.rect(29, 22, 2, 8, "k")   # 범퍼
    g.rect(30, 8, 2, 3, "y")                      # 도크 등
    g.rect(0, 30, 32, 2, "K")
    return g


def conveyor(frame, vertical=True):
    """컨베이어 16×16, 4프레임 — 롤러 줄이 한 칸씩 흐른다(세로는 아래로)."""
    g = Grid(16, 16)
    g.rect(2, 0, 2, 16, "g"); g.rect(12, 0, 2, 16, "g")   # 옆 틀
    g.rect(2, 0, 1, 16, "G")
    g.rect(4, 0, 8, 16, "K")
    for y in range(frame, 16, 4):
        g.rect(4, y, 8, 1, "d")
    for y in (3, 11):
        g.rect(1, y, 1, 3, "k"); g.rect(14, y, 1, 3, "k")  # 다리
    if not vertical:
        t = Grid(16, 16)
        for y in range(16):
            for x in range(16):
                t.px[y][x] = g.px[x][15 - y]
        return t
    return g


def rack():
    """팔레트 랙 48×44(3칸 폭·3단). 파란 기둥·주황 보. 상자는 화면이 단마다 얹는다(`crates`)."""
    g = Grid(48, 44)
    for x in (0, 23, 46):
        g.rect(x, 0, 2, 44, "u"); g.rect(x, 0, 1, 44, "U")
    for y in (12, 26, 40):
        g.rect(0, y, 48, 3, "o"); g.rect(0, y, 48, 1, "O")
    g.rect(0, 42, 48, 2, "K")
    return g


def box(size):
    """상자 S·M·L — 프레임 12×10 안에 아래 맞춤."""
    w, h = {"s": (6, 5), "m": (8, 7), "l": (12, 9)}[size]
    g = Grid(12, 10)
    x, y = (12 - w) // 2, 10 - h
    g.box(x, y, w, h, "C", "t")
    g.rect(x + 1, y + 1, w - 2, 1, "c" if h > 5 else "C")
    g.rect(x + w // 2, y, 1, h, "t")              # 테이프
    return g


def pallet():
    g = Grid(16, 8)
    g.rect(0, 2, 16, 3, "c"); g.rect(0, 2, 16, 1, "C")
    g.rect(0, 5, 3, 3, "t"); g.rect(6, 5, 4, 3, "t"); g.rect(13, 5, 3, 3, "t")
    return g


def beacon(frame):
    """경광등 8×8, 4프레임 — 빛이 한 바퀴 돈다."""
    g = Grid(8, 8)
    g.box(1, 2, 6, 5, "r", "k"); g.rect(0, 7, 8, 1, "d")
    lit = [(2, 3), (4, 3), (5, 4), (3, 5)][frame]
    g.rect(lit[0], lit[1], 2, 2, "R"); g.dot(lit[0], lit[1], "Y")
    return g


def swap(src_name, mapping):
    """작업자 그림의 색만 바꾼 새 사람(경비원 등). 모양은 한 벌 — 고치면 같이 바뀐다."""
    text = (HERE / f"{src_name}.txt").read_text(encoding="utf-8")
    lines = []
    for line in text.splitlines():
        if line.startswith(("#", "@", "==")) or not line.strip():
            lines.append(line)
        else:
            lines.append("".join(mapping.get(ch, ch) for ch in line))
    return "\n".join(lines) + "\n"


CHART = {   # 화면 속 선 — 시장 지수 방향(사무동 관제 화면). 색: 오름 초록 · 내림 빨강 · 보합 청록 · 꺼짐 없음
    "up": ("j", [5, 5, 4, 4, 3, 3, 2, 2, 1, 1]),
    "down": ("R", [1, 1, 2, 2, 3, 3, 4, 4, 5, 5]),
    "flat": ("S", [3, 3, 3, 2, 3, 3, 3, 3, 2, 3]),
}


def screen(g, x, y, w, h, mood):
    """모니터 한 대 — 테두리 먹색, 화면 남색, 안에 꺾은선 하나(꺼지면 짙은 회색)."""
    g.rect(x, y, w, h, "k")
    if mood == "off":
        g.rect(x + 1, y + 1, w - 2, h - 2, "d")
        return
    g.rect(x + 1, y + 1, w - 2, h - 2, "n")
    ch, ys = CHART[mood]
    inner = w - 2
    for i in range(inner):
        yy = ys[int(i * len(ys) / inner)] * (h - 2) / 6
        g.dot(x + 1 + i, y + 1 + int(yy), ch)


def desk_pc(mood):
    """관제 책상 32×24 — 나무 책상 + 모니터 둘 + 자판. 모니터 선 = 시장 지수 방향."""
    g = Grid(32, 24)
    g.rect(0, 9, 32, 12, "k"); g.rect(1, 10, 30, 10, "C"); g.rect(1, 18, 30, 2, "c")   # 책상 윗면·앞 그늘
    g.rect(1, 20, 2, 4, "t"); g.rect(29, 20, 2, 4, "t")                                 # 다리
    screen(g, 2, 0, 13, 10, mood); screen(g, 17, 0, 13, 10, mood)
    g.rect(7, 10, 3, 1, "d"); g.rect(22, 10, 3, 1, "d")                                 # 받침
    g.rect(8, 13, 16, 3, "g"); g.rect(9, 14, 14, 1, "l")                                # 자판
    g.rect(26, 13, 3, 4, "w")                                                           # 커피 잔
    return g


def wallscreen(mood):
    """사무동 벽 큰 화면 48×20 — 그 공장 시장 지수의 오늘 선."""
    g = Grid(48, 20)
    screen(g, 0, 0, 48, 18, mood)
    g.rect(20, 18, 8, 2, "d")
    return g


def booth():
    """경비실 32×40 — 위에서 본 지붕(8px) + 앞면(창·문). 사람(16px)이 들어갈 크기."""
    g = Grid(32, 40)
    g.rect(0, 0, 32, 10, "k"); g.rect(1, 1, 30, 8, "d"); g.rect(1, 1, 30, 2, "g")        # 지붕(처마)
    g.rect(2, 10, 28, 30, "k"); g.rect(3, 10, 26, 29, "w"); g.rect(3, 10, 26, 2, "l")    # 앞벽
    g.rect(5, 14, 12, 9, "k"); g.rect(6, 15, 10, 7, "S"); g.rect(6, 15, 4, 2, "W")       # 창
    g.rect(20, 16, 7, 23, "k"); g.rect(21, 17, 5, 22, "u"); g.dot(25, 28, "y")           # 문
    g.rect(3, 33, 15, 2, "y")                                                            # 띠
    return g


def barrier(up):
    """정문 차단기 48×16 — 기둥 + 빨강·흰 막대(내리면 가로, 올리면 짧게 세운 모습)."""
    g = Grid(48, 16)
    g.rect(0, 4, 6, 12, "k"); g.rect(1, 5, 4, 10, "y"); g.rect(1, 5, 4, 2, "Y")
    if up:
        for k in range(12):
            g.rect(2, 4 - k // 3, 2, 1, "r" if (k // 3) % 2 else "W")
        g.rect(2, 0, 2, 4, "W")
    else:
        for x in range(6, 48):
            g.rect(x, 7, 1, 3, "r" if (x // 6) % 2 else "W")
        g.rect(6, 10, 42, 1, "k")
    return g



GLYPH = {   # 국내공장 ₩(W 에 가로줄 둘) 9×8, 해외공장 $ 7×9
    "won": ["#.......#", "#.......#", "#...#...#", "#########", ".#.#.#.#.", "#########", ".#.#.#.#.", "..#...#.."],
    "usd": ["...#...", ".#####.", "#..#...", "#..#...", ".#####.", "...#..#", "...#..#", ".#####.", "...#..."],
}


def sign(kind):
    """외벽 간판 32×16 — 남색 판에 흰 기호. 어느 공장인지(국내 ₩ · 해외 $)를 바깥에서 알게."""
    g = Grid(32, 16)
    g.rect(0, 0, 32, 16, "k"); g.rect(1, 1, 30, 14, "n"); g.rect(1, 1, 30, 1, "u")
    for y, row in enumerate(GLYPH[kind]):
        for x, ch in enumerate(row):
            if ch == "#":
                g.dot(4 + x, 3 + y, "W")
    for x in range(16, 28, 2):                      # 기호 옆 불빛 줄(글자 대신)
        g.rect(x, 7, 1, 2, "y")
    return g



def noentry():
    """휴장일 정문 표지 16×24 — 기둥 위 빨간 원에 흰 가로줄(진입 금지). 글자 대신 기호."""
    g = Grid(16, 24)
    g.rect(7, 12, 2, 12, "g"); g.rect(7, 12, 1, 12, "l")
    for y in range(13):
        for x in range(16):
            if (x - 7.5) ** 2 + (y - 6) ** 2 <= 42:
                g.dot(x, y, "k")
            if (x - 7.5) ** 2 + (y - 6) ** 2 <= 30:
                g.dot(x, y, "r")
    g.rect(3, 5, 10, 3, "W")
    return g


def pdoor(open_):
    """사무동 출입문 16×32 — 외벽(wall) 위에 얹는 유리문. 사장이 드나들 때만 열린다."""
    g = wall("plain")
    g.rect(1, 7, 14, 1, "d"); g.rect(1, 6, 14, 1, "G")                                  # 처마
    g.rect(2, 8, 12, 22, "k")                                                             # 문틀
    if open_:
        g.rect(3, 9, 10, 21, "K"); g.rect(3, 26, 10, 4, "d")                             # 안쪽 어둠 + 바닥 빛
        g.rect(3, 9, 2, 21, "s"); g.rect(3, 9, 1, 6, "S")                                # 옆으로 민 문짝
    else:
        g.rect(3, 9, 10, 21, "s"); g.rect(8, 9, 1, 21, "k")                              # 유리 두 짝
        g.rect(4, 10, 2, 5, "S"); g.rect(9, 10, 1, 4, "S"); g.dot(4, 16, "W")            # 비친 빛(왼쪽 위)
        g.rect(6, 18, 1, 3, "G"); g.rect(10, 18, 1, 3, "G")                              # 손잡이
    g.rect(1, 30, 14, 2, "l")                                                             # 문턱
    return g


if __name__ == "__main__":
    write("floor", (16, 16), [(k, floor(k)) for k in ("plain", "r", "b", "rb", "line")], "# 창고 바닥. gen_building.py 가 만든다.")
    write("wall", (16, 32), [(k, wall(k)) for k in ("plain", "panel", "sign")], "# 남쪽 외벽. gen_building.py 가 만든다.")
    write("backwall", (16, 12), [("window", back_wall())], "# 북쪽 벽머리. gen_building.py 가 만든다.")
    write("dock", (32, 32), [(f"d{k}", dock(k)) for k in (0, 1, 2)], "# 도크 문 닫힘·반·열림. gen_building.py 가 만든다.")
    write("conveyor", (16, 16), [(f"v{k}", conveyor(k)) for k in range(4)] + [(f"h{k}", conveyor(k, False)) for k in range(4)],
          "# 컨베이어 세로·가로 4프레임. gen_building.py 가 만든다.")
    write("rack", (48, 44), [("empty", rack())], "# 팔레트 랙. gen_building.py 가 만든다.")
    write("box", (12, 10), [(k, box(k)) for k in ("s", "m", "l")], "# 상자 S·M·L. gen_building.py 가 만든다.")
    write("pallet", (16, 8), [("wood", pallet())], "# 팔레트. gen_building.py 가 만든다.")
    write("desk_pc", (32, 24), [(m, desk_pc(m)) for m in ("up", "down", "flat", "off")], "# 관제 책상. gen_building.py 가 만든다.")
    write("wallscreen", (48, 20), [(m, wallscreen(m)) for m in ("up", "down", "flat", "off")], "# 벽 큰 화면. gen_building.py 가 만든다.")
    write("sign", (32, 16), [(k, sign(k)) for k in ("won", "usd")], "# 외벽 간판 ₩·$. gen_building.py 가 만든다.")
    write("noentry", (16, 24), [("sign", noentry())], "# 휴장일 정문 표지. gen_building.py 가 만든다.")
    write("pdoor", (16, 32), [("shut", pdoor(False)), ("open", pdoor(True))], "# 사무동 출입문. gen_building.py 가 만든다.")
    write("booth", (32, 40), [("booth", booth())], "# 경비실. gen_building.py 가 만든다.")
    write("barrier", (48, 16), [("down", barrier(False)), ("up", barrier(True))], "# 정문 차단기. gen_building.py 가 만든다.")
    write("beacon", (8, 8), [(f"b{k}", beacon(k)) for k in range(4)], "# 경광등. gen_building.py 가 만든다.")
    # 경비원 — 남색 제복·모자(안전모 노랑→남색, 조끼 주황→파랑, 반사띠→노란 배지)
    (HERE / "guard.txt").write_text(swap("worker", {"y": "n", "Y": "u", "o": "n", "O": "u", "w": "y"})
                                    .replace("# 작업자 — 안전모·형광 조끼.", "# 경비원 — worker.txt 의 색만 바꾼 것(gen_building.py). 손으로 고치지 말 것."),
                                    encoding="utf-8")
    print("ok")
