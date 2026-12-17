"""대응 설계(docs/DESIGN-MAP.md)대로 그린 목업 둘(2026-12-17) — 정지 그림만, 장면은 아직 안 바꾼다.

    .venv/Scripts/python web/art/mock_map.py   → screenshots/mock-park.png (단지 전경 L0) · screenshots/mock-plant.png (공장 안 L1)

종목·숫자는 전부 지어낸 예시다(주인 보유를 쓰지 않는다 — CLAUDE.md). 한글 글은 실제 화면에서는 DOM 이 맡을 자리다.
"""
import json
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).parent
ROOT = HERE.parents[1]
KEN = Image.open(HERE / "kenney" / "tiny-factory.png").convert("RGBA")
F7 = ImageFont.truetype(str(ROOT / "server/marketlens/factory/fonts/Galmuri7.ttf"), 8)
F9 = ImageFont.truetype(str(ROOT / "web/node_modules/galmuri/dist/Galmuri9.ttf"), 10)
F11 = ImageFont.truetype(str(ROOT / "web/node_modules/galmuri/dist/Galmuri11.ttf"), 24)
SHEETS = json.loads((ROOT / "web/public/sprites/sprites.json").read_text(encoding="utf-8"))
SHEETS = SHEETS.get("sheets") or SHEETS
LOGO = Image.open(ROOT / "web/public/sprites/p_logo.png").convert("RGBA")
LFR = SHEETS["p_logo"]["frames"]
WORK = Image.open(ROOT / "web/public/sprites/p_worker.png").convert("RGBA")
WFR = SHEETS["p_worker"]["frames"]

W, H, Z = 768, 408, 2
C = {
    "line": "#3f2631", "asph": "#4a4b52", "asph2": "#43444a", "asphD": "#3b3c42", "paint": "#e0b23a", "white": "#f6f6f6",
    "grass": "#4ba86d", "grassD": "#307e4d", "grassL": "#57b57a", "water": "#2f5f8a", "waterL": "#4a7fae", "waterD": "#264d73",
    "wallT": "#c2c7d0", "wallS": "#8b9bb4", "wallD": "#5a6988", "roof": "#7d8796", "roofL": "#959fae", "roofD": "#646d7b",
    "conc": "#aab0ba", "concS": "#9da3ae", "concL": "#b8bdc6", "ghost": "#5d5f68", "ghostL": "#6a6c75",
    "navy": "#262b44", "navy2": "#3e4e6e", "up": "#e05c3c", "upD": "#a8382a", "down": "#5b8bd0", "downD": "#3a5f99",
    "box": "#c8a480", "boxS": "#b48355", "tape": "#8f673f", "gold": "#fdbe53", "goldS": "#e38628",
    "steel": "#a6a9ae", "steelD": "#787a7e", "screen": "#37aaa5", "paper": "#ead4aa", "paperS": "#c9ad7e", "cream": "#fff4c9",
}


class Pic:
    def __init__(self, seed):
        self.img = Image.new("RGBA", (W, H), C["asph"])
        self.d = ImageDraw.Draw(self.img)
        self.r = random.Random(seed)

    def box(self, x, y, w, h, fill, edge=C["line"]):
        self.d.rectangle((x, y, x + w - 1, y + h - 1), fill=edge)
        self.d.rectangle((x + 1, y + 1, x + w - 2, y + h - 2), fill=fill)

    def text(self, x, y, s, font=F7, fill=C["white"]):
        self.d.text((x, y), s, font=font, fill=fill)

    def rtext(self, x, y, s, font=F7, fill=C["white"]):
        self.text(x - self.d.textlength(s, font=font), y, s, font, fill)

    def tile(self, cx, cy, x, y):
        self.img.alpha_composite(KEN.crop((cx * 16, cy * 16, cx * 16 + 16, cy * 16 + 16)), (x, y))

    def logo(self, sym, x, y, name):
        if sym in LFR:
            k = LFR.index(sym)
            self.img.alpha_composite(LOGO.crop((k * 13, 0, k * 13 + 13, 13)), (x, y))
        else:   # 모노그램 자리
            self.d.ellipse((x, y, x + 12, y + 12), fill=C["line"]); self.d.ellipse((x + 1, y + 1, x + 11, y + 11), fill=C["navy2"])
            self.text(x + 3, y + 2, name[0])

    def grain(self, x0, y0, x1, y1, n, cols):
        for _ in range(n):
            self.d.point((self.r.randrange(x0, x1), self.r.randrange(y0, y1)), fill=self.r.choice(cols))

    def worker(self, kind, x, y):
        k = WFR.index(kind)
        self.img.alpha_composite(WORK.crop((k * 16, 0, k * 16 + 16, 16)), (x, y))

    def crate(self, x, y, edge=C["tape"], body=C["box"]):
        self.box(x, y, 9, 7, body, edge); self.d.line((x + 4, y + 1, x + 4, y + 5), fill=edge)

    def save(self, name, title, sub):
        out = self.img.resize((W * Z, H * Z), Image.NEAREST)
        head = Image.new("RGBA", (W * Z, 56), "#15131b")
        hd = ImageDraw.Draw(head)
        hd.text((16, 6), title, font=F11, fill=C["gold"])
        hd.text((16, 34), sub, font=ImageFont.truetype(str(ROOT / "web/node_modules/galmuri/dist/Galmuri9.ttf"), 20), fill="#9da3ae")
        full = Image.new("RGBA", (W * Z, H * Z + 56)); full.alpha_composite(head, (0, 0)); full.alpha_composite(out, (0, 56))
        (ROOT / "screenshots").mkdir(exist_ok=True)
        full.save(ROOT / "screenshots" / name)
        print("screenshots/" + name, full.size)


def rate_col(r):
    return C["up"] if r > 0 else C["down"] if r < 0 else C["white"]


def pct(r):
    return f"{r:+.1f}%"


# ════════════════════════════════════════════════════════════════════════
# L0 단지 전경 — 업종 구역 → 평가금액 순, 국내·미국 단지는 환전 다리로
# ════════════════════════════════════════════════════════════════════════
def park():
    p = Pic(11)
    d = p.d
    p.grain(0, 0, W, H, 1600, [C["asph2"], C["asphD"]])

    # 강과 환전 다리(국내 | 미국)
    RX0, RX1 = 452, 492
    d.rectangle((RX0, 0, RX1, H), fill=C["water"])
    for _ in range(70):
        x, y = p.r.randrange(RX0 + 2, RX1 - 6), p.r.randrange(0, H)
        d.line((x, y, x + p.r.randrange(2, 5), y), fill=p.r.choice([C["waterL"], C["waterD"]]))
    for x in (RX0 - 4, RX1):
        d.rectangle((x, 0, x + 3, H), fill=C["grassD"]); d.rectangle((x + 1, 0, x + 2, H), fill=C["grass"])
    by = 196
    d.rectangle((RX0 - 4, by, RX1 + 3, by + 22), fill=C["line"]); d.rectangle((RX0 - 4, by + 1, RX1 + 3, by + 20), fill=C["steelD"])
    for x in range(RX0 - 2, RX1 + 2, 6):
        d.point((x, by + 2), fill=C["steel"]); d.point((x + 3, by + 19), fill=C["steel"])
    d.line((RX0 - 4, by + 10, RX1 + 3, by + 10), fill=C["paint"])
    # 돈 수레(환전이 나면 건넌다) · 톨게이트 요금판(환율)
    p.box(RX0 + 8, by + 3, 10, 6, C["gold"], C["goldS"]); d.point((RX0 + 10, by + 9), fill=C["line"]); d.point((RX0 + 15, by + 9), fill=C["line"])
    p.box(RX0 - 4, by + 28, 48, 26, C["navy"])
    p.text(RX0, by + 31, "환전 다리", F7, C["cream"])
    p.text(RX0, by + 42, "₩1,398", F7); p.text(RX0 + 32, by + 42, "▲", F7, C["up"])
    d.rectangle((RX0 + 18, by + 22, RX0 + 20, by + 28), fill=C["steelD"])

    def zone(x, y, w, h, name, rate):
        """업종 구역 — 노면 표시(점선 테) + 구역 간판(이름·섹터 오늘 등락 화살표)."""
        for xx in range(x, x + w, 4):
            d.point((xx, y), fill=C["paint"]); d.point((xx, y + h - 1), fill=C["paint"])
        for yy in range(y, y + h, 4):
            d.point((x, yy), fill=C["paint"]); d.point((x + w - 1, yy), fill=C["paint"])
        tw = d.textlength(name, font=F7) + 32
        p.box(x + 4, y - 6, int(tw), 12, C["navy"])
        p.text(x + 8, y - 5, name)
        p.text(x + 8 + d.textlength(name, font=F7) + 3, y - 5, ("▲" if rate > 0 else "▼"), F7, rate_col(rate))

    def plant(x, y, name, sym, val, rate, kind="stock"):
        """내 공장 — 지붕 + 로고 간판 + 옆 마당의 내 더미(높이 = 지금 가치 ÷ 산 값, 원금 6상자)."""
        d.rectangle((x + 2, y + 3, x + 57, y + 37), fill="#2f3036")            # 그림자
        p.box(x, y, 56, 34, C["roof"])
        for yy in range(y + 3, y + 33, 4):
            d.line((x + 2, yy, x + 53, yy), fill=C["roofD"])                       # 골함석 지붕 결
        d.rectangle((x + 1, y + 1, x + 54, y + 2), fill=C["roofL"])
        if kind == "etf":   # 조립 공장 — 지붕 위 깔때기 둘(여러 공장 부품을 담는다)
            for k in (40, 47):
                d.ellipse((x + k - 3, y + 6, x + k + 3, y + 12), fill=C["line"]); d.ellipse((x + k - 2, y + 7, x + k + 2, y + 11), fill=C["steel"])
        else:               # 생산 공장 — 굴뚝 하나
            p.box(x + 44, y + 5, 7, 7, C["steelD"]); d.rectangle((x + 46, y + 7, x + 48, y + 9), fill=C["line"])
        p.box(x + 3, y + 4, 17, 17, C["navy"]); p.logo(sym, x + 5, y + 6, name)
        d.rectangle((x + 22, y + 33, x + 33, y + 35), fill=C["paint"])          # 정문(아래)
        # 이름표(DOM 자리)
        p.box(x - 2, y + 38, 84, 20, C["navy"])
        p.text(x + 1, y + 39, name)
        p.text(x + 1, y + 48, val, F7, C["cream"]); p.rtext(x + 79, y + 48, pct(rate), F7, rate_col(rate))
        # 내 더미 — 옆 마당 팔레트
        px, py = x + 60, y + 2
        p.box(px - 1, py - 1, 22, 34, "#6b4a2e", "#3f2a1c")
        for yy in range(py + 2, py + 32, 5):
            d.line((px, yy, px + 19, yy), fill="#5a3d25")
        n = max(1, min(12, round(6 * (1 + rate / 100))))
        for k in range(n):
            cx, cy = px + (k % 2) * 10, py + 25 - (k // 2) * 5
            p.crate(cx, cy, C["tape"], "#dcbb8e")
            if k >= 6:
                d.line((cx + 1, cy + 1, cx + 7, cy + 1), fill=C["up"])
        d.line((px - 3, py + 15, px + 22, py + 15), fill=C["paint"])            # 원금선(6상자)

    def ghost(x, y, name):
        """이웃 공장 — 내가 안 가진 같은 업종 종목. 회색 실루엣, 더미·이름값 없음."""
        p.box(x, y, 40, 26, C["ghost"], "#45464d")
        for yy in range(y + 3, y + 24, 4):
            d.line((x + 2, yy, x + 37, yy), fill=C["ghostL"])
        p.text(x + 2, y + 28, name, F7, "#9da3ae")

    # ── 국내 단지 ──
    p.box(8, 6, 120, 22, C["navy"]); p.text(12, 8, "국내 단지 · 정규장", F7, C["cream"]); p.text(12, 17, "코스피 +0.8% 맑음", F7, C["up"])
    zone(10, 44, 434, 108, "반도체", 1.2)
    plant(20, 56, "삼성전자", "005930", "₩303만", 12.2)
    plant(116, 56, "가나전자", None, "₩41.0만", -3.1)
    ghost(218, 60, "SK하이닉스"); ghost(272, 60, "한미반도체"); ghost(326, 60, "리노공업")
    zone(10, 172, 212, 104, "자동차", -0.6)
    plant(20, 184, "현대차", "005380", "₩122만", -14.0)
    ghost(116, 188, "기아"); ghost(164, 188, "모비스")
    zone(232, 172, 212, 104, "금융", 0.4)
    plant(242, 184, "KB금융", "105560", "₩96.5만", 5.0)
    ghost(338, 188, "신한지주"); ghost(386, 188, "하나금융")
    zone(10, 296, 212, 100, "화학", -1.8)
    plant(20, 306, "다라화학", None, "₩18.2만", -9.8)
    ghost(116, 310, "LG화학"); ghost(164, 310, "롯데케미칼")

    # ── 미국 단지(비 — 나스닥 −1.1%) ──
    p.box(500, 6, 132, 22, C["navy"]); p.text(504, 8, "미국 단지 · 장 마감", F7, C["cream"]); p.text(504, 17, "나스닥 -1.1% 비", F7, C["down"])
    zone(500, 44, 260, 108, "반도체", -1.6)
    plant(510, 56, "엔비디아", "NVDA", "$812", 28.4)
    ghost(604, 60, "AMD"); ghost(652, 60, "브로드컴"); ghost(700, 60, "인텔")
    zone(500, 172, 260, 104, "소프트웨어", -0.9)
    plant(510, 184, "마이크로소프트", "MSFT", "$402", 7.7)
    ghost(604, 188, "오라클"); ghost(652, 188, "어도비")
    zone(500, 296, 150, 100, "지수 ETF", -0.7)
    plant(510, 306, "SPY", "SPY", "$1,040", 4.9, kind="etf")
    # 미국 단지 위 빗줄(하늘 = 시장 지표)
    for _ in range(260):
        x, y = p.r.randrange(496, W), p.r.randrange(30, H)
        d.line((x, y, x - 1, y + 3), fill="#8fb0d6")

    # ── 단지 공용: 사옥 · 게시판 · 시계탑 · 입구 안내도 · 보기 설정 ──
    hx, hy = 238, 296
    d.rectangle((hx + 2, hy + 3, hx + 207, hy + 101), fill="#2f3036")
    p.box(hx, hy, 206, 98, "#8f5a3a")
    for yy in range(hy + 3, hy + 96, 5):
        d.line((hx + 2, yy, hx + 203, yy), fill="#7b4c31")
    p.box(hx + 6, hy + 6, 108, 30, C["navy"])
    p.text(hx + 10, hy + 8, "사옥 · 내 계좌", F7, C["cream"])
    p.text(hx + 10, hy + 19, "₩581만 · $2,254", F7)
    for k, (t, c) in enumerate([("금고", C["steel"]), ("장부", C["paper"]), ("데스크", "#6b3f2c")]):
        p.box(hx + 6 + k * 36, hy + 44, 32, 24, c); p.text(hx + 9 + k * 36, hy + 70, t)
    # 게시판(랭킹) — 쪽지 넷
    gx, gy = hx + 122, hy + 6
    p.box(gx, gy, 78, 56, C["steel"]); p.text(gx + 3, gy + 2, "게시판 · 거래대금", F7, C["navy"])
    for k in range(4):
        p.box(gx + 3, gy + 12 + k * 10, 72, 9, C["white"], C["steelD"])
        d.rectangle((gx + 4, gy + 13 + k * 10, gx + 5, gy + 19 + k * 10), fill=C["up"] if k % 3 == 0 else C["down"])
        p.text(gx + 8, gy + 12 + k * 10, ["1 가나전자", "2 삼성전자", "3 SK하이닉스", "4 현대차"][k], F7, C["navy"])
    # 시계탑 + 근무표
    p.box(hx + 122, hy + 66, 36, 28, C["navy"]); d.ellipse((hx + 128, hy + 68, hx + 140, hy + 80), fill=C["cream"])
    d.line((hx + 134, hy + 74, hx + 134, hy + 70), fill=C["line"]); d.line((hx + 134, hy + 74, hx + 137, hy + 74), fill=C["line"])
    p.text(hx + 124, hy + 82, "14:02", F7, C["cream"])
    # 보기 설정 판
    p.box(hx + 162, hy + 66, 40, 28, C["paper"], C["paperS"]); p.text(hx + 164, hy + 68, "보기", F7, C["navy"]); p.text(hx + 164, hy + 78, "설정", F7, C["navy"])
    # 미국 단지 빈 구역 한 칸 = 입구 안내도(전체 종목·검색 → 새 공장 터)
    p.box(664, 306, 92, 52, C["paper"], C["paperS"])
    p.text(668, 308, "단지 안내도", F7, C["navy"]); p.text(668, 320, "종목 찾기 →", F7, C["navy"]); p.text(668, 332, "빈 터에 새 공장", F7, "#6b5040")

    p.save("mock-park.png", "단지 전경(L0) — 업종 구역 → 평가금액 순 · 국내 | 환전 다리 | 미국",
           "회색 = 안 가진 같은 업종(이웃 공장) · 공장 옆 더미 = 지금 가치 ÷ 산 값(노란 선 = 원금) · 예시 종목·숫자는 지어낸 것")


# ════════════════════════════════════════════════════════════════════════
# L1 공장 안 — 정문 대기열(호가) · 차단기 · 벨트(체결) · 생산 일지판(차트) · 내 창고
# ════════════════════════════════════════════════════════════════════════
def plant_inside():
    p = Pic(23)
    d = p.d
    p.grain(0, 0, W, H, 900, [C["asph2"], C["asphD"]])
    GX = 262                                    # 정문 벽(세로)

    # ── 바깥: 정문 대기열 — 위 = 팔려는 줄(매도호가, 높은 값이 위), 아래 = 사려는 줄(매수호가) ──
    ASK = [(72800, 3), (72700, 5), (72600, 2), (72500, 6), (72400, 4)]      # (가격, 잔량 트럭 수)
    BID = [(72300, 7), (72200, 3), (72100, 5), (72000, 9), (71900, 2)]
    LANE = 22
    y0 = 40

    def truck(x, y, cargo, cargoS, mine=False):
        for wx in (x + 3, x + 22):
            d.rectangle((wx, y - 1, wx + 4, y), fill="#1d1d22"); d.rectangle((wx, y + 13, wx + 4, y + 14), fill="#1d1d22")
        p.box(x, y, 26, 14, cargo, C["line"] if not mine else C["goldS"])
        for k in range(x + 4, x + 24, 6):
            d.line((k, y + 2, k, y + 11), fill=cargoS)
        p.box(x + 26, y + 2, 9, 10, C["gold"] if mine else "#dee2e9"); d.rectangle((x + 31, y + 4, x + 33, y + 9), fill=C["screen"])

    lanes = [(pr, n, "ask") for pr, n in ASK] + [(pr, n, "bid") for pr, n in BID]
    for i, (pr, n, side) in enumerate(lanes):
        y = y0 + i * LANE + (14 if side == "bid" else 0)
        d.rectangle((0, y - 3, GX - 1, y + 17), fill=C["asph"] if i % 2 else C["asph2"])
        for x in range(4, GX - 40, 12):
            d.point((x, y + 18), fill=C["white"])
        p.box(2, y + 1, 42, 12, C["navy"]); p.rtext(42, y + 2, f"{pr:,}", F7, C["down"] if side == "ask" else C["up"])
        cargo, cargoS = ((C["down"], C["downD"]) if side == "ask" else (C["up"], C["upD"]))
        for k in range(n):
            x = GX - 44 - k * 38
            if x < 48:
                p.text(50, y + 3, f"+{n - k}", F7, C["white"]); break
            mine = side == "bid" and pr == 72100 and k == 2
            truck(x, y, C["gold"] if mine else cargo, C["goldS"] if mine else cargoS, mine)
    # 호가 차이 = 두 줄 사이 노란 중앙 분리대
    my = y0 + 5 * LANE
    d.rectangle((0, my - 1, GX - 1, my + 9), fill=C["asphD"])
    for x in range(0, GX, 8):
        d.rectangle((x, my + 3, x + 4, my + 5), fill=C["paint"])
    p.box(50, my - 1, 76, 11, C["navy"]); p.text(53, my, "호가 차이 100원", F7, C["cream"])
    # 내 트럭 말(DOM)
    ly = y0 + 9 * LANE + 14
    p.box(50, ly + 1, 112, 12, C["gold"], C["goldS"])
    p.text(53, ly + 2, "금색 = 내 매수 10주 · 줄 섬", F7, C["navy"])

    # ── 정문 벽 · KRX 정문(가운데) · NXT 옆문(아래) · 차단기 ──
    d.rectangle((GX, 0, GX + 7, H), fill=C["line"]); d.rectangle((GX + 1, 0, GX + 6, H), fill=C["wallT"])
    gy0, gy1 = my - 28, my + 36
    d.rectangle((GX, gy0, GX + 7, gy1), fill=C["conc"])
    d.rectangle((GX + 2, gy0 - 2, GX + 5, gy0), fill=C["line"]); d.rectangle((GX + 2, gy1, GX + 5, gy1 + 2), fill=C["line"])
    # 차단기(올라감 = 통과 가능) — 기둥 + 세운 막대
    p.box(GX - 8, gy0 - 8, 7, 7, C["steelD"]); d.rectangle((GX - 6, gy0 - 30, GX - 4, gy0 - 8), fill=C["up"])
    for k in range(gy0 - 30, gy0 - 8, 6):
        d.rectangle((GX - 6, k, GX - 4, k + 2), fill=C["white"])
    d.ellipse((GX - 7, gy0 - 36, GX - 3, gy0 - 32), fill=C["grass"])        # 초록 불
    p.box(GX + 10, gy0 - 2, 30, 11, C["navy"]); p.text(GX + 13, gy0 - 1, "KRX", F7, C["cream"])
    ny = 330
    d.rectangle((GX, ny, GX + 7, ny + 22), fill=C["conc"])
    p.box(GX + 10, ny + 5, 30, 11, C["navy"]); p.text(GX + 13, ny + 6, "NXT", F7, C["cream"])
    # 정문 위 가격판(상한가 철판 / 가격 / 하한가 철판)
    p.box(GX - 96, 2, 90, 34, C["navy"])
    d.rectangle((GX - 94, 4, GX - 9, 6), fill=C["steel"]); d.rectangle((GX - 94, 32, GX - 9, 34), fill=C["steel"])
    p.text(GX - 92, 8, "72,400", F9, C["up"]); p.text(GX - 92, 21, "+1.8% · 15:59", F7, C["up"])
    # 정문 옆: 머릿돌 · 경고판 · 공문
    p.box(GX - 60, 370, 26, 18, C["concS"], C["steelD"]); p.text(GX - 58, 374, "1975", F7, C["navy"])
    p.box(GX - 30, 366, 24, 24, C["cream"], C["paint"]); p.text(GX - 25, 373, "과열", F7, C["navy"])
    p.box(GX - 134, 366, 70, 24, C["paper"], C["paperS"]); p.text(GX - 131, 368, "공문", F7, C["navy"]); p.text(GX - 131, 378, "무상증자 12/03", F7, "#6b5040")

    # ── 안: 콘크리트 바닥 ──
    IX = GX + 8
    d.rectangle((IX, 0, W, H), fill=C["conc"])
    for yy in range(0, H, 24):
        d.line((IX, yy, W, yy), fill=C["concS"])
    for xx in range(IX, W, 24):
        d.line((xx, 0, xx, H), fill=C["concS"])
    p.grain(IX, 0, W, H, 400, [C["concS"], C["concL"]])

    # 체결 벨트: 정문 → 오른쪽 하역장(시장 체결) / 내 체결만 내 창고로
    belt_y = my - 4
    for x in range(IX, 600, 16):
        p.tile(2, 2, x, belt_y)
    for k, (c, cs) in enumerate([(C["up"], C["upD"]), (C["box"], C["tape"]), (C["down"], C["downD"]), (C["up"], C["upD"])]):
        p.crate(IX + 18 + k * 64, belt_y + 3, cs, c)
    p.worker("orange_idle", IX + 120, belt_y + 16)
    p.box(600, belt_y - 6, 40, 28, C["asphD"]); p.text(604, belt_y + 2, "하역장", F7, C["cream"])

    # 생산 일지판(차트) — 벽 큰 판, 하루 = 상자 탑, 크레인 줄 = 고가~저가, 아래 = 거래량
    cx0, cy0, cw, ch = IX + 8, 8, 330, 132
    p.box(cx0, cy0, cw, ch, C["navy"])
    p.text(cx0 + 4, cy0 + 2, "생산 일지 · 일봉 30", F7, C["cream"])
    p.rtext(cx0 + cw - 4, cy0 + 2, "보기 설정에서 바꿈", F7, "#9da3ae")
    rr = random.Random(5)
    price = 66000.0
    bars = []
    for _ in range(30):
        o = price; c = o * (1 + rr.gauss(0.003, 0.018)); hi = max(o, c) * (1 + abs(rr.gauss(0, 0.007))); lo = min(o, c) * (1 - abs(rr.gauss(0, 0.007)))
        bars.append((o, hi, lo, c, rr.uniform(0.3, 1))); price = c
    lo_all = min(b[2] for b in bars); hi_all = max(b[1] for b in bars)
    py0, py1 = cy0 + 14, cy0 + 100

    def Y(v):
        return int(py1 - (v - lo_all) / (hi_all - lo_all) * (py1 - py0))
    for i, (o, hi, lo, c, v) in enumerate(bars):
        x = cx0 + 8 + i * 10
        col, colD = (C["up"], C["upD"]) if c >= o else (C["down"], C["downD"])
        d.line((x + 3, Y(hi), x + 3, Y(lo)), fill=C["steel"])               # 크레인 줄
        top, bot = min(Y(o), Y(c)), max(Y(o), Y(c))
        bot = max(bot, top + 2)
        for yy in range(top, bot, 3):                                       # 상자 탑(몸통)
            d.rectangle((x, yy, x + 6, min(yy + 2, bot)), fill=col)
            d.line((x, yy, x + 6, yy), fill=colD)
        vh = int(v * 22)
        d.rectangle((x, cy0 + ch - 4 - vh, x + 6, cy0 + ch - 5), fill=C["navy2"])   # 그날 트럭 수(거래량)
    # 평단선(내 매수 평균가)
    ay = Y(64600)
    for x in range(cx0 + 4, cx0 + cw - 4, 4):
        d.point((x, ay), fill=C["gold"])
    p.text(cx0 + cw - 60, ay - 9, "내 평단", F7, C["gold"])

    # 하루 기록판(날짜 도장, 움직이지 않음) — 손님 · 외국인 칸
    bx0 = cx0 + cw + 10
    p.box(bx0, 8, W - bx0 - 6, 70, C["paper"], C["paperS"])
    p.text(bx0 + 4, 10, "손님 기록 12/16", F7, C["navy"])
    for k, (who, v) in enumerate([("개인", -42), ("외국인", 61), ("기관", -19)]):
        yy = 24 + k * 16
        p.text(bx0 + 4, yy, who, F7, C["navy"])
        mid = bx0 + 70
        d.line((mid, yy - 1, mid, yy + 9), fill=C["paperS"])
        w_ = int(abs(v) / 2)
        if v > 0:
            d.rectangle((mid + 1, yy + 1, mid + w_, yy + 7), fill=C["up"])
        else:
            d.rectangle((mid - w_, yy + 1, mid - 1, yy + 7), fill=C["down"])
    p.box(bx0, 84, W - bx0 - 6, 52, C["paper"], C["paperS"])
    p.text(bx0 + 4, 86, "외국인 칸 12/16", F7, C["navy"])
    for k in range(20):                                                     # 한도까지 칸, 채운 만큼 상자
        x, y = bx0 + 6 + (k % 10) * 13, 100 + (k // 10) * 11
        if k < 11:
            p.crate(x, y)
        else:
            d.rectangle((x, y, x + 8, y + 6), outline=C["paperS"])
    p.text(bx0 + 4, 124, "한도의 54%", F7, "#6b5040")

    # 내 창고 — 더미(평가 ÷ 원금), 원금선, 수익률 센서(감시 중 노란 불), 판매 가능 꼬리표
    wx, wy = IX + 40, 236
    p.box(wx - 8, wy - 8, 210, 150, "#7d6a4f", "#3f2a1c")
    for yy in range(wy - 4, wy + 140, 6):
        d.line((wx - 6, yy, wx + 199, yy), fill="#735f45")
    p.box(wx - 6, wy - 6, 60, 11, C["navy"]); p.text(wx - 3, wy - 5, "내 창고 · 42주", F7, C["cream"])
    base_y = wy + 120
    n = 8                                                                   # 6 = 원금, 8 = +33% 예시

    def big(x, y, solid):
        if solid:
            p.box(x, y, 16, 12, "#dcbb8e", C["goldS"]); d.line((x + 8, y + 1, x + 8, y + 10), fill=C["goldS"]); d.line((x + 1, y + 1, x + 14, y + 1), fill=C["cream"])
        else:
            for xx in range(x, x + 16, 3):
                d.point((xx, y), fill=C["paperS"]); d.point((xx, y + 11), fill=C["paperS"])
    for k in range(12):
        big(wx + 20 + (k % 3) * 18, base_y - (k // 3) * 14, k < n)
    oy = base_y - 15                                                        # 두 줄(6상자) 위 = 원금
    d.line((wx + 14, oy, wx + 76, oy), fill=C["paint"]); p.text(wx + 78, oy - 4, "원금", F7, C["cream"])
    # 수익률 센서 기둥(익절 +40%)
    sx = wx + 10
    d.rectangle((sx, base_y - 40, sx + 1, base_y + 6), fill=C["steelD"])
    d.rectangle((sx - 2, base_y - 26, sx + 3, base_y - 23), fill=C["gold"])
    p.text(wx - 4, base_y - 52, "센서 +40% 감시", F7, C["cream"])
    # 손익판
    p.box(wx + 104, wy + 8, 92, 40, C["navy"])
    p.text(wx + 108, wy + 10, "평가 ₩304만", F7); p.text(wx + 108, wy + 21, "+₩75.9만", F7, C["up"]); p.text(wx + 108, wy + 32, "+33.2%", F9, C["up"])
    # 통행료 영수증 · 배당 동전
    p.box(wx + 104, wy + 56, 44, 26, C["white"], C["steelD"]); p.text(wx + 107, wy + 58, "수수료", F7, C["navy"]); p.text(wx + 107, wy + 69, "0.015%", F7, C["navy"])
    for k in range(3):
        d.ellipse((wx + 160 + k * 9, wy + 64, wx + 167 + k * 9, wy + 71), fill=C["goldS"]); d.ellipse((wx + 161 + k * 9, wy + 64, wx + 166 + k * 9, wy + 69), fill=C["gold"])
    p.text(wx + 156, wy + 74, "배당", F7, C["cream"])
    # 내 체결 금 테 상자가 벨트에서 창고로 내려오는 갈래
    for y in range(belt_y + 16, wy - 8, 16):
        p.tile(4, 4, wx + 62, y)
    p.crate(wx + 65, belt_y + 30, C["goldS"], "#dcbb8e")

    # 로봇팔 둘(프로그램매매, 하루 단위 → 쉬는 자세) · 빌린 상자 판
    rx = 520
    for k, t in enumerate(["차익", "비차익"]):
        x = rx + k * 60
        p.box(x, 236, 16, 16, C["steelD"]); d.line((x + 8, 236, x + 8, 222), fill=C["steel"], width=3); d.line((x + 8, 222, x + 20, 216), fill=C["steel"], width=3)
        p.text(x, 256, t, F7, C["navy"])
    p.box(rx, 280, 112, 40, C["paper"], C["paperS"])
    p.text(rx + 4, 282, "로봇팔 12/16", F7, C["navy"]); p.text(rx + 4, 294, "순매수 +3.1만 주", F7, C["up"])
    p.text(rx + 4, 306, "(켜고 끄기: 보기 설정)", F7, "#6b5040")
    p.box(rx, 330, 112, 40, C["paper"], C["paperS"])
    p.text(rx + 4, 332, "빌린 상자 12/16", F7, C["navy"]); p.text(rx + 4, 344, "공매도 비중 2.4%", F7, C["navy"])

    p.save("mock-plant.png", "공장 안(L1) — 가나전자(예시): 정문 대기열 = 호가 · 벨트 = 체결 · 일지판 = 차트 · 내 창고",
           "위 줄 = 팔려는 트럭(매도호가) · 아래 줄 = 사려는 트럭(매수호가) · 짐 = 잔량 · 금색 = 내 주문 · 기록판은 하루 단위(날짜 도장)")


park()
plant_inside()
