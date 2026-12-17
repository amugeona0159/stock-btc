"""라인 상세 목업 2판(2026-12-17) — 첫 화면(mock_floor.py)에서 라인 하나를 누르면. docs/RESEARCH-DESIGN.md 2장 규칙(mockkit 한 벌).

    .venv/Scripts/python web/art/mock_line.py   → screenshots/mock-line.png (+ mock-line-gray.png)

흐름 하나: 호가 선반(가격 층마다 상자 = 잔량, 금색 = 내 주문) → 기계(현재가) → 체결 벨트 → 하역장 / 내 체결만 갈래로 내 더미.
깊이: 맨 위 띠 = 이 종목의 내 돈 · 위 벽 = 차트와 종목 판들 · 바닥 = 지금 움직이는 것 · 아래 서랍 = 하루 기록(꼬리표로 연다).
부르는 신호는 경고판·VI 등·내 주문 셋뿐. 종목·숫자는 지어낸 예시다.
"""
import random

import mockkit as K
from mockkit import *  # noqa: F401,F403

img, d = K.start(768, 416)
W, H = K.W, K.H

# ════════════ 맨 위 띠 — 이 종목의 내 돈(DOM 자리) ════════════
rect(0, 0, W, 24, R["hud"][0]); rect(0, 23, W, 1, INK)
text(10, 7, "← 공장", R["paper"][1])
text(70, 6, "가나전자", R["paper"][2], F9); text(126, 7, "57주", R["paper"][0])
text(170, 6, "₩41.0만", R["paper"][2], F9); text(222, 7, "-3.1%", R["down"][2])
text(290, 7, "평단 74,700 · 판매 가능 57", R["paper"][0])
text(640, 7, "12/17 14:02", R["paper"][1])
tile(6, 9, W - 26, 4)

# ════════════ 위 벽 — 차트(생산 일지판) + 종목 판 무리 ════════════
TOP, FACE = 24, 96
back_wall(0, TOP, W, FACE)
FY0 = TOP + 8 + FACE
# 일지판: 놋쇠 테 + 어두운 판, 기간 꼬리표
cx0, cy0, cw, ch = 16, TOP + 12, 464, 88
rect(cx0 + 2, cy0 + 2, cw, ch, R["brick"][0])
rect(cx0, cy0, cw, ch, INK); rect(cx0 + 1, cy0 + 1, cw - 2, ch - 2, R["brass"][2]); rect(cx0 + 1, cy0 + 1, cw - 2, 1, R["brass"][3])
rect(cx0 + 3, cy0 + 3, cw - 6, ch - 6, INK); rect(cx0 + 4, cy0 + 4, cw - 8, ch - 8, R["screen"][1])
text(cx0 + 8, cy0 + 6, "생산 일지", R["steel"][3])
for k, t in enumerate(["1분", "일", "주"]):
    x = cx0 + 64 + k * 28
    on = t == "일"
    rect(x, cy0 + 5, 24, 11, INK); rect(x + 1, cy0 + 6, 22, 9, R["paper"][2] if on else R["steel"][1])
    text(x + 6, cy0 + 6, t, INK if on else R["steel"][4])
text(cx0 + cw - 70, cy0 + 6, "30개 · 보기 설정", R["steel"][3])
rr = random.Random(5)
price, bars = 66000.0, []
for _ in range(40):
    o = price; c = o * (1 + rr.gauss(0.003, 0.018)); hi = max(o, c) * (1 + abs(rr.gauss(0, 0.007))); lo = min(o, c) * (1 - abs(rr.gauss(0, 0.007)))
    bars.append((o, hi, lo, c, rr.uniform(0.25, 1))); price = c
bars = bars[-30:]
kf = 72400 / bars[-1][3]
bars = [(o * kf, h_ * kf, l * kf, c * kf, v) for o, h_, l, c, v in bars]
lo_all, hi_all = min(b[2] for b in bars), max(b[1] for b in bars)
py0, py1 = cy0 + 22, cy0 + 66


def Y(v):
    return int(py1 - (v - lo_all) / (hi_all - lo_all) * (py1 - py0))


for i, (o, hi, lo, c, v) in enumerate(bars):
    x = cx0 + 12 + i * 15
    ramp = R["up"] if c >= o else R["down"]
    rect(x + 4, Y(hi), 1, Y(lo) - Y(hi) + 1, R["steel"][2])                     # 크레인 줄(고가~저가)
    top, bot = min(Y(o), Y(c)), max(max(Y(o), Y(c)) + 1, min(Y(o), Y(c)) + 3)
    for yy in range(top, bot, 3):                                              # 상자 탑(시가~종가)
        rect(x, yy, 9, 2, ramp[1]); rect(x, yy + 2, 9, 1, ramp[0])
    vh = int(v * 12)
    rect(x + 1, cy0 + ch - 6 - vh, 7, vh, R["steel"][1])                        # 그날 트럭 수
ay = Y(74700)
for x in range(cx0 + 6, cx0 + cw - 6, 3):
    rect(x, ay, 2, 1, R["gold"][2])
text(cx0 + cw - 40, ay - 10, "내 평단", R["gold"][2])

# 판 무리(오른쪽 벽): 종목 명판 · 문 · 업종 명찰 · 공문 · 경고판(부르는 신호)
PX = 496
plate(PX, TOP + 12, 132, "가나전자 · KOSPI · 1975")
plate(PX, TOP + 28, 132, "KRX 정문 · NXT 옆문 열림")
plate(PX, TOP + 44, 132, "반도체 · 오늘 +1.2%", R["up"][1])
plate(PX, TOP + 60, 132, "이웃 → SK하이닉스 · 한미반도체")
plate(PX, TOP + 76, 132, "공문 · 무상증자 12/03")
plate(PX, TOP + 92, 132, "시총 순위 14위")
# 경고판(부르는 신호) — 노란 삼각 + 기간
wx = 652
d.polygon([(wx + 16, TOP + 14), (wx + 32, TOP + 42), (wx, TOP + 42)], fill=INK)
d.polygon([(wx + 16, TOP + 17), (wx + 29, TOP + 40), (wx + 3, TOP + 40)], fill=R["gold"][2])
rect(wx + 15, TOP + 25, 2, 8, INK); rect(wx + 15, TOP + 35, 2, 2, INK)
plate(wx - 4, TOP + 48, 64, "단기과열")
plate(wx - 4, TOP + 64, 64, "~12/20")

# ════════════ 바닥 ════════════
FY1 = 344
floor(0, FY0, W, FY1, R["floor"])

# 호가 선반 — 가격 층(16) 열, 위 팔려는 쪽 · 아래 사려는 쪽, 상자 12×10(윗면 3 : 앞면 6)
SX, SY = 16, FY0 + 16
ASK = [(72800, 3), (72700, 6), (72600, 2), (72500, 5), (72400, 4)]
BID = [(72300, 7), (72200, 3), (72100, 5), (72000, 9), (71900, 2)]
SW = 192
rect(SX + 2, SY + 2, SW, 10 * 16 + 8, R["floor"][0])
rect(SX, SY, SW, 10 * 16 + 8, INK); rect(SX + 1, SY + 1, SW - 2, 10 * 16 + 6, R["steel"][1])


def crate(x, y, ramp):
    rect(x, y, 12, 10, INK); rect(x + 1, y + 1, 10, 3, ramp[-1]); rect(x + 1, y + 4, 10, 5, ramp[-2]); rect(x + 5, y + 4, 2, 5, ramp[0])


for i in range(10):
    pr, n = (ASK + BID)[i]
    ask = i < 5
    y = SY + 2 + i * 16 + (0 if ask else 8)
    rect(SX + 1, y + 13, SW - 2, 2, R["steel"][3]); rect(SX + 1, y + 15, SW - 2, 1, INK)     # 선반 판
    rect(SX + 4, y + 1, 42, 12, INK); rect(SX + 5, y + 2, 40, 10, R["paper"][2])
    text(SX + 8, y + 3, f"{pr:,}", R["down"][1] if ask else R["up"][1])
    for k in range(n):
        mine = (not ask) and pr == 72100 and k == n - 1
        crate(SX + 50 + k * 14, y + 3, R["gold"] if mine else (R["down"] if ask else R["up"]))
gy = SY + 2 + 5 * 16
rect(SX + 1, gy, SW - 2, 8, R["screen"][1])
for x in range(SX + 4, SX + SW - 4, 6):
    rect(x, gy + 3, 3, 2, R["brass"][2])
plate(SX + 4, SY - 14, 128, "호가 선반 · 위 팔림 / 아래 삼")
plate(SX, SY + 10 * 16 + 12, 96, "금색 = 내 매수", R["gold"][0])

# 기계(64 — 윗면 16 : 앞면 32) — 앞면 LED 현재가 · 상하한 · VI 등(부르는 신호)
MX, MY = 232, FY0 + 56
rect(SX + SW, gy, MX - SX - SW, 8, R["steel"][2]); rect(SX + SW, gy, MX - SX - SW, 1, R["steel"][4])   # 미끄럼판
solid(MX, MY, 88, 16, 32, R["steel"], R["floor"][0])
solid(MX + 8, MY - 8, 24, 4, 8, R["steel"])
solid(MX + 60, MY - 6, 16, 4, 8, R["steel"])
logo(None, MX + 38, MY + 2, "가")
rect(MX + 6, MY + 18, 76, 26, INK); rect(MX + 7, MY + 19, 74, 24, R["screen"][0])
text(MX + 10, MY + 19, "72,400", "#ff5a3c", F9)
text(MX + 10, MY + 32, "+1.8%  15:59", "#ff5a3c")
d.ellipse((MX + 70, MY + 33, MX + 78, MY + 41), fill=INK); d.ellipse((MX + 71, MY + 34, MX + 77, MY + 40), fill="#57e06a")
plate(MX, MY + 52, 88, "상한 94,100")
plate(MX, MY + 66, 88, "하한 50,700")
worker("yellow_idle", MX + 92, MY + 30)

# 체결 벨트 → 동쪽 하역장(벽 문) · 상자 크기 = 수량
BY = MY + 20
for x in range(MX + 88, 704, 16):
    tile(2, 2, x, BY)
for k, (wd, ramp) in enumerate([(7, R["up"]), (11, R["crate"]), (5, R["down"]), (9, R["up"])]):
    x = MX + 100 + k * 64
    rect(x, BY + 3, wd, 8, INK); rect(x + 1, BY + 4, wd - 2, 2, ramp[-1]); rect(x + 1, BY + 6, wd - 2, 4, ramp[-2])
rect(704, BY - 12, 64, 40, R["steel"][0])
for y in range(BY - 10, BY + 26, 4):
    rect(708, y, 56, 2, R["steel"][1])
plate(708, BY + 30, 50, "하역장")
plate(MX + 100, BY - 16, 140, "체결 → 하역장 · 크기 = 수량")

# 최근 체결(영수증 — 판 무리 종이)
RX, RY = MX + 100, BY + 26
rect(RX + 2, RY + 2, 112, 52, R["floor"][0])
rect(RX, RY, 112, 52, INK); rect(RX + 1, RY + 1, 110, 50, R["paper"][2])
text(RX + 4, RY + 1, "최근 체결")
for k, (t_, pr, q, up) in enumerate([("15:59:58", "72,400", "12", True), ("15:59:51", "72,300", "40", False), ("15:59:44", "72,400", "7", True), ("15:59:30", "72,400", "105", True)]):
    yy = RY + 11 + k * 10
    text(RX + 4, yy, t_, "#6b5a40"); text(RX + 52, yy, pr, R["up"][1] if up else R["down"][1]); text(RX + 92, yy, q)

# 사기 · 팔기 손잡이(→ 확인표 두 걸음) — 받침 윗면 8 : 앞면 16
OX, OY = 236, FY1 - 48
solid(OX, OY, 80, 8, 16, R["steel"], R["floor"][0])
for k, ramp in enumerate([R["up"], R["down"]]):
    x = OX + 14 + k * 40
    rect(x + 5, OY - 12, 3, 16, INK); rect(x + 6, OY - 11, 1, 14, R["steel"][4])
    d.ellipse((x + 1, OY - 20, x + 11, OY - 10), fill=INK); d.ellipse((x + 2, OY - 19, x + 10, OY - 11), fill=ramp[1]); rect(x + 4, OY - 17, 2, 2, ramp[2])
text(OX + 10, OY + 11, "사기", R["paper"][2]); text(OX + 50, OY + 11, "팔기", R["paper"][2])
plate(OX, OY + 28, 80, "→ 확인표")

# 내 체결 갈래 → 내 더미(오른쪽)
for y in range(BY + 16, FY1 - 32, 16):
    tile(4, 4, 576, y)
rect(579, BY + 34, 9, 8, INK); rect(580, BY + 35, 7, 2, R["gold"][2]); rect(580, BY + 37, 7, 4, R["crate"][2])
# 더미 — 3열 × 4층, 상자 16×15(윗면 5 : 앞면 10), 원금 = 2층
PX0, PY0 = 616, FY1 - 20
rect(PX0 + 2, PY0 + 2, 56, 6, R["floor"][0])
rect(PX0, PY0, 56, 6, INK); rect(PX0 + 1, PY0 + 1, 54, 2, R["crate"][2]); rect(PX0 + 1, PY0 + 3, 54, 2, R["crate"][1])
n = round(6 * (1 - 0.031))
for k in range(12):
    c, l = k % 3, k // 3
    x, y = PX0 + 3 + c * 17, PY0 - 15 - l * 11
    if k < n:
        rect(x, y, 16, 15, INK); rect(x + 1, y + 1, 14, 4, R["crate"][3]); rect(x + 1, y + 5, 14, 9, R["crate"][2]); rect(x + 7, y + 5, 2, 9, R["crate"][1])
    else:
        for xx in range(x, x + 16, 3):
            rect(xx, y + 14, 2, 1, R["floor"][1])
oy = PY0 - 15 - 11 + 15 - 15 - 1
mx = PX0 - 14
rect(mx, PY0 - 64, 3, 70, INK); rect(mx + 1, PY0 - 63, 1, 68, R["steel"][4])
for k in range(0, 60, 11):
    rect(mx + 3, PY0 - k, 2, 1, INK)
oy = PY0 - 15 - 11 - 1
rect(mx - 2, oy, 78, 2, R["brass"][3]); plate(PX0 + 60, oy - 6, 34, "원금")
sy = PY0 - 15 - 3 * 11 - 4
solid(mx - 4, sy - 6, 10, 2, 4, R["steel"]); rect(mx - 1, sy - 3, 3, 2, R["gold"][2])
plate(mx - 2, sy - 22, 82, "센서 +40% 감시")
worker("white_idle", PX0 + 60, PY0 - 18)
plate(mx - 2, sy - 38, 82, "내 창고 · 57주")

# ════════════ 아래 서랍 — 하루 기록(꼬리표로 연다, 날짜 도장, 움직이지 않음) ════════════
bottom_wall(0, FY1, W)
DY = FY1 + 8
floor(0, DY, W, H, R["wood"])
for y in range(DY, H, 8):
    rect(0, y + 7, W, 1, R["wood"][1])
tabs = ["손님 기록", "외국인 칸", "로봇팔", "빌린 상자", "외상 장부", "대여 창고"]
for k, t in enumerate(tabs):
    x = 8 + k * 74
    on = k == 0
    rect(x, DY + 4, 70, 12, INK); rect(x + 1, DY + 5, 68, 10, R["paper"][2] if on else R["paper"][0])
    text(x + 6, DY + 6, t, INK if on else "#5a4a32")
text(8 + 6 * 74 + 6, DY + 6, "12/16 기준 · 하루 단위", R["paper"][1])
rect(8, DY + 18, 440, 44, INK); rect(9, DY + 19, 438, 42, R["paper"][2])
for k, (who, v) in enumerate([("개인", -42), ("외국인", 61), ("기관", -19), ("기타법인", 3)]):
    x = 16 + k * 104
    text(x, DY + 22, who)
    s = f"{v:+d}만 주"
    text(x, DY + 34, s, R["up"][1] if v > 0 else R["down"][1])
    hgt = max(2, abs(v) // 4)
    ramp = R["up"] if v > 0 else R["down"]
    rect(x + 60, DY + 56 - hgt, 12, hgt, INK); rect(x + 61, DY + 57 - hgt, 10, hgt - 1, ramp[1])
d.ellipse((410, DY + 24, 440, DY + 54), outline=R["up"][1])
text(415, DY + 34, "12/16", R["up"][1])

save("mock-line")
