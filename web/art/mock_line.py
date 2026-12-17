"""라인 상세 목업(2026-12-17) — 첫 화면(mock_floor.py)에서 라인 하나를 누르면 나오는 화면. 같은 그림체(녹색 에폭시·벽돌·놋쇠·Kenney 3/4).

    .venv/Scripts/python web/art/mock_line.py   → screenshots/mock-line.png

흐름 하나로 읽히게: 호가 선반(가격 층마다 상자 = 잔량) → 기계(현재가) → 체결 벨트 → 하역장 / 내 체결만 내 더미로.
깊이: 벽 = 차트(일지판), 바닥 = 지금 움직이는 것(호가·체결·내 몫), 아래 서랍 = 하루 기록(한 번 더 열어 본다).
2판의 「정문 앞 트럭 줄」은 설명을 읽어야 했다 → 실제 호가창처럼 위아래로 읽히는 선반으로 바꿨다.
종목·숫자는 지어낸 예시다.
"""
import random

from PIL import Image

from mock_map import C, F7, F9, F11, OL, Pic, W, H, pct, rc, ROOT, SHEETS

WORK = Image.open(ROOT / "web/public/sprites/p_worker.png").convert("RGBA")
WFR = SHEETS["p_worker"]["frames"]
F = {
    "floor": "#6f9a6a", "floorL": "#7eaa78", "floorD": "#628b5d",
    "brick": "#a5513c", "brickL": "#bd6a50", "brickD": "#7f3b2b", "mortar": "#8e4636",
    "wood": "#a8713f", "woodL": "#bb8450", "woodD": "#8d5c32",
    "brass": "#d4a64a", "brassD": "#a47a2c", "tag": "#f6ecd2", "tagD": "#d8c7a0",
    "mach": "#4d6f8a", "machL": "#6d90ab", "machD": "#3a566d",
}
p = Pic(41, F["floor"])
d = p.d


def worker(kind, x, y):
    k = WFR.index(kind)
    p.img.alpha_composite(WORK.crop((k * 16, 0, k * 16 + 16, 16)), (x, y))


def box(x, y, w, top, front, cT, cF, edge=None):
    p.block(x, y, w, top, front, cT, cF)
    if edge:
        p.rect(x + w // 2, y + top, 1, front - 1, edge)


# ── 북쪽 벽(3/4 앞면, 벽돌) ──
WALL = 118
p.rect(0, 0, W, WALL, F["brick"])
for yy in range(0, WALL, 6):
    p.rect(0, yy, W, 1, F["mortar"])
    off = 0 if (yy // 6) % 2 else 6
    for xx in range(off, W, 12):
        p.rect(xx, yy, 1, 6, F["mortar"])
p.grain(0, 0, W, WALL, 900, [F["brickL"], F["brickD"]])
p.rect(0, WALL - 4, W, 4, F["brickD"]); p.rect(0, WALL, W, 2, OL)

# 바닥
p.rect(0, WALL + 2, W, H - WALL - 2, F["floor"])
for yy in range(WALL + 2, H, 24):
    p.rect(0, yy, W, 1, F["floorD"])
for xx in range(0, W, 32):
    p.rect(xx, WALL + 2, 1, H - WALL - 2, F["floorD"])
p.grain(0, WALL + 2, W, H, 3000, [F["floorL"], F["floorD"]])

# ── 벽: 생산 일지판(차트) — 놋쇠 테, 기간 꼬리표(보기 설정) ──
cx0, cy0, cw, ch = 12, 8, 470, 102
p.rect(cx0 + 3, cy0 + ch, cw, 3, F["brickD"])
p.ol(cx0, cy0, cw, ch, F["brass"]); p.rect(cx0 + 3, cy0 + 3, cw - 6, ch - 6, OL); p.rect(cx0 + 4, cy0 + 4, cw - 8, ch - 8, "#1d2230")
for (rx, ry) in [(1, 1), (cw - 2, 1), (1, ch - 2), (cw - 2, ch - 2), (cw // 2 + 9, 1), (cw // 3 - 7, ch - 2)]:
    d.point((cx0 + rx, cy0 + ry), fill=F["tag"])
p.flat(cx0 + 8, cy0 + 6, "생산 일지", F7, "#8a90a8")
for k, t in enumerate(["1분", "일", "주"]):          # 기간 꼬리표(토스 캔들 = 1분·일, 주 = 서버가 묶음)
    x = cx0 + 60 + k * 26
    p.block(x, cy0 + 4, 22, 2, 9, F["brass"] if t == "일" else "#5a6070", F["tag"] if t == "일" else "#3a4050")
    p.flat(x + 5, cy0 + 4, t, F7, OL if t == "일" else "#b0b6c4")
p.flat(cx0 + cw - 78, cy0 + 6, "30개 · 보기 설정", F7, "#8a90a8")
rr = random.Random(5)
price, bars = 66000.0, []
for _ in range(40):
    o = price; c = o * (1 + rr.gauss(0.003, 0.018)); hi = max(o, c) * (1 + abs(rr.gauss(0, 0.007))); lo = min(o, c) * (1 - abs(rr.gauss(0, 0.007)))
    bars.append((o, hi, lo, c, rr.uniform(0.25, 1))); price = c
bars = bars[-30:]
k_ = 72400 / bars[-1][3]                                            # 마지막 종가 = 현재가(예시끼리 맞춘다)
bars = [(o * k_, h * k_, l * k_, c * k_, v) for o, h, l, c, v in bars]
lo_all, hi_all = min(b[2] for b in bars), max(b[1] for b in bars)
py0, py1 = cy0 + 20, cy0 + 76


def Y(v):
    return int(py1 - (v - lo_all) / (hi_all - lo_all) * (py1 - py0))


for i, (o, hi, lo, c, v) in enumerate(bars):
    x = cx0 + 14 + i * 15
    col, colD = (C["up"], C["upD"]) if c >= o else (C["down"], C["downD"])
    p.rect(x + 5, Y(hi), 1, Y(lo) - Y(hi) + 1, "#7e869c")           # 크레인 줄(고가~저가)
    top, bot = min(Y(o), Y(c)), max(Y(o), Y(c)) + 1
    bot = max(bot, top + 3)
    for yy in range(top, bot, 3):                                   # 상자 탑(시가~종가)
        p.rect(x + 1, yy, 9, 2, col); p.rect(x + 1, yy + 2, 9, 1, colD)
    vh = int(v * 14)
    p.rect(x + 2, cy0 + ch - 7 - vh, 7, vh, "#363e5a")             # 그날 트럭 수(거래량)
ay = Y(74700)
for x in range(cx0 + 6, cx0 + cw - 6, 3):
    d.point((x, ay), fill=C["gold"])
p.txt(cx0 + cw - 48, ay - 10, "내 평단", F7, C["goldL"], "#1d2230")

# 벽 오른쪽: 경고판 · 공문 · 머릿돌 명판 · 업종 명찰
wx = 498
d.polygon([(wx + 12, 10), (wx + 25, 33), (wx - 1, 33)], fill=OL)
d.polygon([(wx + 12, 13), (wx + 22, 31), (wx + 2, 31)], fill=C["hazard"])
p.rect(wx + 12, 19, 1, 6, OL); p.rect(wx + 12, 27, 1, 2, OL)
p.txt(wx - 6, 36, "단기과열", F7, C["hazard"])
p.txt(wx - 6, 46, "~12/20", F7, "#ffffff")
p.ol(wx + 40, 8, 74, 56, C["cork"], C["corkD"])
p.ol(wx + 45, 13, 40, 26, C["paper"], C["paperD"]); d.ellipse((wx + 63, 11, wx + 67, 15), fill=C["up"])
p.flat(wx + 48, 16, "무상증자", F7, OL); p.flat(wx + 48, 26, "12/03", F7, "#6b5040")
p.ol(wx + 88, 15, 22, 22, C["paper"], C["paperD"]); d.ellipse((wx + 97, 13, wx + 101, 17), fill=C["down"])
p.txt(wx + 46, 44, "공문 · DART", F7, "#ffffff")
p.block(wx + 124, 8, 134, 2, 30, F["brass"], F["tag"])
p.flat(wx + 129, 11, "가나전자 · 반도체", F7, OL)
p.flat(wx + 129, 21, "KOSPI · 상장 1975", F7, "#6b5a40")
p.block(wx + 124, 46, 134, 2, 18, "#5a6070", "#3a4050")
p.flat(wx + 129, 49, "KRX 정문 · NXT 옆문 열림", F7, "#dfe3ea")
p.block(wx + 40, 72, 218, 2, 34, "#5a6070", "#2a2f45")
p.flat(wx + 46, 75, "업종 오늘 +1.2%", F7, C["upL"]); p.flat(wx + 140, 75, "시총 순위 14위", F7, "#dfe3ea")
p.flat(wx + 46, 87, "이웃: SK하이닉스 · 한미반도체", F7, "#b0b6c4")
p.flat(wx + 46, 97, "누르면 그 공장으로", F7, "#8a90a8")

# ── 바닥: 호가 선반 → 기계 → 체결 벨트 → 하역장 / 내 더미 ──
RX, RY = 14, 132
ROW = 16
ASK = [(72800, 3), (72700, 6), (72600, 2), (72500, 5), (72400, 4)]
BID = [(72300, 7), (72200, 3), (72100, 5), (72000, 9), (71900, 2)]
# 선반 틀(3/4 — 윗판 + 기둥)
p.shadow(RX + 4, RY + 4, 196, 10 * ROW + 14)
p.rect(RX, RY - 4, 196, 10 * ROW + 14, OL)
p.rect(RX + 1, RY - 3, 194, 10 * ROW + 12, "#5a6070")
for i in range(10):
    pr, n = (ASK + BID)[i]
    ask = i < 5
    y = RY + i * ROW + (6 if not ask else 0)
    p.rect(RX + 2, y + ROW - 2, 192, 2, C["steelL"]); p.rect(RX + 2, y + ROW, 192, 1, OL)       # 선반 판
    p.block(RX + 4, y + 2, 40, 2, 10, F["brass"], F["tag"])
    p.flat(RX + 7, y + 3, f"{pr:,}", F7, C["downD"] if ask else C["upD"])
    for k in range(n):
        bx = RX + 48 + k * 15
        mine = (not ask) and pr == 72100 and k == 4
        if mine:
            box(bx, y + 3, 13, 3, 8, C["goldL"], C["gold"], C["goldD"])
        else:
            box(bx, y + 3, 13, 3, 8, C["downL"] if ask else C["upL"], C["down"] if ask else C["up"], C["downD"] if ask else C["upD"])
# 가운데 틈 = 호가 차이 / 맨 앞 두 층이 만나는 자리 → 기계로 가는 미끄럼판
gy = RY + 5 * ROW
p.rect(RX + 2, gy, 192, 6, "#2a2f45")
for x in range(RX + 4, RX + 192, 6):
    p.rect(x, gy + 2, 3, 1, C["paint"])
p.txt(RX + 4, RY - 16, "호가 선반 · 위 팔려는 쪽 / 아래 사려는 쪽", F7, "#ffffff")
p.txt(RX + 120, RY + 7 * ROW + 6 + 4, "← 금색 = 내 매수", F7, C["goldL"], OL)
p.txt(RX + 100, gy - 1, "호가 차이 100원", F7, C["paint"], "#2a2f45")
worker("green_carry", RX + 198, gy - 14)

# 기계(크게) — 앞면 LED 현재가, 옆 상·하한 철판, VI 등
MX, MY = 236, 176
p.rect(RX + 196, gy, MX - RX - 196, 6, C["steelM"]); p.rect(RX + 196, gy, MX - RX - 196, 1, C["steelL"])   # 미끄럼판
p.shadow(MX + 4, MY + 64, 92, 6)
p.block(MX, MY, 90, 14, 56, F["machL"], F["mach"], "#86a8c1")
p.block(MX + 8, MY - 10, 22, 4, 12, C["steelL"], C["steelM"])
p.block(MX + 60, MY - 6, 14, 3, 8, C["steelL"], C["steelM"])
p.logo("000660" if False else None, MX + 38, MY + 2, "가")
p.rect(MX + 6, MY + 18, 78, 30, OL); p.rect(MX + 7, MY + 19, 76, 28, "#16171f")
for yy in range(MY + 20, MY + 47, 2):
    p.rect(MX + 8, yy, 74, 1, "#1c1d27")
p.txt(MX + 10, MY + 20, "72,400", F11, C["led"], C["ledD"])
p.txt(MX + 10, MY + 35, "+1.8%  15:59", F7, C["led"], C["ledD"])
p.flat(MX + 6, MY + 52, "상한 94,100", F7, "#d3d9e3"); p.flat(MX + 6, MY + 61, "하한 50,700", F7, "#d3d9e3")
d.ellipse((MX + 76, MY + 52, MX + 84, MY + 60), fill=OL); d.ellipse((MX + 77, MY + 53, MX + 83, MY + 59), fill="#57e06a")
p.txt(MX + 64, MY + 62, "VI 없음", F7, "#ffffff")
worker("yellow_idle", MX + 36, MY + 72)

# 체결 벨트(기계 → 동쪽 하역장) + 영수증 띠(최근 체결)
BY = MY + 30
for x in range(MX + 90, 560, 16):
    p.tile(2, 2, x, BY)
sizes = [(9, C["upL"], C["up"]), (13, C["crateT"], C["crate"]), (7, C["downL"], C["down"]), (11, C["upL"], C["up"]), (9, C["downL"], C["down"])]
for k, (w_, t, f) in enumerate(sizes):
    box(MX + 100 + k * 40, BY + 2, w_, 3, 6, t, f)
p.txt(MX + 100, BY - 12, "체결 → 하역장 (상자 크기 = 수량)", F7, "#ffffff")
# 영수증 띠
rx_, ry_ = MX + 96, BY + 26
p.ol(rx_, ry_, 98, 58, "#fbfaf6", "#9aa0ad")
for k in range(0, 98, 4):
    d.point((rx_ + k, ry_ + 57), fill="#d8dbe1")
p.flat(rx_ + 4, ry_ + 2, "최근 체결", F7, OL)
for k, (t_, pr, q, up) in enumerate([("15:59:58", "72,400", "12", True), ("15:59:51", "72,300", "40", False), ("15:59:44", "72,400", "7", True), ("15:59:30", "72,400", "105", True)]):
    yy = ry_ + 12 + k * 10
    p.flat(rx_ + 4, yy, t_, F7, "#6b6f7a"); p.flat(rx_ + 50, yy, pr, F7, C["upD"] if up else C["downD"]); p.flat(rx_ + 84, yy, q, F7, OL)

# 하역장 문(동쪽)
p.rect(560, BY - 12, 20, 40, "#3a3f4b")
for yy in range(BY - 10, BY + 26, 3):
    p.rect(562, yy, 16, 1, "#4a4f5b")

# 내 체결 갈래 → 내 더미
for y in range(BY + 16, 330, 16):
    p.tile(4, 4, 528, y)
box(531, BY + 36, 9, 3, 6, C["goldL"], C["crate"], C["goldD"])

# 내 몫(오른쪽) — 명찰 네 숫자 크게 · 더미 · 원금 기둥 · 센서
PX0 = 596
p.block(PX0, 128, 160, 3, 44, F["brass"], F["tag"])
p.flat(PX0 + 6, 133, "가나전자 · 57주", F7, OL)
p.txt(PX0 + 6, 143, "₩41.0만", F11, OL, F["tag"])
p.flat(PX0 + 92, 147, pct(-3.1), F9, C["downD"])
p.flat(PX0 + 6, 160, "평단 74,700 · 판매 가능 57", F7, "#6b5a40")
# 더미
px, py = PX0 + 44, 318
p.shadow(px + 3, py + 6, 60, 5)
p.block(px, py, 56, 3, 5, "#a77b4f", "#86603c")
n = round(6 * (1 - 0.031))
for k in range(12):
    col, lay = k % 3, k // 3
    x, y = px + 3 + col * 17, py - 14 - lay * 15
    if k < n:
        p.block(x, y, 16, 5, 10, C["crateT"], C["crate"]); p.rect(x + 7, y + 5, 2, 9, C["crateD"]); p.rect(x + 1, y + 1, 14, 1, "#f6dcb0")
    else:
        for xx in range(x, x + 16, 3):
            d.point((xx, y + 14), fill="#4f6f4c"); d.point((xx, y + 5), fill="#4f6f4c")
mx = px - 16
p.rect(mx, py - 76, 3, 84, OL); p.rect(mx + 1, py - 75, 1, 82, C["steelL"])
for k in range(0, 76, 7):
    p.rect(mx + 3, py - k, 2, 1, OL)
oy = py - 14 - 15 - 1
p.rect(mx - 2, oy, 80, 2, C["paint"]); p.txt(px + 60, oy - 5, "원금", F7, C["paint"])
sy = py - 14 - 3 * 15 + 2
p.block(mx - 4, sy - 6, 10, 2, 5, C["steelL"], C["steelM"]); d.ellipse((mx - 1, sy - 4, mx + 2, sy - 1), fill=C["gold"])
p.txt(mx - 14, sy - 18, "센서 +40% 감시", F7, C["goldL"])
worker("white_idle", px + 62, py - 8)

# 주문 손잡이(사기 · 팔기) — 누르면 확인표(두 걸음)
OX, OY = 430, 290
p.shadow(OX + 3, OY + 36, 84, 4)
p.block(OX, OY, 84, 8, 28, C["steelL"], "#3a4050")
for k, (t, col, colD) in enumerate([("사기", C["up"], C["upD"]), ("팔기", C["down"], C["downD"])]):
    x = OX + 10 + k * 38
    p.rect(x + 7, OY - 10, 3, 18, OL); p.rect(x + 8, OY - 9, 1, 16, C["steelL"])
    d.ellipse((x + 3, OY - 16, x + 13, OY - 6), fill=OL); d.ellipse((x + 4, OY - 15, x + 12, OY - 7), fill=col); d.point((x + 6, OY - 13), fill="#ffffff")
    p.flat(x + 1, OY + 12, t, F7, "#ffffff")
p.txt(OX, OY + 40, "→ 확인표(두 걸음)", F7, "#ffffff")

# ── 아래 서랍: 하루 기록(한 번 더 연다) — 꼬리표 여섯, 하나 열림 ──
DY = 352
p.rect(0, DY, W, H - DY, OL); p.rect(1, DY + 1, W - 2, H - DY - 2, F["wood"])
for yy in range(DY + 4, H, 5):
    p.rect(1, yy, W - 2, 1, F["woodD"])
p.rect(1, DY + 1, W - 2, 2, F["woodL"])
tabs = ["손님 기록", "외국인 칸", "로봇팔", "빌린 상자", "외상 장부", "대여 창고"]
for k, t in enumerate(tabs):
    x = 10 + k * 72
    on = k == 0
    p.block(x, DY - 12, 66, 2, 12, F["brass"] if on else F["brassD"], F["tag"] if on else F["tagD"])
    p.flat(x + 6, DY - 10, t, F7, OL if on else "#5a4a32")
p.flat(10 + 6 * 72 + 6, DY - 6, "날짜 도장 12/16 · 하루 단위라 움직이지 않음", F7, "#ffffff")
p.ol(10, DY + 6, 420, 48, F["tag"], F["tagD"])
for k, (who, v) in enumerate([("개인", -42), ("외국인", 61), ("기관", -19), ("기타법인", 3)]):
    x = 18 + k * 104
    p.flat(x, DY + 10, who, F7, OL)
    mid = x + 48
    p.rect(mid, DY + 22, 1, 22, F["tagD"])
    hgt = max(2, int(abs(v) / 4))
    if v > 0:
        p.rect(mid + 2, DY + 44 - hgt, 10, hgt, C["up"])
    else:
        p.rect(mid - 12, DY + 44 - hgt, 10, hgt, C["down"])
    p.flat(x, DY + 34, f"{v:+d}만주", F7, C["upD"] if v > 0 else C["downD"])
d.ellipse((392, DY + 12, 422, DY + 42), outline=C["up"])
p.flat(399, DY + 22, "12/16", F7, C["up"])

p.save("mock-line.png", "라인 상세(가나전자, 예시) — 호가 선반 → 기계(현재가) → 체결 벨트 → 하역장 · 내 체결만 내 더미로",
       "벽 = 차트(기간 꼬리표) · 바닥 = 지금 움직이는 것 · 아래 서랍 = 하루 기록(꼬리표를 눌러 연다) · 사기/팔기 손잡이 → 확인표")
