"""차량 격자 만들기 — 트럭·지게차는 직사각형 덩어리라 손으로 한 칸씩 적는 것보다 도형으로 찍는 게 정확하다.
결과는 다른 그림과 같은 글자 격자(`truck.txt`·`forklift.txt`)로 남는다 — 굽기(`scripts/build_sprites.py`)는 똑같이 읽는다.

크기(docs/WORLD.md): 1칸 = 16px ≈ 1.5m. Kenney 승용차가 가로 3칸(48px)이다.
- 탑차(8m): 가로 보기 88px. 세로 보기는 깊이가 줄어(Kenney 세로 승용차 비율 ≈ 0.65) 몸통 58px + 앞면.
- 폭 2.5m ≈ 26px. 사람(16px)보다 한참 크다 — 사용자 지적("택배 버스가 왜 사람보다 작냐")의 답.
- 지게차(2.5m): 가로 28px.

    python web/art/gen_vehicles.py      # truck.txt·forklift.txt 를 다시 쓴다
"""
from pathlib import Path

HERE = Path(__file__).parent

LIVERY = {   # 짐칸 띠 · 운전석 색 · 운전석 그늘
    "in": ("E", "E", "e"),     # 입고 — 원료 트럭(초록)
    "out": ("o", "W", "w"),    # 출고 — 택배(흰 차에 주황 띠)
    "mine": ("y", "y", "t"),
    # 운송사 = 투자자(사무동 게시판과 같은 값): 전 거래일 가장 많이 사들인 쪽이 입고 트럭, 팔아 치운 쪽이 출고 트럭.
    "foreigner": ("U", "u", "n"),     # 외국인 — 파랑
    "institution": ("G", "g", "d"),   # 기관 — 강철 회색
    "individual": ("R", "r", "b"),    # 개인 — 빨강   # 내 게임 체결 — 노랑(화면에서 "내 것" 색과 같다. 청록은 유리색과 겹쳐 안 보였다)
}


class Grid:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.px = [["."] * w for _ in range(h)]

    def rect(self, x, y, w, h, ch):
        for yy in range(max(0, y), min(self.h, y + h)):
            for xx in range(max(0, x), min(self.w, x + w)):
                self.px[yy][xx] = ch

    def box(self, x, y, w, h, fill, edge):
        self.rect(x, y, w, h, edge)
        self.rect(x + 1, y + 1, w - 2, h - 2, fill)

    def dot(self, x, y, ch):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.px[y][x] = ch

    def text(self):
        return "\n".join("".join(r) for r in self.px)


def truck_v(livery):
    """세로(앞이 아래) — 도크에 뒤를 대고 선 모습. 위가 짐칸 뒷문."""
    stripe, cab, cabd = LIVERY[livery]
    g = Grid(28, 72)
    # 바퀴(옆으로 살짝 나온다)
    for y in (8, 40, 56):
        g.rect(0, y, 2, 8, "k"); g.rect(26, y, 2, 8, "k")
    # 짐칸 지붕 — 골판 지붕(밝은/그늘 줄)
    g.box(1, 0, 26, 48, "W", "g")
    for y in range(3, 47, 4):
        g.rect(2, y, 24, 1, "w")
    g.rect(2, 1, 24, 1, "l")                      # 뒷문 위 테두리
    g.rect(1, 44, 26, 4, stripe)                  # 띠(지붕 끝에 보이는 앞쪽 테)
    g.rect(1, 47, 26, 1, "g")
    # 운전석 지붕 + 앞유리
    g.box(3, 48, 22, 10, cab, "k")
    g.rect(4, 49, 20, 1, "W" if cab != "W" else "l")
    g.box(4, 56, 20, 6, "s", "k")                 # 앞유리(기울어 보이는 면)
    g.rect(5, 57, 6, 1, "S"); g.rect(5, 58, 3, 1, "S")
    # 앞면 — 그릴·전조등·범퍼
    g.box(3, 61, 22, 8, cabd, "k")
    g.rect(9, 63, 10, 3, "d"); g.rect(10, 64, 8, 1, "g")
    g.rect(4, 63, 4, 2, "Y"); g.rect(20, 63, 4, 2, "Y")
    g.rect(3, 68, 22, 3, "K"); g.rect(4, 69, 20, 1, "d")
    g.rect(2, 71, 4, 1, "k"); g.rect(22, 71, 4, 1, "k")   # 앞바퀴 아래
    return g


def truck_h(livery, frame):
    """가로(오른쪽을 본다) — 도로를 달리거나 줄 서 있는 모습. frame 은 바퀴 돌기(0·1)."""
    stripe, cab, cabd = LIVERY[livery]
    g = Grid(88, 40)
    # 짐칸: 위(지붕) 8px + 옆면
    g.box(0, 4, 62, 9, "w", "g")                  # 지붕
    for x in range(4, 60, 6):
        g.rect(x, 5, 1, 7, "l")
    g.box(0, 12, 62, 22, "W", "g")                # 옆면
    g.rect(1, 22, 60, 4, stripe)                  # 회사 띠
    g.rect(1, 26, 60, 1, "w")
    g.rect(1, 31, 60, 2, "l")                     # 아래 그늘
    # 운전석
    g.box(62, 10, 22, 7, cabd, "k")               # 운전석 지붕
    g.box(62, 16, 24, 18, cab, "k")
    g.box(72, 17, 12, 7, "s", "k")                # 옆 창
    g.rect(73, 18, 4, 1, "S")
    g.rect(84, 26, 3, 3, "Y")                     # 전조등
    g.rect(63, 25, 1, 6, cabd)                    # 문 틈
    g.rect(62, 32, 26, 2, "K")                    # 범퍼·발판
    # 바퀴 셋(뒤 둘·앞 하나) — 둥근 타이어, 바퀴통이 한 칸 돈다. 차체 아래로 반쯤 숨는다.
    for cx in (8, 20, 70):
        wheel(g, cx, 30, frame)
    g.rect(1, 13, 1, 20, "l"); g.rect(60, 13, 1, 20, "g")        # 뒷문 경첩·문틈
    return g


def wheel(g, x, y, frame):
    g.rect(x + 1, y, 8, 10, "k"); g.rect(x, y + 1, 10, 8, "k")
    g.rect(x + 2, y + 2, 6, 6, "d")
    g.rect(x + 3, y + 3, 4, 4, "G"); g.dot(x + 3, y + 3, "l")
    g.dot(x + 4 + frame, y + 4 + frame, "g")


def forklift(dir_, lifted):
    """지게차(2.5m ≈ 28px). right = 포크가 오른쪽. lifted 면 포크가 올라가고 팔레트·상자를 든다."""
    g = Grid(32, 24)
    if dir_ == "right":
        g.box(2, 8, 18, 12, "y", "k")             # 차체
        g.rect(3, 9, 16, 2, "Y")
        g.box(2, 2, 12, 8, "d", "k")              # 운전석 지붕(보호 틀)
        g.rect(3, 3, 10, 1, "g")
        g.rect(6, 10, 6, 4, "u"); g.rect(7, 9, 4, 2, "f")   # 운전자(작업복·얼굴)
        g.rect(20, 3 if lifted else 7, 2, 15, "K")          # 마스트
        fy = 8 if lifted else 17
        g.rect(22, fy, 9, 2, "G")                 # 포크
        if lifted:
            g.box(21, fy - 7, 10, 7, "C", "t")    # 든 상자
            g.rect(22, fy - 5, 8, 1, "t")
        for cx in (3, 14):
            g.box(cx, 17, 7, 7, "d", "k"); g.rect(cx + 2, 19, 3, 3, "G")
        g.rect(0, 12, 2, 6, "K")                  # 뒤 평형추
    else:  # down — 포크가 아래(앞). 위에서 본 모습: 뒤 평형추 · 노란 차체 · 얇은 보호 틀 아래 운전자 · 마스트 · 포크
        g = Grid(24, 32)
        g.box(5, 1, 14, 6, "d", "k"); g.rect(6, 2, 12, 1, "g")                    # 평형추
        for y in (8, 16):                                                          # 바퀴(옆으로 살짝)
            g.box(2, y, 3, 5, "K", "k"); g.box(19, y, 3, 5, "K", "k")
        g.box(4, 6, 16, 16, "y", "k")                                              # 차체
        g.rect(5, 7, 14, 1, "Y"); g.rect(5, 7, 1, 14, "Y")                         # 빛(왼쪽 위)
        g.rect(18, 8, 1, 13, "o"); g.rect(5, 20, 14, 1, "o")                       # 그늘
        g.rect(7, 9, 10, 10, "d"); g.rect(7, 9, 10, 1, "K")                        # 운전석 바닥(어둡게 — 운전자가 드러나게)
        g.rect(8, 14, 8, 4, "o"); g.rect(8, 14, 8, 1, "O"); g.dot(7, 16, "f"); g.dot(16, 16, "f")   # 조끼·손
        g.box(9, 10, 6, 5, "y", "k"); g.rect(10, 11, 2, 1, "Y")                   # 안전모
        for x, y in ((6, 8), (16, 8), (6, 18), (16, 18)):
            g.rect(x, y, 2, 2, "k")                                                # 보호 틀 기둥
        g.rect(6, 8, 12, 1, "k")                                                   # 앞 막대
        g.rect(5, 22, 14, 3, "K"); g.rect(5, 22, 14, 1, "g"); g.rect(7, 22, 1, 3, "G"); g.rect(16, 22, 1, 3, "G")  # 마스트
        g.rect(7, 25, 2, 7, "G"); g.rect(7, 25, 1, 7, "l"); g.rect(15, 25, 2, 7, "G"); g.rect(15, 25, 1, 7, "l")  # 포크
        if lifted:
            g.box(5, 24, 14, 8, "C", "t"); g.rect(6, 25, 12, 1, "W"); g.rect(11, 24, 2, 8, "t")   # 든 상자
    return g


def write(name, size, frames, header):
    out = [header, f"@size {size[0]}x{size[1]}"]
    for fname, grid in frames:
        out += [f"== {fname}", grid.text()]
    (HERE / f"{name}.txt").write_text("\n".join(out) + "\n", encoding="utf-8")


if __name__ == "__main__":
    write("truck_v", (28, 72), [(f"{k}", truck_v(k)) for k in LIVERY],
          "# 세로 탑차(도크에 뒤를 댄 모습). gen_vehicles.py 가 만든다 — 손으로 고치지 말 것.")
    write("truck_h", (88, 40), [(f"{k}{f}", truck_h(k, f)) for k in LIVERY for f in (0, 1)],
          "# 가로 탑차(오른쪽을 본다, 왼쪽은 화면에서 뒤집는다). gen_vehicles.py 가 만든다.")
    write("forklift_h", (32, 24), [("right", forklift("right", False)), ("right_lift", forklift("right", True))],
          "# 지게차 옆(오른쪽). gen_vehicles.py 가 만든다.")
    write("forklift_v", (24, 32), [("down", forklift("down", False)), ("down_lift", forklift("down", True))],
          "# 지게차 세로(앞이 아래). gen_vehicles.py 가 만든다.")
    print("ok")
