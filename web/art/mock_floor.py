"""첫 화면 목업 3판(2026-12-17) — 위에서 내려다본 공장 하나: 국내동 | 환전 통로 | 미국동, 아래 사무동.

    .venv/Scripts/python web/art/mock_floor.py   → screenshots/mock-floor.png

2판(단지 지도·공장 안 전부 꺼내 놓기)이 처음 참고 그림보다 못했던 이유를 고친 판(사용자: "그 방향성으로 해봐"):
- 하나의 기계로 읽힌다 — 라인 벨트 → 칸마다 세로 모음 벨트 → 아래 큰 벨트 → 하역장.
- 빽빽하다 — 빈 터·넓은 아스팔트 없음. 라인(종목)이 반복 단위.
- 첫 화면은 라인과 네 숫자(이름·수량·평가·손익)만. 호가·차트·하루 기록은 라인을 누르면(대응표의 깊이).
- 사람이 있다 — 라인마다 작업자, 사무동에 직원·사장.
- 따뜻한 한 벌 — 녹색 에폭시 바닥 · 벽돌 벽 · 나무 마루 · 놋쇠. (참고 그림의 주황 타일·크림 벽·나무 틀은 쓰지 않는다)
- 업종 = 동 안의 칸(노란 안전선 + 천장에 매단 칸 간판), 장 단계 = 동의 조명(미국동은 장 마감이라 어둑).
종목·숫자는 지어낸 예시다(주인 보유를 쓰지 않는다).
"""
import random

from PIL import Image, ImageDraw

from mock_map import C, F7, F9, KEN, OL, LFR, LOGO, Pic, W, H, pct, rc

WORK = Image.open(__import__("mock_map").ROOT / "web/public/sprites/p_worker.png").convert("RGBA")
WFR = __import__("mock_map").SHEETS["p_worker"]["frames"]
F = {
    "floor": "#6f9a6a", "floorL": "#7eaa78", "floorD": "#628b5d",          # 녹색 에폭시
    "brick": "#a5513c", "brickL": "#bd6a50", "brickD": "#7f3b2b",          # 벽돌 벽 윗면
    "wood": "#a8713f", "woodL": "#bb8450", "woodD": "#8d5c32",             # 사무동 마루
    "brass": "#d4a64a", "brassD": "#a47a2c", "tag": "#f6ecd2", "tagD": "#d8c7a0",
    "mach": "#4d6f8a", "machL": "#6d90ab", "machD": "#3a566d",
}

p = Pic(31, "#3a3f4b")
d = p.d


def worker(kind, x, y):
    k = WFR.index(kind)
    p.img.alpha_composite(WORK.crop((k * 16, 0, k * 16 + 16, 16)), (x, y))


def floor(x0, y0, x1, y1):
    p.rect(x0, y0, x1 - x0, y1 - y0, F["floor"])
    for yy in range(y0, y1, 24):
        p.rect(x0, yy, x1 - x0, 1, F["floorD"])
    for xx in range(x0, x1, 32):
        p.rect(xx, y0, 1, y1 - y0, F["floorD"])
    p.grain(x0, y0, x1, y1, (x1 - x0) * (y1 - y0) // 40, [F["floorL"], F["floorD"]])


def wall_h(x, y, w):            # 벽돌 벽(위에서 본 윗면 6 + 앞면 4)
    p.rect(x, y, w, 10, OL)
    p.rect(x + 1, y + 1, w - 2, 5, F["brickL"])
    for xx in range(x + 1 + (y % 3), x + w - 2, 8):
        p.rect(xx, y + 3, 1, 3, F["brickD"])
    p.rect(x + 1, y + 6, w - 2, 3, F["brickD"])


def wall_v(x, y, h):
    p.rect(x, y, 7, h, OL); p.rect(x + 1, y, 5, h, F["brickL"])
    for yy in range(y + 2, y + h, 6):
        p.rect(x + 1, yy, 5, 1, F["brickD"])


def bay(x, y, w, h, name, rate):
    """업종 칸 — 노란 안전선 테 + 천장에 매단 칸 간판(이름 · 섹터 오늘 등락)."""
    for xx in range(x, x + w, 4):
        p.rect(xx, y, 2, 1, C["hazard"]); p.rect(xx, y + h - 1, 2, 1, C["hazard"])
    for yy in range(y, y + h, 4):
        p.rect(x, yy, 1, 2, C["hazard"]); p.rect(x + w - 1, yy, 1, 2, C["hazard"])
    tw = int(d.textlength(name, font=F7)) + 16
    p.rect(x + 8, y - 3, 1, 3, OL); p.rect(x + tw - 2, y - 3, 1, 3, OL)
    p.block(x + 4, y - 6, tw, 2, 10, F["brass"], F["tag"])
    p.flat(x + 7, y - 5, name, F7, OL)
    ax, ay = x + tw - 6, y - 2
    if rate > 0:
        d.polygon([(ax - 3, ay + 3), (ax, ay - 1), (ax + 3, ay + 3)], fill=C["up"])
    else:
        d.polygon([(ax - 3, ay - 1), (ax, ay + 3), (ax + 3, ay - 1)], fill=C["down"])


def tile_belt_h(x, y, n):
    for k in range(n):
        p.tile(2, 2, x + k * 16, y)


def tile_belt_v(x, y, n):
    for k in range(n):
        p.tile(4, 4, x, y + k * 16)


def machine(x, y, sym, name, state="on"):
    """라인 기계 — 3/4 몸통, 앞면 왼쪽 로고 · 오른쪽 작은 화면(최근 체결가 선) · 가동 등."""
    p.shadow(x + 2, y + 22, 30, 3)
    p.block(x, y, 32, 6, 17, F["machL"], F["mach"], "#86a8c1")
    p.logo(sym, x + 2, y + 7, name)
    p.rect(x + 17, y + 8, 12, 8, OL); p.rect(x + 18, y + 9, 10, 6, "#18202b")
    if state == "on":
        d.line([(x + 19, y + 13), (x + 21, y + 11), (x + 23, y + 12), (x + 26, y + 10)], fill=C["upL"])
        d.point((x + 27, y + 18), fill="#57e06a")
    else:
        d.point((x + 27, y + 18), fill="#6a6f78")
    d.point((x + 24, y + 18), fill=OL)


def pile(x, y, rate, small=False):
    """내 더미 — 팔레트 위 2열, 높이 = 지금 가치 ÷ 산 값(원금 = 3층), 노란 표시 = 원금 높이."""
    p.block(x, y + 26, 18, 2, 3, "#a77b4f", "#86603c")
    n = max(1, min(12, round(6 * (1 + rate / 100))))
    for k in range(n):
        col, lay = k % 2, k // 2
        gx, gy = x + 1 + col * 8, y + 20 - lay * 4
        top = C["gold"] if k >= 6 else C["crateT"]
        p.block(gx, gy, 8, 2, 4, top, C["crate"])
    p.rect(x - 2, y + 20 - 2 * 4 - 1, 22, 1, C["paint"])


def tag(x, y, name, qty, val, rate):
    """명찰 — 기계 위에 매단 종이표(먹색 글), 손익만 색."""
    w = 96
    p.rect(x + 2, y + 2, w, 20, (0, 0, 0, 0))
    p.ol(x, y, w, 20, F["tag"], OL); p.rect(x + 1, y + 18, w - 2, 1, F["tagD"])
    p.flat(x + 3, y + 1, name, F7, OL)
    p.flat(x + w - 3 - d.textlength(qty, font=F7), y + 1, qty, F7, "#7a6a50")
    p.flat(x + 3, y + 10, val, F7, "#4a3a2a")
    s = pct(rate)
    p.flat(x + w - 3 - d.textlength(s, font=F7), y + 10, s, F7, C["upD"] if rate > 0 else C["downD"] if rate < 0 else OL)


HATS = ["yellow", "green", "white", "orange"]


def line(x, y, name, sym, qty, val, rate, hat=0, state="on", watch=False):
    """라인 한 줄(높이 38) — 명찰 / 더미 · 기계 · 벨트 → 오른쪽 모음 벨트."""
    tag(x + 22, y, name, qty, val, rate) if not watch else None
    if watch:
        p.ol(x + 22, y, 96, 20, "#ece6d8", OL)
        p.flat(x + 25, y + 1, name, F7, OL); p.flat(x + 25, y + 10, "견학 · 관심 목록", F7, "#8a7a5a")
        p.rect(x + 110, y - 6, 1, 14, OL); d.polygon([(x + 111, y - 6), (x + 118, y - 3), (x + 111, y)], fill=C["gold"], outline=OL)
    my = y + 22
    if not watch:
        pile(x, my - 10, rate)
    machine(x + 20, my - 2, sym, name, state)
    tile_belt_h(x + 52, my + 4, 5)
    if not watch and state == "on":
        for k, (t, f) in enumerate([(C["upL"], C["up"]), (C["crateT"], C["crate"]), (C["downL"], C["down"])][: 1 + hat % 3]):
            p.block(x + 58 + k * 24, my + 6, 8, 2, 4, t, f)
    worker(f"{HATS[hat % 4]}_{'idle' if state == 'on' else 'blink'}", x + 74, my + 12)


# ── 바깥 띠(위): 동 이름 · 지수 날씨 ──
p.rect(0, 0, W, 22, "#4a5a4a"); p.grain(0, 0, W, 22, 400, ["#3f4f3f", "#566656"])
for x in range(6, W, 28):
    d.ellipse((x, 4, x + 10, 14), fill=OL); d.ellipse((x + 1, 5, x + 9, 13), fill="#3f8a45"); d.point((x + 3, 7), fill="#86c97a")
p.block(150, 3, 154, 2, 14, F["brass"], C["navy"])
d.ellipse((155, 7, 163, 15), fill=C["goldD"]); d.ellipse((156, 8, 162, 14), fill=C["gold"])
p.txt(168, 6, "국내동 · 정규장 · 코스피 +0.8%", F7, "#ffffff", C["navy"])
p.block(540, 3, 160, 2, 14, F["brass"], C["navy"])
for k in range(3):
    d.ellipse((545 + k * 3, 8, 552 + k * 3, 14), fill="#9aa6bb")
p.txt(560, 6, "미국동 · 장 마감 · 나스닥 -1.1%", F7, "#ffffff", C["navy"])

# ── 건물: 국내동 | 통로 | 미국동, 아래 사무동 ──
KX0, KX1, UX0, UX1 = 6, 452, 478, 762
TOP, MID = 24, 286
floor(KX0 + 7, TOP + 10, KX1, MID)
floor(UX0 + 7, TOP + 10, UX1 - 7, MID)
wall_h(KX0, TOP, KX1 - KX0); wall_h(UX0, TOP, UX1 - UX0)
wall_v(KX0, TOP, H - TOP); wall_v(UX1 - 7, TOP, H - TOP)
wall_v(KX1, TOP, 104); wall_v(KX1, TOP + 132, MID - TOP - 132); wall_v(UX0, TOP, 104); wall_v(UX0, TOP + 132, MID - TOP - 132)
p.rect(KX1 + 7, TOP, UX0 - KX1 - 7, MID - TOP, "#3a3f4b")
# 환전 통로(두 동을 잇는 문) — 바닥 + 요금 기둥 + 돈 수레
floor(KX1, TOP + 104, UX0 + 7, TOP + 132)
for xx in range(KX1 + 2, UX0 + 6, 4):
    p.rect(xx, TOP + 117, 2, 1, C["hazard"])
p.block(KX1 + 6, TOP + 82, 22, 2, 18, F["brass"], C["navy"]); p.ctxt(KX1 + 17, TOP + 85, "환전", F7, C["goldL"], C["navy"])
p.txt(KX1 - 4, TOP + 136, "₩1,398", F7, "#ffffff"); p.txt(KX1 + 6, TOP + 146, "▲", F7, C["upL"])
p.block(KX1 + 10, TOP + 120, 10, 3, 4, C["goldL"], C["gold"])

# 국내동 — 세 칸 열(업종), 라인 = 평가금액 순
COLW = 146
K = [  # (열, 업종, 등락, [라인])
    (0, "반도체", 1.2, [("삼성전자", "005930", "42주", "₩303만", 12.2, "on"), ("가나전자", None, "57주", "₩41.0만", -3.1, "on"), ("SK하이닉스", "000660", "", "", 0, "watch")]),
    (0, "화학", -1.8, [("다라화학", None, "21주", "₩18.2만", -9.8, "on")]),
    (1, "자동차", -0.6, [("현대차", "005380", "6주", "₩122만", -14.0, "on")]),
    (1, "금융", 0.4, [("KB금융", "105560", "9주", "₩96.5만", 5.0, "on"), ("하나금융", "086790", "12주", "₩67.2만", 2.1, "on")]),
    (2, "인터넷", -0.3, [("네이버", "035420", "3주", "₩61.5만", -4.4, "on"), ("카카오", "035720", "10주", "₩43.0만", -21.0, "on")]),
]
col_y = [TOP + 22, TOP + 22, TOP + 22]
hat = 0
for col, name, rate, lines in K:
    x = KX0 + 12 + col * COLW
    y = col_y[col]
    h = 10 + 46 * len(lines)
    bay(x, y, COLW - 8, h, name, rate)
    for i, (nm, sym, q, v, r, st) in enumerate(lines):
        line(x + 4, y + 8 + i * 46, nm, sym, q, v, r, hat, "on", watch=(st == "watch"))
        hat += 1
    col_y[col] = y + h + 12
# 매수 대기 = 공사 중인 라인 자리(열 3 아래)
cx, cy = KX0 + 12 + 2 * COLW, col_y[2]
bay(cx, cy, COLW - 8, 46, "새 라인", 0.1)
for k in range(4):
    p.rect(cx + 12 + k * 22, cy + 14, 2, 22, C["steelD"]); p.rect(cx + 12 + k * 22, cy + 14, 22 if k < 3 else 2, 2, C["steelD"])
for k in range(3):
    p.block(cx + 20 + k * 30, cy + 34, 14, 2, 5, "#f6f6f6", C["up"])
p.flat(cx + 10, cy + 3, "", F7)
p.txt(cx + 50, cy + 18, "매수 대기", F7, "#ffffff")
worker("orange_hup", cx + 34, cy + 20)

# 국내동 세로 모음 벨트(열마다 오른쪽) → 아래 큰 벨트
for col in range(3):
    vx = KX0 + 12 + col * COLW + 128
    tile_belt_v(vx, TOP + 36, (MID - TOP - 36) // 16 - 1)
# 미국동 — 두 칸 열, 장 마감이라 어둑(작업자 쉼)
U = [
    (0, "반도체", -1.6, [("엔비디아", "NVDA", "4주", "$812", 28.4), ("AMD", "AMD", "", "", 0, "watch")]),
    (0, "소프트웨어", -0.9, [("마이크로소프트", "MSFT", "2주", "$402", 7.7)]),
    (1, "지수 ETF", -0.7, [("SPY", "SPY", "2주", "$1,040", 4.9), ("QQQ", "QQQ", "", "", 0, "watch")]),
]
col_y = [TOP + 22, TOP + 22]
for col, name, rate, lines in U:
    x = UX0 + 12 + col * 140
    y = col_y[col]
    h = 10 + 46 * len(lines)
    bay(x, y, 132, h, name, rate)
    for i, ln in enumerate(lines):
        nm, sym, q, v, r = ln[:5]
        line(x + 2, y + 8 + i * 46, nm, sym, q, v, r, hat, "off", watch=len(ln) > 5)
        hat += 1
    col_y[col] = y + h + 12
for col in range(2):
    tile_belt_v(UX0 + 12 + col * 140 + 122, TOP + 36, (MID - TOP - 36) // 16 - 1)
dim = Image.new("RGBA", (W, H)); ImageDraw.Draw(dim).rectangle((UX0 + 7, TOP + 10, UX1 - 8, MID), fill=(20, 24, 60, 70))
p.img.alpha_composite(dim)

# ── 아래 큰 벨트(두 동 → 하역장) ──
BY = MID - 2
for x in range(KX0 + 7, UX1 - 7, 16):
    if KX1 + 7 <= x < UX0 + 7:
        p.rect(x, BY - 1, 16, 18, "#3a3f4b")
    p.tile(2, 2, x, BY)
for k, (t, f) in enumerate([(C["upL"], C["up"]), (C["crateT"], C["crate"]), (C["downL"], C["down"]), (C["upL"], C["up"]), (C["crateT"], C["crate"])]):
    p.block(KX0 + 60 + k * 80, BY + 2, 8, 2, 4, t, f)

# ── 사무동(아래 띠): 하역장 · 직원 책상 · 사장 · 현황판 · 금고 · 배당 진열장 · 게시판 · 주문 데스크 ──
OY = MID + 16
wall_h(KX0, OY - 2, UX1 - KX0)
p.rect(KX0 + 7, OY + 8, UX1 - KX0 - 14, H - OY - 8, F["wood"])
for yy in range(OY + 8, H, 5):
    p.rect(KX0 + 7, yy, UX1 - KX0 - 14, 1, F["woodD"])
    off = p.r.randrange(0, 40)
    for xx in range(KX0 + 7 + off, UX1 - 7, 46):
        p.rect(xx, yy, 1, 5, F["woodD"])
# 하역장(왼쪽) — 셔터 + 트럭 꽁무니
p.rect(KX0 + 7, OY + 8, 66, H - OY - 8, "#5a5f6b")
for yy in range(OY + 10, H - 2, 3):
    p.rect(KX0 + 10, yy, 60, 1, "#4a4f5b")
p.block(KX0 + 14, OY + 40, 44, 6, 14, C["steelL"], C["wall"])
p.txt(KX0 + 18, OY + 14, "하역장", F7, "#ffffff")


def desk(x, y, who, hat_col, screen_line=True):
    p.shadow(x + 2, y + 12, 40, 3)
    p.block(x, y, 40, 8, 6, "#8f5a3a", "#6b3f2c", "#a66b46")
    p.block(x + 12, y - 8, 16, 3, 8, C["steelL"], "#18202b")
    if screen_line:
        d.line([(x + 14, y - 2), (x + 18, y - 4), (x + 22, y - 3), (x + 26, y - 5)], fill=C["upL"])
    worker(hat_col, x + 12, y + 10)
    p.txt(x + 4, y + 26, who, F7, "#ffffff")


desk(KX0 + 86, OY + 22, "국내 담당", "green_idle")
desk(KX0 + 140, OY + 22, "미국 담당", "white_blink", False)
# 주문 데스크(지시서 더미)
p.block(KX0 + 196, OY + 22, 44, 8, 6, "#8f5a3a", "#6b3f2c", "#a66b46")
for k in range(3):
    p.ol(KX0 + 200 + k * 12, OY + 23 - k, 10, 7, "#ffffff", "#9aa0ad"); p.rect(KX0 + 201 + k * 12, OY + 24 - k, 8, 1, C["up"] if k != 1 else C["down"])
worker("yellow_idle", KX0 + 210, OY + 32)
p.txt(KX0 + 196, OY + 48, "주문 데스크", F7, "#ffffff")
p.txt(KX0 + 196, OY + 58, "대기 2건", F7, C["goldL"])
# 현황판(벽) — 국내 · 미국 따로(통화를 더하지 않는다)
for k, (t, v, r) in enumerate([("국내", "₩581만", 1.8), ("미국", "$2,254", 14.2)]):
    sx = KX0 + 252 + k * 74
    p.block(sx, OY + 12, 68, 3, 30, F["brass"], "#18202b")
    p.txt(sx + 4, OY + 16, f"{t} {v}", F7, "#ffffff", "#18202b")
    p.txt(sx + 4, OY + 27, pct(r), F9, rc(r), "#18202b")
# 사장 책상 · 사장(가운데 아래)
p.rect(KX0 + 262, OY + 52, 120, 40, "#7c2f2a"); p.rect(KX0 + 264, OY + 54, 116, 36, "#93403a")
p.rect(KX0 + 264, OY + 54, 116, 1, F["brass"])
p.shadow(KX0 + 298, OY + 68, 52, 3)
p.block(KX0 + 296, OY + 58, 52, 9, 6, "#7a4a2e", "#5a3420", "#94603c")
p.rect(KX0 + 300, OY + 59, 20, 6, "#2f5d48")
worker("white_idle", KX0 + 314, OY + 70)
p.txt(KX0 + 270, OY + 92, "사장실", F7, C["goldL"])
# 금고(₩ · $) · 배당 진열장
for k, cur in enumerate(["₩", "$"]):
    vx = KX0 + 410 + k * 36
    p.shadow(vx + 2, vx and OY + 50, 30, 3)
    p.block(vx, OY + 20, 30, 6, 26, C["steelL"], C["steelM"])
    d.ellipse((vx + 9, OY + 29, vx + 21, OY + 41), fill=OL); d.ellipse((vx + 10, OY + 30, vx + 20, OY + 40), fill=C["steel"])
    p.rect(vx + 14, OY + 33, 2, 5, OL)
    p.txt(vx + 11, OY + 50, cur, F7, C["goldL"])
p.txt(KX0 + 418, OY + 62, "현금 금고", F7, "#ffffff")
cx_ = KX0 + 492
p.block(cx_, OY + 18, 56, 4, 34, "#9fd8de", "#6fb6c2")
for k in range(7):
    p.block(cx_ + 5 + (k % 4) * 12, OY + 26 + (k // 4) * 10, 10, 2, 4, C["goldL"], C["gold"])
for k in range(0, 30, 7):
    d.line((cx_ + 8 + k, OY + 23, cx_ + 2 + k, OY + 50), fill="#cbeef2")
p.txt(cx_ + 4, OY + 56, "배당 진열장", F7, "#ffffff")
# 게시판(순위) · 시계 · 보기 설정
gx = KX0 + 560
p.block(gx, OY + 14, 70, 3, 38, F["corkD"] if "corkD" in F else C["corkD"], C["cork"])
for k, (t, col) in enumerate([("1 가나전자", C["up"]), ("2 삼성전자", C["up"]), ("3 SK하이닉스", C["down"])]):
    p.ol(gx + 4, OY + 19 + k * 11, 62, 10, C["paper"], C["paperD"]); p.rect(gx + 5, OY + 20 + k * 11, 2, 8, col)
    p.flat(gx + 9, OY + 20 + k * 11, t, F7, OL)
p.txt(gx + 4, OY + 56, "게시판 · 거래대금", F7, "#ffffff")
tx = KX0 + 640
d.ellipse((tx, OY + 14, tx + 22, OY + 36), fill=OL); d.ellipse((tx + 1, OY + 15, tx + 21, OY + 35), fill=F["brass"]); d.ellipse((tx + 3, OY + 17, tx + 19, OY + 33), fill=C["cream"])
p.rect(tx + 10, OY + 19, 1, 7, OL); p.rect(tx + 10, OY + 25, 5, 1, OL)
p.txt(tx - 2, OY + 40, "14:02", F7, "#ffffff")
p.block(tx + 34, OY + 18, 26, 4, 22, C["steelL"], C["navy"]); p.tile(6, 9, tx + 39, OY + 22)
p.txt(tx + 26, OY + 46, "보기 설정", F7, "#ffffff")
p.block(tx + 6, OY + 62, 12, 4, 10, "#5fae5a", "#3f8a45")      # 화분
p.block(KX0 + 240, OY + 70, 12, 4, 10, "#5fae5a", "#3f8a45")

p.save("mock-floor.png", "첫 화면 3판 — 공장 하나: 국내동 | 환전 통로 | 미국동 · 아래 사무동",
       "칸 = 업종(평가금액 순) · 라인 = 종목(명찰 네 숫자 + 더미 + 작업자) · 깃발 = 견학 · 미국동 어둑 = 장 마감 · 라인을 누르면 호가·차트")
