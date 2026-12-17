"""디자인 전면 수정 목업(2-1, 2026-12-17) — 위에서 내려다보는 공장 단지. 정지 그림 한 장만 만든다(장면은 아직 안 바꾼다).

예전 단면 구도(크림 벽·창·시계 띠, 왼쪽 라인·오른쪽 칠판 사무실, 나무 틀, 주황 타일)는 사용자가 처음 가져온 남의 영상 캡처에서 왔다.
그 뼈대를 지우려고 시점부터 바꾼다: 아스팔트 마당 위에 건물 셋(생산동·사무동·사장동)을 위에서 보고, 지붕을 걷어 안을 보인다.
생산동 바닥은 회색 콘크리트(주황 타일 아님), 칠판 대신 벽걸이 화면, 창·시계 띠 대신 마당의 전광판 기둥.

    .venv/Scripts/python web/art/mock_topdown.py   → screenshots/mock-topdown.png
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).parent
ROOT = HERE.parents[1]
KEN = Image.open(HERE / "kenney" / "tiny-factory.png").convert("RGBA")
F7 = ImageFont.truetype(str(ROOT / "server/marketlens/factory/fonts/Galmuri7.ttf"), 8)
F9 = ImageFont.truetype(str(ROOT / "web/node_modules/galmuri/dist/Galmuri9.ttf"), 10)

W, H, Z = 768, 408, 2
C = {
    "line": "#3f2631", "asph": "#4a4b52", "asph2": "#43444a", "asphD": "#3b3c42", "paint": "#e0b23a", "white": "#f6f6f6",
    "grass": "#4ba86d", "grassD": "#307e4d", "grassL": "#57b57a",
    "wallT": "#c2c7d0", "wallS": "#8b9bb4", "wallD": "#5a6988",
    "conc": "#aab0ba", "concS": "#9da3ae", "concL": "#b8bdc6",
    "carpet": "#6f7f96", "carpetS": "#66758b",
    "wood": "#8f5a3a", "woodS": "#7b4c31", "woodL": "#9d6644",
    "navy": "#262b44", "navy2": "#3e4e6e", "up": "#e05c3c", "down": "#5b8bd0",
    "box": "#c8a480", "boxS": "#b48355", "tape": "#8f673f", "gold": "#fdbe53", "goldS": "#e38628",
    "desk": "#6b3f2c", "deskT": "#8f5a3a", "screen": "#37aaa5", "steel": "#a6a9ae", "steelD": "#787a7e",
}
img = Image.new("RGBA", (W, H), C["asph"])
d = ImageDraw.Draw(img)


def tile(cx, cy, x, y, w=1, h=1):
    img.alpha_composite(KEN.crop((cx * 16, cy * 16, (cx + w) * 16, (cy + h) * 16)), (x, y))


def box(x, y, w, h, fill, edge=C["line"]):
    d.rectangle((x, y, x + w - 1, y + h - 1), fill=edge)
    d.rectangle((x + 1, y + 1, x + w - 2, y + h - 2), fill=fill)


def text(x, y, s, font=F7, fill=C["white"]):
    d.text((x, y), s, font=font, fill=fill)


# ── 마당: 아스팔트 결(고르지 않은 점) · 위 도로 · 잔디 띠 ─────────────────
import random
rnd = random.Random(7)
for _ in range(900):
    x, y = rnd.randrange(W), rnd.randrange(H)
    d.point((x, y), fill=rnd.choice([C["asph2"], C["asphD"]]))
d.rectangle((0, 0, W, 30), fill=C["asphD"])
for x in range(4, W, 22):
    d.rectangle((x, 15, x + 11, 16), fill=C["paint"])
d.rectangle((0, 31, W, 36), fill=C["grassD"])
d.rectangle((0, 31, W, 33), fill=C["grass"])
for x in (14, 60, 232, 472, 520, 744):     # 나무(위에서 본 둥근 잎 + 아래 그림자)
    d.ellipse((x - 1, 27, x + 13, 39), fill="#2b3a2f")
    d.ellipse((x, 24, x + 12, 36), fill=C["grassD"]); d.ellipse((x + 2, 25, x + 9, 31), fill=C["grass"]); d.point((x + 4, 27), fill=C["grassL"])

# 전광판 기둥(마당 위 도로 가) — 지수 선, 아래 글 띠
bx, by = 300, 2
d.rectangle((bx + 18, by + 26, bx + 20, 33), fill=C["steelD"]); d.rectangle((bx + 120, by + 26, bx + 122, 33), fill=C["steelD"])
box(bx, by, 142, 27, C["navy"])
d.rectangle((bx + 2, by + 2, bx + 139, by + 3), fill=C["navy2"])
pts = [(bx + 6 + i * 13, by + 16 - v) for i, v in enumerate([2, 4, 3, 6, 5, 8, 7, 10, 9, 11])]
d.line(pts, fill=C["up"], width=1)
text(bx + 5, by + 17, "코스피 5,122 +1.6%", F7, "#fff4c9")
# 오늘 시장 게시판(코르크 대신 철제 게시대)
box(452, 4, 86, 24, C["steel"])
for k, (c, t) in enumerate([(C["up"], "급등"), (C["down"], "급락"), (C["paint"], "외인")]):
    box(456 + k * 27, 7, 24, 18, "#f6f6f6", "#787a7e")
    d.rectangle((457 + k * 27, 8, 478 + k * 27, 10), fill=c)
    text(459 + k * 27, 12, t, F7, C["navy"])

# ── 건물 셋: 벽(위에서 본 두께) — 지붕을 걷은 단면 ─────────────────────────
def building(x, y, w, h, floor):
    d.rectangle((x - 1, y + 2, x + w + 2, y + h + 3), fill="#2f3036")          # 그림자(오른쪽 아래)
    box(x, y, w, h, C["wallT"])
    d.rectangle((x + 1, y + 1, x + w - 2, y + 1), fill="#dee2e9")
    floor(x + 5, y + 5, w - 10, h - 10)
    d.rectangle((x + 4, y + 4, x + w - 5, y + 4), fill=C["wallD"])         # 안쪽 벽 그늘
    d.rectangle((x + 4, y + 4, x + 4, y + h - 5), fill=C["wallS"])


def concrete(x, y, w, h):
    d.rectangle((x, y, x + w - 1, y + h - 1), fill=C["conc"])
    for yy in range(y, y + h, 24):
        d.line((x, yy, x + w - 1, yy), fill=C["concS"])
    for xx in range(x, x + w, 24):
        d.line((xx, y, xx, y + h - 1), fill=C["concS"])
    for _ in range(140):
        d.point((rnd.randrange(x, x + w), rnd.randrange(y, y + h)), fill=rnd.choice([C["concS"], C["concL"]]))


def carpet(x, y, w, h):
    d.rectangle((x, y, x + w - 1, y + h - 1), fill=C["carpet"])
    for yy in range(y, y + h, 12):
        for xx in range(x + (6 if (yy - y) // 12 % 2 else 0), x + w, 12):
            d.rectangle((xx, yy, xx + 5, yy + 5), fill=C["carpetS"])


def planks(x, y, w, h):
    d.rectangle((x, y, x + w - 1, y + h - 1), fill=C["wood"])
    for yy in range(y, y + h, 5):
        d.line((x, yy, x + w - 1, yy), fill=C["woodS"])
        off = rnd.randrange(0, 30)
        for xx in range(x + off, x + w, 34):
            d.line((xx, yy, xx, yy + 4), fill=C["woodS"])
        d.point((x + rnd.randrange(w), yy + 2), fill=C["woodL"])


def person(cx, cy, shirt, hair="#3a2a22"):
    """위에서 본 사람 — 의자 등받이 · 어깨(셔츠) · 팔 · 머리(정수리 머리칼)."""
    box(cx - 8, cy + 3, 17, 6, "#3e4e6e")                                  # 의자 등받이
    d.ellipse((cx - 8, cy - 4, cx + 8, cy + 5), fill=C["line"]); d.ellipse((cx - 7, cy - 3, cx + 7, cy + 4), fill=shirt)
    d.rectangle((cx - 9, cy - 7, cx - 7, cy - 1), fill=C["line"]); d.rectangle((cx + 7, cy - 7, cx + 9, cy - 1), fill=C["line"])   # 팔(책상 쪽으로)
    d.ellipse((cx - 4, cy - 6, cx + 4, cy + 2), fill=C["line"]); d.ellipse((cx - 3, cy - 5, cx + 3, cy + 1), fill=hair)
    d.point((cx - 1, cy - 4), fill="#6b5040")


HALL = (8, 44, 500, 326)
building(*HALL, concrete)
building(516, 44, 244, 156, carpet)
building(516, 208, 244, 162, planks)

# ── 생산동: 라인 = 보유 종목(2열 × 4줄) ─────────────────────────────────
LINES = [   # 지어낸 예시 — 주인 보유를 쓰지 않는다(CLAUDE.md). 로고는 손그림이 있는 유명 종목, 모노그램 둘.
         ("삼성전자", "₩303만", "+12.2%", 2, "005930"), ("가나전자", "₩41.0만", "-3.1%", 6, None), ("엔비디아", "$812", "+28.4%", 9, "NVDA"),
         ("KB금융", "₩96.5만", "+5.0%", 1, "105560"), ("다라화학", "₩18.2만", "-9.8%", 5, None), ("마이크로소프트", "$402", "+7.7%", 3, "MSFT"),
         ("현대차", "₩122만", "-14.0%", 4, "005380"), ("SPY", "$1,040", "+4.9%", 2, "SPY")]
LOGO = Image.open(ROOT / "web/public/sprites/p_logo.png").convert("RGBA")
import json
FR = (lambda m: (m.get("sheets") or m)["p_logo"]["frames"])(json.loads((ROOT / "web/public/sprites/sprites.json").read_text(encoding="utf-8")))
WORK = Image.open(ROOT / "web/public/sprites/p_worker.png").convert("RGBA")
WFR = (lambda m: (m.get("sheets") or m)["p_worker"]["frames"])(json.loads((ROOT / "web/public/sprites/sprites.json").read_text(encoding="utf-8")))
MACH = [(3, 6), (3, 7), (3, 8), (3, 9)]        # 빨강·노랑·초록·파랑 기계 — 라인 이름표 색(오르내림 아님)

for i, (name, val, rate, pile, sym) in enumerate(LINES):
    col, row = i // 4, i % 4
    lx, ly = 20 + col * 246, 54 + row * 76
    # 노란 안전선 구획(라인 자리)
    d.rectangle((lx - 4, ly + 14, lx + 226, ly + 62), outline=C["paint"])
    for xx in range(lx - 4, lx + 227, 6):
        d.point((xx + 3, ly + 14), fill=C["conc"]); d.point((xx + 3, ly + 62), fill=C["conc"])
    # 명판(DOM 자리) — 로고 + 이름 | 값·수익률
    box(lx, ly, 150, 13, C["navy"])
    if sym and sym in FR:
        k = FR.index(sym); img.alpha_composite(LOGO.crop((k * 13, 0, k * 13 + 13, 13)), (lx - 4, ly))
    else:
        d.ellipse((lx - 4, ly, lx + 8, ly + 12), fill=C["line"]); d.ellipse((lx - 3, ly + 1, lx + 7, ly + 11), fill=C["navy2"]); text(lx, ly + 2, name[0])
    text(lx + 12, ly + 2, name)
    text(lx + 80, ly + 2, val)
    rw = d.textlength(rate, font=F7)
    text(lx + 147 - rw, ly + 2, rate, F7, C["up"] if rate.startswith("+") else C["down"])
    # 기계 → 가로 벨트 → 더미 팔레트
    mx, my = lx, ly + 24
    tile(*MACH[i % 4], mx, my)
    tile(1, 2, mx + 16, my)
    for k in range(4):
        tile(2, 2, mx + 32 + k * 16, my)
    tile(3, 2, mx + 96, my)
    hat = ["orange", "yellow", "green", "white"][i % 4]
    k = WFR.index(f"{hat}_idle"); img.alpha_composite(WORK.crop((k * 16, 0, k * 16 + 16, 16)), (mx + 52, my + 15))    # 작업자(벨트 앞)
    k = WFR.index(f"{hat}_carry"); img.alpha_composite(WORK.crop((k * 16, 0, k * 16 + 16, 16)), (mx + 100, my + 15))
    # 팔레트 위 상자 더미(위에서 본 상자 = 테이프 십자) — 원금선 = 6상자(2줄)
    px, py = mx + 120, my - 6
    box(px - 2, py - 2, 3 * 11 + 3, 4 * 9 + 3, C["boxS"], "#5c4630")
    for r in range(4):
        for c in range(3):
            n = r * 3 + c
            x, y = px + c * 11, py + (3 - r) * 9
            if n < max(1, min(12, round(6 * (1 + float(rate.rstrip("%")) / 100)))):     # 더미 = 지금 가치 ÷ 산 값(원금 6상자)
                box(x, y, 10, 8, C["box"], C["tape"]); d.line((x + 5, y + 1, x + 5, y + 6), fill=C["tape"])
                if n >= 6:
                    d.rectangle((x + 1, y + 1, x + 8, y + 1), fill=C["up"])
    d.line((px - 4, py + 2 * 9 - 1, px + 36, py + 2 * 9 - 1), fill=C["paint"])    # 원금선
    # 세로 모음 벨트 쪽 출구
    tile(4, 4, lx + 196, my - 8, 1, 1); tile(4, 4, lx + 196, my + 8, 1, 1)

# 생산동 철골 기둥(위에서 본 H 형강) — 칸을 나눠 넓은 바닥에 짜임을 준다
for x in (16, 254, 494):
    for y in (52, 204, 356):
        box(x - 2, y - 2, 7, 7, C["steelD"]); d.rectangle((x, y, x + 2, y + 2), fill=C["steel"])
# 문: 생산동 ↔ 사무동(오른쪽 벽), 생산동 → 하역장(아래 벽)
d.rectangle((505, 112, 516, 132), fill=C["conc"]); d.rectangle((505, 111, 516, 111), fill=C["line"]); d.rectangle((505, 133, 516, 133), fill=C["line"])
for x in (510,):
    d.rectangle((x, 113, x + 1, 132), fill=C["paint"])
# 열마다 세로 벨트 → 아래 모음 벨트 → 하역장 문
for col in range(2):
    x = 20 + col * 246 + 196
    for y in range(70, 346, 16):
        tile(4, 4, x, y)
for x in range(30, 500, 16):
    tile(2, 4, x, 346)

# ── 사무동: 벽걸이 화면 둘(국내·미국 총 수익률) · 책상 셋 · 정수기·화분 ────────────
for k, (t, v) in enumerate([("국내 총 수익률", "+1.84%"), ("미국 총 수익률", "+14.20%")]):
    sx = 530 + k * 116
    box(sx, 52, 104, 34, C["navy"])
    d.rectangle((sx + 2, 54, sx + 101, 56), fill=C["navy2"])
    text(sx + 4, 58, t); text(sx + 4, 70, v, F9, C["up"] if v.startswith("+") else C["down"])
for k, who in enumerate(["국내", "주문", "미국"]):
    x, y = 534 + k * 76, 112
    box(x, y, 44, 18, C["deskT"], C["desk"])                       # 책상 상판
    box(x + 12, y + 2, 20, 8, C["navy"]); d.rectangle((x + 14, y + 4, x + 29, y + 7), fill=C["screen"])   # 모니터
    person(x + 22, y + 26, ["#3f6aa8", "#e05c3c", "#4ba86d"][k])
    text(x + 13, y + 40, who, F7, C["white"])
d.ellipse((740, 160, 752, 172), fill=C["grassD"]); d.ellipse((742, 161, 750, 168), fill=C["grass"])           # 화분
box(738, 104, 12, 14, C["white"], C["line"]); d.rectangle((740, 106, 747, 110), fill="#63c5cf")            # 정수기

# ── 사장동: 마루 · 양탄자 · 사장 책상 · 배당 진열대 · 내 금고 · 현금 금고 · 현황판 ────────────
box(560, 216, 156, 30, C["navy"])
text(564, 220, "내 계좌 · 8종목"); text(564, 232, "평가 ₩581만 · $2,254", F7, "#fff4c9")
d.rectangle((582, 278, 694, 342), fill="#8a2d2a"); d.rectangle((585, 281, 691, 339), outline=C["gold"])   # 양탄자
box(612, 290, 52, 22, C["deskT"], C["desk"]); d.rectangle((616, 293, 660, 300), fill="#2f5d48")           # 사장 책상(가죽)
person(638, 320, "#2f3b57")
# 배당 진열대(유리 덮개 아래 금괴)
box(530, 262, 40, 30, "#9fd3d8", C["line"])
for k in range(5):
    box(534 + (k % 3) * 11, 268 + (k // 3) * 9, 9, 5, C["gold"], C["goldS"])
text(532, 296, "배당", F7, C["white"])
# 내 금고(지폐 단) · 현금 금고
box(700, 258, 48, 44, C["steelD"], C["line"]); box(703, 261, 42, 38, C["steel"], "#5a6988")
for bx_, by_ in ((706, 264), (741, 264), (706, 295), (741, 295)):
    d.point((bx_, by_), fill=C["line"])
d.ellipse((714, 268, 733, 287), fill="#5a6988"); d.ellipse((716, 270, 731, 285), fill=C["steel"])
d.line((723, 270, 723, 285), fill="#5a6988"); d.line((716, 277, 731, 277), fill="#5a6988"); d.ellipse((721, 275, 725, 279), fill=C["line"])
d.rectangle((735, 276, 739, 279), fill=C["gold"])
text(704, 304, "내 금고", F7, C["white"])
box(708, 322, 34, 30, "#787a7e", C["line"]); d.rectangle((712, 326, 737, 347), fill="#5a6988")
text(708, 354, "현금", F7, C["white"])

# ── 하역장(아래 마당): 모음 벨트 끝 · 지게차 · 트럭 ─────────────────────────
for x in (40, 120, 200):
    box(x, 376, 30, 10, C["paint"], C["line"])
    for k in range(0, 30, 6):
        d.line((x + k, 377, x + k + 4, 384), fill=C["line"])
for x in range(360, 760, 44):
    d.rectangle((x, 376, x + 1, 406), fill=C["white"])
def truck(x, y, cab):
    for wx in (x + 6, x + 40, x + 54):
        d.rectangle((wx, y - 1, wx + 6, y), fill="#1d1d22"); d.rectangle((wx, y + 21, wx + 6, y + 22), fill="#1d1d22")
    box(x, y, 50, 22, "#dee2e9"); d.rectangle((x + 2, y + 2, x + 47, y + 3), fill=C["white"])
    for k in range(x + 6, x + 48, 8):
        d.line((k, y + 4, k, y + 19), fill="#c2c2c2")
    box(x + 50, y + 2, 18, 18, cab); d.rectangle((x + 60, y + 4, x + 65, y + 17), fill="#37aaa5"); d.rectangle((x + 52, y + 4, x + 54, y + 17), fill="#ffffff55")
truck(372, 380, "#5b8bd0"); truck(504, 380, "#e05c3c")
tile(2, 9, 300, 380)                          # 지게차(Kenney 수레)

out = img.resize((W * Z, H * Z), Image.NEAREST)
head = Image.new("RGBA", (W * Z, 48), "#15131b")
ImageDraw.Draw(head).text((16, 14), "내 주식 공장 · 위에서 내려다본 단지(목업)", font=ImageFont.truetype(str(ROOT / "web/node_modules/galmuri/dist/Galmuri11.ttf"), 12 * 2), fill="#fdbe53")
full = Image.new("RGBA", (W * Z, H * Z + 48)); full.alpha_composite(head, (0, 0)); full.alpha_composite(out, (0, 48))
(ROOT / "screenshots").mkdir(exist_ok=True)
full.save(ROOT / "screenshots" / "mock-topdown.png")
print("screenshots/mock-topdown.png", full.size)
