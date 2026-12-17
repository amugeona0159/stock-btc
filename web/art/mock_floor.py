"""첫 화면 목업 4판(2026-12-17) — docs/RESEARCH-DESIGN.md 2장 규칙으로 처음부터 다시.

    .venv/Scripts/python web/art/mock_floor.py   → screenshots/mock-floor.png (+ mock-floor-gray.png 흑백 확인용)

규칙 요약: 격자 16 · 윗면:앞면 = 1:2 하나 · 빛 왼쪽 위, 그림자 오른쪽 아래 2px 한 색 · 외곽선 1px 먹색 · 외톨이 점 없음 ·
색은 줄기로(어두운 단 차갑게) · 위 벽만 앞면 · 밤은 줄기를 바꿔서 · 돈은 맨 위 띠 · 흐름(라인 → 모음 → 큰 벨트 → 하역장)이 보인다.
뜻 없는 소품(사장·담당 책상·시계·화분)은 없다. 종목·숫자는 지어낸 예시다(주인 보유를 쓰지 않는다).
"""
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).parent
ROOT = HERE.parents[1]
GAL = ROOT / "web/node_modules/galmuri/dist"
F7 = ImageFont.truetype(str(ROOT / "server/marketlens/factory/fonts/Galmuri7.ttf"), 8)
F9 = ImageFont.truetype(str(GAL / "Galmuri9.ttf"), 10)
KEN = Image.open(HERE / "kenney" / "tiny-factory.png").convert("RGBA")
SHEETS = json.loads((ROOT / "web/public/sprites/sprites.json").read_text(encoding="utf-8"))
SHEETS = SHEETS.get("sheets") or SHEETS
LOGO = Image.open(ROOT / "web/public/sprites/p_logo.png").convert("RGBA")
LFR = SHEETS["p_logo"]["frames"]
WORK = Image.open(ROOT / "web/public/sprites/p_worker.png").convert("RGBA")
WFR = SHEETS["p_worker"]["frames"]

W, H, Z = 768, 416, 2
INK = "#2a1e2a"
# 색 줄기(어두움 → 밝음 — 어두운 단은 차갑게, 밝은 단은 따뜻하게)
R = {
    "floor": ["#466b5a", "#5a8566", "#6e9a6c", "#86ad76"],
    "night": ["#2c4150", "#36505c", "#425f66", "#4f6e70"],
    "brick": ["#5e2a33", "#86393a", "#a8513f", "#c4704f"],
    "wood": ["#5c3a33", "#7e5038", "#a06a42", "#c08852"],
    "steel": ["#2c3550", "#405475", "#5f7d9f", "#8aa8c4", "#c3d6e2"],
    "crate": ["#7a4a33", "#a9714a", "#d39d63", "#efc98a"],
    "brass": ["#7a4e26", "#b2802f", "#dcaf48", "#f4d77e"],
    "paper": ["#b9a47e", "#e2d2ab", "#f6edd4"],
    "glass": ["#3f6f7a", "#6fa8b2", "#a9dbe0", "#d6f1f2"],
    "up": ["#7e2633", "#c23f3a", "#ec6e55"],
    "down": ["#26386e", "#3a68b8", "#6c9ee6"],
    "gold": ["#9b6414", "#e3a72a", "#ffd769"],
    "screen": ["#141a26", "#1d2636"],
    "hud": ["#1a1620", "#2a2432"],
}

img = Image.new("RGBA", (W, H), R["hud"][0])
d = ImageDraw.Draw(img)


def rect(x, y, w, h, c):
    if w > 0 and h > 0:
        d.rectangle((x, y, x + w - 1, y + h - 1), fill=c)


def solid(x, y, w, top, front, ramp, shadow=None):
    """3/4 물건 — 윗면(밝은 단) + 앞면(가운데 단), 1px 먹색 외곽선, 그림자는 오른쪽 아래 2px 한 색."""
    if shadow:
        rect(x + 2, y + 2, w, top + front, shadow)
    rect(x, y, w, top + front, INK)
    rect(x + 1, y + 1, w - 2, top - 1, ramp[-1])
    rect(x + 1, y + top, w - 2, front - 1, ramp[-2])
    rect(x + 1, y + top, w - 2, 1, ramp[-3])


def text(x, y, s, c=INK, f=F7):
    d.text((x, y), s, font=f, fill=c)


def tw(s, f=F7):
    return int(d.textlength(s, font=f))


def tile(cx, cy, x, y):
    img.alpha_composite(KEN.crop((cx * 16, cy * 16, cx * 16 + 16, cy * 16 + 16)), (x, y))


def logo(sym, x, y, name):
    if sym in LFR:
        k = LFR.index(sym); img.alpha_composite(LOGO.crop((k * 13, 0, k * 13 + 13, 13)), (x, y))
    else:
        d.ellipse((x, y, x + 12, y + 12), fill=INK); d.ellipse((x + 1, y + 1, x + 11, y + 11), fill=R["steel"][1])
        text(x + 3, y + 2, name[0], R["steel"][4])


def worker(kind, x, y):
    k = WFR.index(kind)
    img.alpha_composite(WORK.crop((k * 16, 0, k * 16 + 16, 16)), (x, y))


def floor(x0, y0, x1, y1, ramp):
    """바닥 타일 16 — 위·왼쪽 밝은 테, 아래·오른쪽 줄눈. 흩뿌린 점 없음."""
    rect(x0, y0, x1 - x0, y1 - y0, ramp[2])
    for y in range(y0, y1, 16):
        for x in range(x0, x1, 16):
            rect(x, y, 15, 1, ramp[3]); rect(x, y, 1, 15, ramp[3])
            rect(x, y + 15, 16, 1, ramp[1]); rect(x + 15, y, 1, 16, ramp[1])


def back_wall(x, y, w, face):
    """위쪽 벽 — 윗면 8 + 앞면(벽돌). 이름판·게시판이 걸리는 자리."""
    rect(x, y, w, 8, INK); rect(x + 1, y + 1, w - 2, 6, R["brick"][3])
    rect(x, y + 8, w, face, R["brick"][2])
    for yy in range(y + 8, y + 8 + face, 6):
        rect(x, yy + 5, w, 1, R["brick"][1])
        off = 0 if ((yy - y) // 6) % 2 else 6
        for xx in range(x + off, x + w, 12):
            rect(xx, yy, 1, 5, R["brick"][1])
    rect(x, y + 8 + face - 2, w, 2, R["brick"][0])


def side_wall(x, y, h):
    rect(x, y, 8, h, INK); rect(x + 1, y, 6, h, R["brick"][3]); rect(x + 6, y, 1, h, R["brick"][2])


def bottom_wall(x, y, w):
    rect(x, y, w, 8, INK); rect(x + 1, y + 1, w - 2, 6, R["brick"][3]); rect(x + 1, y + 6, w - 2, 1, R["brick"][2])


def plate(x, y, w, s, c=INK, paper=2):
    """판 무리(명찰·칸 간판·이름판) — 같은 종이 + 먹색 테."""
    rect(x, y, w, 12, INK); rect(x + 1, y + 1, w - 2, 10, R["paper"][paper]); rect(x + 1, y + 10, w - 2, 1, R["paper"][0])
    text(x + 4, y + 2, s, c)


def arrow(x, y, up):
    if up:
        d.polygon([(x, y + 4), (x + 3, y), (x + 6, y + 4)], fill=R["up"][1])
    else:
        d.polygon([(x, y), (x + 3, y + 4), (x + 6, y)], fill=R["down"][1])


def box7(x, y, ramp):
    rect(x, y, 7, 7, INK); rect(x + 1, y + 1, 5, 2, ramp[-1]); rect(x + 1, y + 3, 5, 3, ramp[-2])


# ════════════ 맨 위 띠 = 돈(방치형 관례, 실제로는 DOM) ════════════
rect(0, 0, W, 24, R["hud"][0]); rect(0, 23, W, 1, INK)
text(10, 7, "국내", R["paper"][1]); text(34, 6, "₩581만", R["paper"][2], F9); text(84, 7, "+1.8%", R["up"][2])
text(140, 7, "미국", R["paper"][1]); text(164, 6, "$2,254", R["paper"][2], F9); text(214, 7, "+14.2%", R["up"][2])
text(290, 7, "매수 가능  ₩42만 · $310", R["paper"][0])
text(640, 7, "12/17 14:02", R["paper"][1])
tile(6, 9, W - 26, 4)

# ════════════ 건물 — 국내동 | 환전 통로 | 미국동 / 사무동 ════════════
TOP = 24
KX1, UX0, UX1 = 456, 480, 768
FY0, FY1 = TOP + 32, 312
floor(8, FY0, KX1, FY1, R["floor"])
floor(UX0 + 8, FY0, UX1 - 8, FY1, R["night"])                     # 미국동 = 장 마감(밤 줄기)
rect(KX1 + 8, TOP, UX0 - KX1 - 8, FY1 - TOP, R["hud"][0])
back_wall(0, TOP, KX1 + 8, 24); back_wall(UX0, TOP, UX1 - UX0, 24)
side_wall(0, FY0, FY1 - FY0); side_wall(UX1 - 8, FY0, FY1 - FY0)
side_wall(KX1, FY0, 64); side_wall(KX1, FY0 + 112, FY1 - FY0 - 112)
side_wall(UX0, FY0, 64); side_wall(UX0, FY0 + 112, FY1 - FY0 - 112)
# 환전 통로 + 요금판(환율)
floor(KX1, FY0 + 64, UX0 + 8, FY0 + 112, R["floor"])
for x in range(KX1 + 2, UX0 + 8, 6):
    rect(x, FY0 + 87, 3, 1, R["brass"][2])
solid(KX1 + 10, FY0 + 92, 12, 4, 8, R["gold"], R["floor"][0])
plate(KX1 + 2, FY0 + 68, 28, "1,398")
arrow(KX1 + 12, FY0 + 82, True)
# 동 이름판(위 벽 앞면) — 장 단계 등 + 지수
for (x, name, lamp, idx, up) in [(16, "국내동 · 정규장", R["gold"][2], "코스피 +0.8%", True), (UX0 + 16, "미국동 · 장 마감", R["steel"][2], "나스닥 -1.1%", False)]:
    plate(x, TOP + 13, 92, name)
    d.ellipse((x + 96, TOP + 14, x + 105, TOP + 23), fill=INK); d.ellipse((x + 97, TOP + 15, x + 104, TOP + 22), fill=lamp)
    plate(x + 110, TOP + 13, 72, idx, c=R["up"][1] if up else R["down"][1])
for x in range(232, KX1 - 8, 56):                                  # 벽 등
    rect(x, TOP + 15, 10, 5, INK); rect(x + 1, TOP + 16, 8, 3, R["brass"][3])

# ════════════ 라인 ════════════
ROW = 48
HATS = ["yellow", "green", "white", "orange"]


def pile(x, y, rate):
    """내 더미 — 3열 × 4층, 상자 7×9(윗면 3 : 앞면 6), 원금 = 2층(6상자). 높이 = 지금 가치 ÷ 산 값."""
    n = max(1, min(12, round(6 * (1 + rate / 100))))
    rect(x, y - 3, 20, 3, INK); rect(x + 1, y - 2, 18, 1, R["crate"][1])
    for k in range(n):
        c, l = k % 3, k // 3
        cx, cy = x + 1 + c * 6, y - 3 - 9 - l * 6
        ramp = R["gold"] if k >= 6 else R["crate"]
        rect(cx, cy, 7, 9, INK); rect(cx + 1, cy + 1, 5, 2, ramp[-1]); rect(cx + 1, cy + 3, 5, 5, ramp[-2])
    rect(x - 2, y - 3 - 2 * 6 - 3, 24, 1, R["brass"][3])            # 원금 높이


def machine(x, y, sym, name, on):
    """기계 32 — 윗면 8 : 앞면 16. 앞면 왼쪽 로고 · 오른쪽 화면(최근 체결가 선), 윗면 가동 등."""
    solid(x, y, 32, 8, 16, R["steel"], (R["floor"] if on else R["night"])[0])
    logo(sym, x + 2, y + 9, name)
    rect(x + 17, y + 11, 13, 9, INK); rect(x + 18, y + 12, 11, 7, R["screen"][1] if on else R["screen"][0])
    if on:
        d.line([(x + 19, y + 17), (x + 22, y + 15), (x + 24, y + 16), (x + 28, y + 13)], fill=R["up"][2])
    rect(x + 3, y + 3, 4, 2, R["gold"][2] if on else R["steel"][1])


def nametag(x, y, name, qty, val, rate, watch=False):
    """명찰 — 위 줄 이름·수량, 아래 줄 평가·손익. 손익만 색."""
    w = 96
    rect(x, y, w, 20, INK); rect(x + 1, y + 1, w - 2, 18, R["paper"][1] if watch else R["paper"][2]); rect(x + 1, y + 19, w - 2, 1, R["paper"][0])
    text(x + 4, y + 1, name)
    if watch:
        text(x + 4, y + 10, "견학 · 관심 목록", "#6b5a40")
        return
    text(x + w - 4 - tw(qty), y + 1, qty, "#6b5a40")
    text(x + 4, y + 10, val)
    s = f"{rate:+.1f}%"
    text(x + w - 4 - tw(s), y + 10, s, R["up"][1] if rate > 0 else R["down"][1])


def line(x, y, name, sym, qty, val, rate, hat, on=True, watch=False):
    """라인 한 줄(높이 48 = 3칸): 명찰 0~20 / 더미 · 기계 20~44 · 벨트 4칸 → 모음 벨트."""
    nametag(x + 20, y, name, qty, val, rate, watch)
    if watch:
        rect(x + 112, y - 6, 1, 14, INK); d.polygon([(x + 113, y - 6), (x + 120, y - 3), (x + 113, y)], fill=R["gold"][2], outline=INK)
    else:
        pile(x, y + 44, rate)
    machine(x + 20, y + 20, sym, name, on)
    for k in range(4):
        tile(2, 2, x + 52 + k * 16, y + 28)
    if on and not watch:
        for k, ramp in enumerate([R["up"], R["crate"], R["down"]][: 1 + hat % 3]):
            box7(x + 58 + k * 20, y + 31, ramp)
    worker(f"{HATS[hat % 4]}_{'idle' if on else 'blink'}", x + 84, y + 34)


def bay(x, y, w, h, name, rate):
    """업종 칸(공통 영역) — 노란 안전선 + 매단 간판(이름 · 섹터 오늘 등락)."""
    c = R["brass"][2]
    for xx in range(x, x + w, 4):
        rect(xx, y, 2, 1, c); rect(xx, y + h - 1, 2, 1, c)
    for yy in range(y, y + h, 4):
        rect(x, yy, 1, 2, c); rect(x + w - 1, yy, 1, 2, c)
    pw = tw(name) + 18
    plate(x + 6, y - 6, pw, name)
    if rate is not None:
        arrow(x + 6 + pw - 11, y - 2, rate > 0)


def column(x, bays, colw, on, hat):
    y = FY0 + 14
    for name, rate, lines in bays:
        h = 6 + ROW * len(lines)
        bay(x - 4, y, colw, h, name, rate)
        for i, ln in enumerate(lines):
            nm, sym, q, v, r = ln[:5]
            line(x, y + 10 + i * ROW, nm, sym, q, v, r, hat, on, watch=len(ln) > 5)
            hat += 1
        y += h + 14
    return y, hat


hat = 0
KCOL, COLW = [16, 160, 304], 136
_, hat = column(KCOL[0], [("반도체", 1.2, [("삼성전자", "005930", "42주", "₩303만", 12.2), ("가나전자", None, "57주", "₩41.0만", -3.1), ("SK하이닉스", "000660", "", "", 0, "w")]),
                          ], COLW, True, hat)
y1 = FY0 + 14 + 6 + ROW * 3 + 14
_, hat = column(KCOL[1], [("자동차", -0.6, [("현대차", "005380", "6주", "₩122만", -14.0)]),
                          ("금융", 0.4, [("KB금융", "105560", "9주", "₩96.5만", 5.0), ("하나금융", "086790", "12주", "₩67.2만", 2.1)])], COLW, True, hat)
_, hat = column(KCOL[2], [("인터넷", -0.3, [("네이버", "035420", "3주", "₩61.5만", -4.4), ("카카오", "035720", "10주", "₩43.0만", -21.0)]),
                          ("화학", -1.8, [("다라화학", None, "21주", "₩18.2만", -9.8)])], COLW, True, hat)
# 매수 대기 = 공사 중인 라인 자리(빈 칸에 철골·바리케이드)
bx, by = KCOL[0], y1
bay(bx - 4, by, COLW, 6 + ROW, "새 라인 · 매수 대기", None)
for k in range(4):
    rect(bx + 20 + k * 24, by + 14, 2, 26, R["steel"][1])
rect(bx + 20, by + 14, 74, 2, R["steel"][1])
for k in range(3):
    rect(bx + 24 + k * 26, by + 40, 14, 6, INK); rect(bx + 25 + k * 26, by + 41, 12, 4, R["paper"][2]); rect(bx + 25 + k * 26, by + 42, 12, 1, R["up"][1])
worker("orange_hup", bx + 50, by + 22)

UCOL = [496, 628]
column(UCOL[0], [("반도체", -1.6, [("엔비디아", "NVDA", "4주", "$812", 28.4), ("AMD", "AMD", "", "", 0, "w")]),
                 ("소프트웨어", -0.9, [("마이크로소프트", "MSFT", "2주", "$402", 7.7)])], 128, False, hat)
column(UCOL[1], [("지수 ETF", -0.7, [("SPY", "SPY", "2주", "$1,040", 4.9), ("QQQ", "QQQ", "", "", 0, "w")])], 128, False, hat + 3)

# ════════════ 모음 벨트(열마다 오른쪽) → 큰 벨트 → 하역장 ════════════
BIG = FY1 - 16
for x in KCOL + UCOL:
    for y in range(FY0 + 16, BIG, 16):
        tile(4, 4, x + 116, y)
for x in range(16, UX1 - 8, 16):
    if KX1 + 8 <= x < UX0:
        continue
    tile(2, 2, x, BIG)
rect(KX1, BIG, UX0 - KX1 + 8, 16, R["steel"][0])                   # 통로 아래로 지나는 벨트 덮개
for x in range(KX1 + 2, UX0 + 8, 4):
    rect(x, BIG + 7, 2, 2, R["steel"][2])
for k, ramp in enumerate([R["up"], R["crate"], R["down"], R["up"], R["crate"]]):
    box7(60 + k * 90, BIG + 3, ramp)

# ════════════ 사무동(아래) — 위 벽 앞면에 거는 것 · 바닥에 놓는 것 ════════════
bottom_wall(0, FY1, W)
OY = FY1 + 8
back_wall(0, OY - 8, W, 16)
OF = OY + 16
floor(0, OF, W, H, R["wood"])
for y in range(OF, H, 8):
    rect(0, y + 7, W, 1, R["wood"][1])
# 하역장(왼쪽) — 큰 벨트가 벽을 지나 내려와 닿는다
rect(0, OY - 8, 64, H - OY + 8, R["steel"][0])
for y in range(OY - 6, H, 4):
    rect(4, y, 56, 2, R["steel"][1])
tile(4, 4, 16, BIG); tile(4, 4, 16, FY1); tile(4, 4, 16, OY + 8); tile(4, 4, 16, OF + 8)
plate(4, OF + 36, 46, "하역장")


def label(cx, y, s):
    w = tw(s) + 8
    plate(cx - w // 2, y, w, s)


# 주문 데스크(대기 주문 = 지시서) — 윗면 8 : 앞면 16
solid(96, OF + 18, 64, 8, 16, R["wood"], R["wood"][0])
for k in range(3):
    rect(102 + k * 18, OF + 19, 14, 6, INK); rect(103 + k * 18, OF + 20, 12, 4, R["paper"][2]); rect(103 + k * 18, OF + 21, 12, 1, R["down"][1] if k == 1 else R["up"][1])
worker("yellow_idle", 120, OF + 38)
label(128, OF + 2, "주문 데스크 · 대기 2")
# 현금 금고(₩ · $ — 매수 가능 금액)
for k, cur in enumerate(["₩", "$"]):
    vx = 208 + k * 40
    solid(vx, OF + 18, 32, 8, 16, R["steel"], R["wood"][0])
    d.ellipse((vx + 9, OF + 27, vx + 19, OF + 37), fill=INK); d.ellipse((vx + 10, OF + 28, vx + 18, OF + 36), fill=R["steel"][4])
    rect(vx + 13, OF + 30, 2, 5, INK)
    text(vx + 23, OF + 28, cur, R["gold"][2])
label(244, OF + 2, "현금 금고")
# 배당 진열장(받은 배당만)
solid(312, OF + 18, 64, 8, 16, R["glass"], R["wood"][0])
for k in range(6):
    rect(318 + k * 9, OF + 28, 7, 5, INK); rect(319 + k * 9, OF + 29, 5, 2, R["gold"][2]); rect(319 + k * 9, OF + 31, 5, 1, R["gold"][1])
label(344, OF + 2, "배당 진열장")
# 게시판(순위) — 위 벽 앞면에 건다
gx = 416
rect(gx, OY - 4, 178, 18, INK); rect(gx + 1, OY - 3, 176, 16, R["crate"][1])
for k, (t, up) in enumerate([("1 가나전자", True), ("2 삼성전자", True), ("3 카카오", False)]):
    rect(gx + 3 + k * 58, OY - 1, 56, 12, INK); rect(gx + 4 + k * 58, OY, 54, 10, R["paper"][2])
    rect(gx + 4 + k * 58, OY, 2, 10, R["up"][1] if up else R["down"][1])
    text(gx + 8 + k * 58, OY + 1, t, INK)
label(gx + 89, OF + 2, "게시판 · 거래대금")

out = img.resize((W * Z, H * Z), Image.NEAREST)
out.save(ROOT / "screenshots" / "mock-floor.png")
out.convert("L").convert("RGBA").save(ROOT / "screenshots" / "mock-floor-gray.png")
print("screenshots/mock-floor.png", out.size)
