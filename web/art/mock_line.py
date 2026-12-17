"""라인 상세 목업 4판(2026-12-17) — 첫 화면에서 라인을 누르면: 공장을 그 자리에서 2배로 당기고, 오른쪽에 정보 창.

    .venv/Scripts/python web/art/mock_line.py   → screenshots/mock-line.png (+ mock-line-gray.png)

2판(판 무리 계기판)·3판(새 장면으로 다시 그린 라인)은 둘 다 "다시". 둘 다 첫 화면과 다른 장소를 새로 만들었다.
공장·경영 게임의 흔한 답은 장면을 바꾸지 않는 것 — 누른 자리로 카메라를 당기고(같은 그림, 정수 배율),
자세한 것은 옆 정보 창(DOM 자리, 9칸 픽셀 틀)에 모은다. 그림은 mock_floor.py 를 그대로 잘라 쓴다(두 벌 없음).
종목·숫자는 지어낸 예시다.
"""
import random

from PIL import Image

import mockkit as K
import mock_floor as MF  # 첫 화면 그림(만들면서 screenshots/mock-floor.png 도 같은 것으로 다시 쓴다)

WORLD = MF.img.copy()
from mockkit import *  # noqa: E402,F401,F403

img, d = K.start(768, 416)
W, H = K.W, K.H
F11 = K.ImageFont.truetype(str(K.GAL / "Galmuri11.ttf"), 12)
DIM = "#9a8fa6"

# ════════════ 맨 위 띠 — 첫 화면 띠 그대로 ════════════
img.alpha_composite(WORLD.crop((0, 0, W, 24)), (0, 0))

# ════════════ 왼쪽 — 공장을 2배로 당긴 것(누른 라인이 가운데쯤) ════════════
CX0, CY0, CWD, CHT = 0, 26, 192, 195          # 첫 화면 좌표(1배)
zoom = WORLD.crop((CX0, CY0, CX0 + CWD, CY0 + CHT)).resize((CWD * 2, CHT * 2), Image.NEAREST)
img.alpha_composite(zoom, (0, 24))
# 고른 라인 — 금색 모서리 꺾쇠(픽셀 두 줄), 첫 화면 라인 자리(16,128)~(132,176)
sx0, sy0 = (16 - CX0) * 2 - 6, 24 + (128 - CY0) * 2 - 6
sx1, sy1 = (132 - CX0) * 2 + 6, 24 + (176 - CY0) * 2 + 4
for (x, y, dx, dy) in [(sx0, sy0, 1, 1), (sx1, sy0, -1, 1), (sx0, sy1, 1, -1), (sx1, sy1, -1, -1)]:
    for t in range(12):
        rect(x + dx * t - (1 if dx < 0 else 0), y - (1 if dy < 0 else 0), 1, 2, INK)
    rect(min(x, x + dx * 11), y if dy > 0 else y - 2, 12, 2, R["gold"][2])
    rect(x if dx > 0 else x - 2, min(y, y + dy * 11), 2, 12, R["gold"][2])

# ════════════ 오른쪽 — 정보 창(9칸 픽셀 틀: 먹 테 + 밝은 안쪽 테, 모서리 한 칸 깎음) ════════════
PX0, PY0, PX1, PY1 = 388, 28, 764, 412


def frame(x0, y0, x1, y1, fill):
    rect(x0 + 1, y0, x1 - x0 - 2, y1 - y0, INK); rect(x0, y0 + 1, x1 - x0, y1 - y0 - 2, INK)
    rect(x0 + 1, y0 + 1, x1 - x0 - 2, y1 - y0 - 2, R["steel"][1])
    rect(x0 + 2, y0 + 2, x1 - x0 - 4, y1 - y0 - 4, fill)
    rect(x0 + 2, y0 + 2, x1 - x0 - 4, 1, R["steel"][2]); rect(x0 + 2, y0 + 2, 1, y1 - y0 - 4, R["steel"][2])   # 왼쪽·위 밝은 테 한 칸
    rect(x0 + 3, y1 - 4, x1 - x0 - 5, 2, R["hud"][0])                                                         # 아래 그늘 띠 두 칸


rect(PX0 + 3, PY0 + 3, PX1 - PX0, PY1 - PY0, R["hud"][0])        # 그림자 한 색
frame(PX0, PY0, PX1, PY1, R["hud"][1])
X = PX0 + 10
frame3(PX1 - 20, PY0 + 6, 13, 13, R["hud"][0]); pxX(PX1 - 17, PY0 + 9, R["paper"][1])   # 닫기 — 13칸 단추 가운데 7×7(사방 3칸)


def rule(y):
    rect(PX0 + 6, y, PX1 - PX0 - 12, 1, R["hud"][0])


# 머리 — 로고 · 이름 · 시장/업종, 오른쪽 현재가
K.logo(None, X, PY0 + 8, "가")
text(X + 18, PY0 + 5, "가나전자", R["paper"][2], F11)
text(X + 18, PY0 + 21, "KOSPI · 반도체 · 정규장", DIM)
text(PX1 - 34 - tw("72,400", F11), PY0 + 5, "72,400", R["up"][2], F11)
text(PX1 - 34 - tw("+1.8% 오늘"), PY0 + 21, "+1.8% 오늘", R["up"][2])
rule(PY0 + 34)

# 숫자 넷(토스 낱말 그대로) — 이름은 흐리게, 값은 밝게, 손익만 색
y = PY0 + 40
for k, (lab, val, c) in enumerate([("평가금액", "₩41.0만", R["paper"][2]), ("손익", "-3.1% · -₩1.3만", R["down"][2]),
                                   ("수량", "57주", R["paper"][2]), ("매수 평균가", "74,700", R["paper"][2])]):
    x = X + (k % 2) * 184
    yy = y + (k // 2) * 16
    text(x, yy, lab, DIM); text(x + 62, yy - 1, val, c, F9)
rule(PY0 + 74)

# 생산 일지(일봉 30) — 오른쪽 가격 축 · 눈금 · 현재가/평단 꼬리표 · 거래량 · 날짜
y = PY0 + 80
text(X, y, "생산 일지", R["paper"][1])
for k, t in enumerate(["1분", "일", "주"]):
    x = X + 60 + k * 24
    on = t == "일"
    frame3(x, y - 1, 21, 11, R["paper"][2] if on else R["steel"][1])
    text(x + 4, y, t, INK if on else R["steel"][4])
text(PX1 - 14 - tw("30개 · 보기 설정"), y, "30개 · 보기 설정", DIM)
GRID = "#2a3550"
gx0, gy0, gw, gh = X, y + 13, PX1 - PX0 - 20, 82
frame3(gx0, gy0, gw, gh, R["screen"][1])
AX = gx0 + gw - 46                                   # 가격 축 시작
rect(AX, gy0 + 1, 1, gh - 2, GRID)
rr = random.Random(5)
price, bars = 66000.0, []
for _ in range(40):
    o = price; c = o * (1 + rr.gauss(0.003, 0.018)); hi = max(o, c) * (1 + abs(rr.gauss(0, 0.007))); lo = min(o, c) * (1 - abs(rr.gauss(0, 0.007)))
    bars.append((o, hi, lo, c, rr.uniform(0.2, 1))); price = c
bars = bars[-30:]
kf = 72400 / bars[-1][3]
bars = [(o * kf, h_ * kf, l * kf, c * kf, v) for o, h_, l, c, v in bars]
o_, h_, l_, c_, v_ = bars[-1]
P0 = 72400 / 1.018                                                                       # 어제 종가 — 오늘 +1.8% 가 머리 숫자와 같은 말이 되게
o2, h2, l2, c2, v2 = bars[-2]
bars[-2] = (o2, max(h2, o2, P0), min(l2, o2, P0), P0, v2)
bars[-1] = (P0, 72700, P0 - 300, 72400, v_)
lo_all, hi_all = min(b[2] for b in bars), max(max(b[1] for b in bars), 74700)
pt, pb = gy0 + 6, gy0 + 60                           # 가격 칸
vt, vb = gy0 + 65, gy0 + gh - 3                      # 거래량 칸
rect(gx0 + 1, vt - 2, AX - gx0 - 1, 1, GRID)


def Y(v):
    return round(pb - (v - lo_all) / (hi_all - lo_all) * (pb - pt))


step = 5000
lv = int(lo_all // step + 1) * step
while lv < hi_all:
    yy = Y(lv)
    for x in range(gx0 + 2, AX, 4):
        rect(x, yy, 2, 1, GRID)
    if min(abs(yy - Y(74700)), abs(yy - Y(72400))) > 9:
        text(AX + 4, yy - 4, f"{lv:,}", DIM)
    lv += step
for i, (o, hi, lo, c, v) in enumerate(bars):
    x = gx0 + 6 + i * 10
    ramp = R["up"] if c >= o else R["down"]
    rect(x + 3, Y(hi), 1, Y(lo) - Y(hi) + 1, ramp[1])                       # 심지 — 몸통과 같은 색
    top = min(Y(o), Y(c)); bot = max(Y(o), Y(c), top + 1)
    rect(x, top, 7, bot - top + 1, ramp[1]); rect(x, top, 1, bot - top + 1, ramp[2])   # 몸통 + 왼쪽 밝은 줄
    vh = max(1, round(v * (vb - vt)))
    rect(x, vb - vh, 7, vh, ramp[0])


def tag(yv, s, fill, ink):
    yy = Y(yv)
    w = tw(s) + 6
    frame3(AX + 1, yy - 5, w, 11, fill)
    rect(AX - 1, yy - 1, 2, 3, INK); rect(AX, yy, 1, 1, fill)
    text(AX + 4, yy - 4, s, ink)


ay = Y(74700)
for x in range(gx0 + 2, AX - 1, 3):
    rect(x, ay, 2, 1, R["gold"][2])
cy = Y(72400)
for x in range(gx0 + 6 + 29 * 10 + 8, AX - 1, 2):
    rect(x, cy, 1, 1, R["up"][2])
tag(74700, "평단", R["gold"][2], INK)
tag(72400, "72,400", R["up"][1], R["paper"][2])
days, dd = [], 17
import datetime as _dt
t = _dt.date(2026, 12, 17)
while len(days) < 30:
    if t.weekday() < 5:
        days.append(t)
    t -= _dt.timedelta(days=1)
days = days[::-1]
for i in (0, 10, 20, 29):
    s = f"{days[i].month}/{days[i].day}"
    text(min(gx0 + 6 + i * 10 + 3 - tw(s) // 2, AX - tw(s) - 2), gy0 + gh + 2, s, DIM)
rule(PY0 + 188)

# 호가 선반 — 가격 층마다 상자 탑(높이 = 잔량), 왼쪽 사려는 쪽 · 오른쪽 팔려는 쪽, 금색 = 내 주문
y = PY0 + 194
text(X, y, "호가 선반", R["paper"][1]); text(X + 56, y, "높이 = 잔량 · 금색 = 내 주문", DIM)
LAD = [(71900, 2, "b"), (72000, 9, "b"), (72100, 5, "b"), (72200, 3, "b"), (72300, 7, "b"),
       (72400, 4, "a"), (72500, 5, "a"), (72600, 2, "a"), (72700, 6, "a"), (72800, 3, "a")]
CW_ = 36
base = y + 60
rect(X, base, CW_ * 10, 3, INK); rect(X, base, CW_ * 10, 1, R["steel"][3])
for i, (pr, n, side) in enumerate(LAD):
    x = X + i * CW_ + 11
    ramp = R["up"] if side == "b" else R["down"]
    for k in range(n):
        rr_ = R["gold"] if (pr == 72100 and k == n - 1) else ramp
        yy = base - 8 - k * 5
        rect(x, yy, 14, 7, INK); rect(x + 1, yy + 1, 12, 2, rr_[-1]); rect(x + 1, yy + 3, 12, 3, rr_[-2])
    s = f"{pr:,}"
    text(X + i * CW_ + 18 - tw(s) // 2, base + 5, s, ramp[2])
for yy in range(y + 14, base, 4):
    rect(X + 5 * CW_ - 1, yy, 2, 2, R["brass"][2])
rule(PY0 + 268)

# 표지 — 부르는 신호는 경고 하나만 노랑, 나머지는 흐린 칩
y = PY0 + 273


def chip(x, s, warn=False):
    w = tw(s) + 10
    frame3(x, y, w, 13, R["gold"][2] if warn else R["hud"][0])
    text(x + 5, y + 2, s, INK if warn else R["paper"][1])
    return x + w + 4


x = chip(X, "단기과열 ~12/20", True)
x = chip(x, "공문 · 무상증자 12/03")
x = chip(x, "VI 없음")
y = PY0 + 289
chip(X, "상한 94,100 · 하한 50,700")
rule(PY0 + 306)

# 사기 · 팔기 — 3/4 단추(윗면 4 : 앞면 8 은 너무 얇아 6:12), 누르면 확인표 두 걸음
y = PY0 + 311
bw = (PX1 - PX0 - 28) // 2
for k, (ramp, s) in enumerate([(R["up"], "사기"), (R["down"], "팔기")]):
    x = X + k * (bw + 8)
    solid(x, y, bw, 6, 14, ramp, R["hud"][0])
    text(x + bw // 2 - tw(s, F9) // 2, y + 7, s, R["paper"][2], F9)
text(X, y + 24, "누르면 확인표 → 한 번 더 눌러야 토스로 나갑니다", DIM)
rule(PY0 + 347)

# 하루 기록(접힘) — 꼬리표만, 날짜 함께
y = PY0 + 352
for k, t in enumerate(["손님 기록", "외국인 칸", "빌린 상자", "외상 장부", "더 보기"]):
    x = X + k * 72
    frame3(x, y, 68, 12, R["hud"][0])
    text(x + 34 - tw(t) // 2, y + 2, t, R["paper"][1])
text(X, y + 16, "12/16 하루 기록 · 개인 -42만 · 외국인 +61만 · 기관 -19만 주", DIM)

save("mock-line")
