"""라인 상세 목업 3판(2026-12-17) — 첫 화면(mock_floor.py)의 라인 한 줄을 가까이 본 그림. docs/RESEARCH-DESIGN.md 2장 규칙(mockkit 한 벌).

    .venv/Scripts/python web/art/mock_line.py   → screenshots/mock-line.png (+ mock-line-gray.png)

2판은 판 무리·영수증·표가 많아 계기판처럼 보였다("다시 해봐"). 3판은 첫 화면과 같은 말투로:
명찰 · 기계 · 더미 · 벨트 · 작업자를 그대로 키우고, 호가는 가격 층마다 쌓인 상자 탑(왼쪽 사려는 쪽 · 오른쪽 팔려는 쪽),
흐름은 선반 → 기계 → 벨트 → 모음 벨트 → 큰 벨트 → 하역장(첫 화면과 같은 길). 글은 명찰·가격 층·꼭 필요한 판만.
종목·숫자는 지어낸 예시다.
"""
import random

import mockkit as K
from mockkit import *  # noqa: F401,F403

img, d = K.start(768, 416)
W, H = K.W, K.H
F11 = K.ImageFont.truetype(str(K.GAL / "Galmuri11.ttf"), 12)

# ════════════ 맨 위 띠 — 첫 화면과 같은 띠, 왼쪽에 돌아가기 ════════════
rect(0, 0, W, 24, R["hud"][0]); rect(0, 23, W, 1, INK)
text(10, 7, "← 공장", R["paper"][1])
text(64, 6, "가나전자", R["paper"][2], F9)
text(118, 6, "₩41.0만", R["paper"][2], F9); text(166, 7, "-3.1%", R["down"][2])
text(560, 7, "매수 가능 ₩42만", R["paper"][1]); text(656, 7, "12/17 14:02", R["paper"][1])
tile(6, 9, W - 26, 4)

# ════════════ 위 벽 — 동 이름판 · 경고판 · 공문 · 생산 일지판 ════════════
TOP, FACE = 24, 64
back_wall(0, TOP, W, FACE)
FY0, FY1 = TOP + 8 + FACE, 328
side_wall(0, FY0, FY1 - FY0); side_wall(W - 8, FY0, FY1 - FY0)

plate(16, TOP + 14, 100, "국내동 · 정규장")
d.ellipse((120, TOP + 15, 129, TOP + 24), fill=INK); d.ellipse((121, TOP + 16, 128, TOP + 23), fill=R["gold"][2])
# 경고판(부르는 신호 하나) — 노란 삼각 + 기간
wx, wy = 18, TOP + 34
d.polygon([(wx + 10, wy), (wx + 20, wy + 18), (wx, wy + 18)], fill=INK)
d.polygon([(wx + 10, wy + 3), (wx + 17, wy + 16), (wx + 3, wy + 16)], fill=R["gold"][2])
rect(wx + 9, wy + 7, 2, 5, INK); rect(wx + 9, wy + 13, 2, 2, INK)
plate(wx + 24, wy + 4, 98, "단기과열 ~12/20")
# 공문(DART) — 핀 꽂은 종이 한 장
nx, ny = 160, TOP + 12
rect(nx + 2, ny + 2, 104, 44, R["brick"][0])
rect(nx, ny, 104, 44, INK); rect(nx + 1, ny + 1, 102, 42, R["paper"][2]); rect(nx + 1, ny + 42, 102, 1, R["paper"][0])
d.ellipse((nx + 48, ny - 3, nx + 55, ny + 4), fill=INK); d.ellipse((nx + 49, ny - 2, nx + 54, ny + 3), fill=R["up"][1])
text(nx + 6, ny + 6, "공문 · DART", "#6b5a40")
text(nx + 6, ny + 18, "무상증자 결정")
text(nx + 6, ny + 29, "12/03 · 원문 →", "#6b5a40")
# 생산 일지판(일봉 30개) — 놋쇠 테, 기간 꼬리표, 내 평단 점선
cx0, cy0, cw, ch = 288, TOP + 10, 464, 56
rect(cx0 + 2, cy0 + 2, cw, ch, R["brick"][0])
rect(cx0, cy0, cw, ch, INK); rect(cx0 + 1, cy0 + 1, cw - 2, ch - 2, R["brass"][2]); rect(cx0 + 1, cy0 + 1, cw - 2, 1, R["brass"][3])
rect(cx0 + 3, cy0 + 3, cw - 6, ch - 6, INK); rect(cx0 + 4, cy0 + 4, cw - 8, ch - 8, R["screen"][1])
for k, t in enumerate(["1분", "일", "주"]):
    x = cx0 + 8 + k * 24
    on = t == "일"
    rect(x, cy0 + 6, 21, 11, INK); rect(x + 1, cy0 + 7, 19, 9, R["paper"][2] if on else R["steel"][1])
    text(x + 4, cy0 + 7, t, INK if on else R["steel"][4])
rr = random.Random(5)
price, bars = 66000.0, []
for _ in range(40):
    o = price; c = o * (1 + rr.gauss(0.003, 0.018)); hi = max(o, c) * (1 + abs(rr.gauss(0, 0.007))); lo = min(o, c) * (1 - abs(rr.gauss(0, 0.007)))
    bars.append((o, hi, lo, c)); price = c
bars = bars[-30:]
kf = 72400 / bars[-1][3]
bars = [(o * kf, h_ * kf, l * kf, c * kf) for o, h_, l, c in bars]
lo_all, hi_all = min(b[2] for b in bars), max(max(b[1] for b in bars), 74700)
py0, py1 = cy0 + 10, cy0 + ch - 8


def Y(v):
    return int(py1 - (v - lo_all) / (hi_all - lo_all) * (py1 - py0))


for i, (o, hi, lo, c) in enumerate(bars):
    x = cx0 + 86 + i * 12
    ramp = R["up"] if c >= o else R["down"]
    rect(x + 3, Y(hi), 1, Y(lo) - Y(hi) + 1, R["steel"][2])
    top, bot = min(Y(o), Y(c)), max(max(Y(o), Y(c)) + 1, min(Y(o), Y(c)) + 3)
    rect(x, top, 7, bot - top, ramp[1]); rect(x, top, 7, 1, ramp[2])
ay = Y(74700)
for x in range(cx0 + 84, cx0 + cw - 34, 3):
    rect(x, ay, 2, 1, R["gold"][2])
text(cx0 + cw - 30, ay - 4, "평단", R["gold"][2])

# ════════════ 바닥 — 반도체 칸 하나를 가까이 ════════════
floor(8, FY0, W - 8, FY1, R["floor"])


def bay(x, y, w, h, name, rate):
    c = R["brass"][2]
    for xx in range(x, x + w, 4):
        rect(xx, y, 2, 1, c); rect(xx, y + h - 1, 2, 1, c)
    for yy in range(y, y + h, 4):
        rect(x, yy, 1, 2, c); rect(x + w - 1, yy, 1, 2, c)
    pw = tw(name) + 18
    plate(x + 6, y - 6, pw, name)
    arrow(x + 6 + pw - 11, y - 2, rate > 0)


BIG = FY1 - 24
bay(16, FY0 + 12, 736, BIG - 18 - FY0 - 12, "반도체 +1.2%", 1.2)

# ── 호가 선반: 가격 층마다 상자 탑(높이 = 잔량), 왼쪽 사려는 쪽(빨강) · 오른쪽 팔려는 쪽(파랑), 금색 = 내 주문 ──
LAD = [(71900, 2, "b"), (72000, 9, "b"), (72100, 5, "b"), (72200, 3, "b"), (72300, 7, "b"),
       (72400, 4, "a"), (72500, 5, "a"), (72600, 2, "a"), (72700, 6, "a"), (72800, 3, "a")]
RX0, RBASE, CW = 32, FY0 + 98, 34
rect(RX0 - 4 + 2, RBASE + 2, len(LAD) * CW + 8, 6, R["floor"][0])
rect(RX0 - 4, RBASE, len(LAD) * CW + 8, 6, INK)
rect(RX0 - 3, RBASE + 1, len(LAD) * CW + 6, 2, R["steel"][4]); rect(RX0 - 3, RBASE + 3, len(LAD) * CW + 6, 2, R["steel"][2])
for px in (RX0 - 4, RX0 + len(LAD) * CW + 1):                     # 선반 기둥
    rect(px, RBASE - 68, 3, 68, INK); rect(px + 1, RBASE - 67, 1, 67, R["steel"][3])
for i, (pr, n, side) in enumerate(LAD):
    x = RX0 + i * CW + 10
    ramp = R["up"] if side == "b" else R["down"]
    for k in range(n):
        mine = pr == 72100 and k == n - 1
        rr_ = R["gold"] if mine else ramp
        y = RBASE - 8 - k * 7
        rect(x, y, 14, 9, INK); rect(x + 1, y + 1, 12, 3, rr_[-1]); rect(x + 1, y + 4, 12, 4, rr_[-2]); rect(x + 6, y + 4, 2, 4, rr_[0])
    s = f"{pr:,}"
    text(RX0 + i * CW + 17 - tw(s) // 2, RBASE + 8, s, ramp[1])
gx = RX0 + 5 * CW - 1                                                 # 사이 = 지금 값
for y in range(RBASE - 70, RBASE, 4):
    rect(gx, y, 2, 2, R["brass"][2])
plate(RX0 + 2, FY0 + 20, 132, "호가 선반 · 높이 = 잔량")
plate(RX0 + 2 * CW + 2, RBASE - 56, 54, "내 주문", R["gold"][0])
rect(RX0 + 2 * CW + 15, RBASE - 44, 1, 3, INK)

# ── 기계(80 — 윗면 16 : 앞면 32) + 큰 명찰(첫 화면 명찰 그대로 키운 것) ──
MX, MY = 400, FY0 + 52
tx, ty = MX - 8, FY0 + 14
rect(tx, ty, 176, 32, INK); rect(tx + 1, ty + 1, 174, 30, R["paper"][2]); rect(tx + 1, ty + 31, 174, 1, R["paper"][0])
text(tx + 6, ty + 2, "가나전자", INK, F11); text(tx + 170 - tw("57주", F11), ty + 2, "57주", "#6b5a40", F11)
text(tx + 6, ty + 16, "₩41.0만", INK, F11); text(tx + 170 - tw("-3.1%", F11), ty + 16, "-3.1%", R["down"][1], F11)
solid(MX, MY, 80, 16, 32, R["steel"], R["floor"][0])
rect(MX + 6, MY + 4, 8, 4, R["gold"][2])                              # 가동 등
d.ellipse((MX + 64, MY + 2, MX + 73, MY + 11), fill=INK); d.ellipse((MX + 65, MY + 3, MX + 72, MY + 10), fill="#57e06a")   # VI 등(초록 = 없음)
logo(None, MX + 4, MY + 20, "가")
rect(MX + 20, MY + 18, 56, 26, INK); rect(MX + 21, MY + 19, 54, 24, R["screen"][0])
text(MX + 24, MY + 19, "72,400", "#ff5a3c", F9)
text(MX + 24, MY + 32, "+1.8%", "#ff5a3c")
# 선반 → 기계 미끄럼판
sy_ = MY + 28
SX1 = RX0 + len(LAD) * CW + 4
rect(SX1, sy_, MX - SX1, 6, INK)
rect(SX1, sy_ + 1, MX - SX1, 2, R["steel"][4]); rect(SX1, sy_ + 3, MX - SX1, 2, R["steel"][2])
text(MX, MY + 52, "상한 94,100 · 하한 50,700", "#24402e")

# ── 체결 벨트 → 모음 벨트 → 큰 벨트 → 하역장(첫 화면과 같은 길) ──
BY = MY + 24
CX = 720
for x in range(MX + 80, CX, 16):
    tile(2, 2, x, BY)
for y in range(BY, BIG, 16):
    tile(4, 4, CX, y)
for x in range(8, W - 8, 16):
    tile(2, 2, x, BIG)
for k, (wd, ramp) in enumerate([(7, R["up"]), (11, R["crate"]), (5, R["down"]), (9, R["up"]), (7, R["crate"])]):
    x = MX + 96 + k * 52
    rect(x, BY + 3, wd, 9, INK); rect(x + 1, BY + 4, wd - 2, 3, ramp[-1]); rect(x + 1, BY + 7, wd - 2, 4, ramp[-2])
for x in (120, 400, 610):
    box7(x, BIG + 4, R["crate"])
plate(14, BIG - 15, 54, "← 하역장")

# ── 내 체결만 갈래 → 내 더미(크게): 원금 = 2층, 위 센서 ──
BX = 560
PX0, PB = BX - 21, BIG - 26
for y in range(BY + 16, PB - 22, 16):
    tile(4, 4, BX, y)
rect(BX + 3, BY + 20, 10, 9, INK); rect(BX + 4, BY + 21, 8, 3, R["gold"][2]); rect(BX + 4, BY + 24, 8, 4, R["crate"][2])
rect(PX0 + 2, PB + 2, 58, 6, R["floor"][0])
rect(PX0, PB, 58, 6, INK); rect(PX0 + 1, PB + 1, 56, 2, R["crate"][2]); rect(PX0 + 1, PB + 3, 56, 2, R["crate"][1])
n = round(6 * (1 - 0.031))
for k in range(n):
    c, l = k % 3, k // 3
    x, y = PX0 + 3 + c * 17, PB - 15 - l * 11
    rect(x, y, 17, 15, INK); rect(x + 1, y + 1, 15, 4, R["crate"][3]); rect(x + 1, y + 5, 15, 9, R["crate"][2]); rect(x + 8, y + 5, 2, 9, R["crate"][1])
oy = PB - 15 - 11 - 1
rect(PX0 - 4, oy, 66, 1, R["brass"][3]); text(PX0 + 64, oy - 5, "원금", "#24402e")
mx = PX0 - 10
rect(mx, PB - 66, 3, 72, INK); rect(mx + 1, PB - 65, 1, 70, R["steel"][4])
sy = PB - 15 - 3 * 11 - 6
solid(mx - 3, sy, 9, 2, 4, R["steel"]); rect(mx, sy + 2, 3, 2, R["gold"][2])
text(mx + 8, sy - 1, "+40%", "#24402e")

# ── 주문 데스크 — 사기 · 팔기 손잡이(→ 확인표 두 걸음), 선반 앞 ──
OX, OY = 96, FY1 - 74
solid(OX, OY, 112, 8, 16, R["wood"], R["floor"][0])
for k, (ramp, s) in enumerate([(R["up"], "사기"), (R["down"], "팔기")]):
    x = OX + 16 + k * 56
    rect(x + 5, OY - 10, 3, 14, INK); rect(x + 6, OY - 9, 1, 12, R["steel"][4])
    d.ellipse((x + 1, OY - 18, x + 11, OY - 8), fill=INK); d.ellipse((x + 2, OY - 17, x + 10, OY - 9), fill=ramp[1]); rect(x + 4, OY - 15, 2, 2, ramp[2])
    text(x + 16, OY + 10, s, R["paper"][2])

# ── 작업자(사람이 일하는 공장) ──
worker("orange_carry", RX0 + 3 * CW + 8, RBASE + 20)
worker("yellow_idle", MX + 84, MY + 4)
worker("green_idle", CX - 24, BY + 40)
worker("white_idle", PX0 + 62, PB - 14)
worker("orange_idle", OX + 116, OY + 4)

# ════════════ 아래 — 기록 서랍장(하루 단위, 꼬리표로 연다) ════════════
bottom_wall(0, FY1, W)
DY = FY1 + 8
floor(0, DY, W, H, R["wood"])
tabs = ["손님 기록", "외국인 칸", "로봇팔", "빌린 상자", "외상 장부", "대여 창고"]
solid(16, DY + 6, 6 * 76 + 8, 6, 18, R["steel"], R["wood"][0])
for k, t in enumerate(tabs):
    x = 22 + k * 76
    on = k == 0
    rect(x, DY + 12, 70, 11, INK); rect(x + 1, DY + 13, 68, 9, R["paper"][2] if on else R["paper"][0])
    text(x + 35 - tw(t) // 2, DY + 13, t, INK if on else "#5a4a32")
# 연 서랍의 종이 — 날짜 도장, 숫자는 말로(하루 단위)
PX, PY = 22, DY + 34
rect(PX + 2, PY + 2, 456, 36, R["wood"][0])
rect(PX, PY, 456, 36, INK); rect(PX + 1, PY + 1, 454, 34, R["paper"][2])
for k, (who, v) in enumerate([("개인", -42), ("외국인", 61), ("기관", -19), ("기타법인", 3)]):
    x = PX + 8 + k * 96
    text(x, PY + 4, who, "#6b5a40")
    text(x, PY + 18, f"{v:+d}만 주", R["up"][1] if v > 0 else R["down"][1], F9)
text(PX + 400, PY + 4, "12/16", R["up"][1], F9)
text(PX + 400, PY + 19, "하루 기록", "#6b5a40")

save("mock-line")
