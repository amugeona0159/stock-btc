"""대응 설계(docs/DESIGN-MAP.md)대로 그린 목업 둘(2026-12-17, 2판) — 정지 그림만, 장면은 아직 안 바꾼다.

    .venv/Scripts/python web/art/mock_map.py   → screenshots/mock-park.png (단지 전경 L0) · screenshots/mock-plant.png (공장 안 L1)

1판은 납작한 사각형 + 남색 글상자라 표 화면처럼 읽혔다(사용자: "다시 해"). 2판은 Kenney Tiny Factory(CC0)와 같은 3/4 시점 —
윗면 밝게 · 앞면 어둡게 · 1px 진한 외곽선 — 으로 물건마다 두께를 주고, 글은 도로 페인트·간판·클립보드처럼 물건 위에 싣는다.
종목·숫자는 전부 지어낸 예시다(주인 보유를 쓰지 않는다 — CLAUDE.md). 한글 글은 실제 화면에서는 DOM 이 맡을 자리다.
"""
import json
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFont

HERE = Path(__file__).parent
ROOT = HERE.parents[1]
KEN = Image.open(HERE / "kenney" / "tiny-factory.png").convert("RGBA")
GAL = ROOT / "web/node_modules/galmuri/dist"
F7 = ImageFont.truetype(str(ROOT / "server/marketlens/factory/fonts/Galmuri7.ttf"), 8)
F9 = ImageFont.truetype(str(GAL / "Galmuri9.ttf"), 10)
F11 = ImageFont.truetype(str(GAL / "Galmuri11.ttf"), 12)
SHEETS = json.loads((ROOT / "web/public/sprites/sprites.json").read_text(encoding="utf-8"))
SHEETS = SHEETS.get("sheets") or SHEETS
LOGO = Image.open(ROOT / "web/public/sprites/p_logo.png").convert("RGBA")
LFR = SHEETS["p_logo"]["frames"]

W, H, Z = 768, 408, 2
OL = "#3f2631"                                  # Kenney 외곽선
C = {
    "grass": "#5fae5a", "grassD": "#4a9548", "grassL": "#78c06a", "dirt": "#b98a5e", "dirtD": "#a27650",
    "asph": "#555b68", "asphD": "#4a4f5b", "asphL": "#636a78", "curb": "#c9ccd2", "curbD": "#9fa3ad", "paint": "#f2d16b", "white": "#f4f4f4",
    "pave": "#b9bcc4", "paveD": "#a9adb6", "paveL": "#c8cbd2",
    "water": "#3b78b0", "waterD": "#2f6698", "waterL": "#5d97c8",
    "steelL": "#d3d9e3", "steel": "#aab4c4", "steelM": "#8b9bb4", "steelD": "#5a6988",
    "roofA": "#8b9bb4", "roofAL": "#a9b6c9", "roofAD": "#6f7f9b",
    "roofB": "#4f9a96", "roofBL": "#6ab3ac", "roofBD": "#3d7c79",
    "roofH": "#b4573f", "roofHL": "#cc6e52", "roofHD": "#8e4231",
    "wall": "#e6e1d6", "wallD": "#c8c1b2", "glass": "#7fc3d6", "glassD": "#5a9db5",
    "up": "#e2483a", "upD": "#ad3328", "upL": "#f07a68", "down": "#3f7fd6", "downD": "#2d5fa6", "downL": "#6fa2e8",
    "crate": "#dba86a", "crateT": "#ecc58e", "crateD": "#b9844d", "gold": "#ffc83d", "goldD": "#d99a1c", "goldL": "#ffe08a",
    "navy": "#2a2f45", "navyL": "#3c435f", "cream": "#fff3cf", "paper": "#f3ead6", "paperD": "#d9cba9", "cork": "#c08a5a", "corkD": "#a3714a",
    "hazard": "#f2c14e", "led": "#ff5a3c", "ledD": "#5a1c18",
}


class Pic:
    def __init__(self, seed, base):
        self.img = Image.new("RGBA", (W, H), base)
        self.d = ImageDraw.Draw(self.img)
        self.r = random.Random(seed)

    def rect(self, x, y, w, h, fill):
        if w > 0 and h > 0:
            self.d.rectangle((x, y, x + w - 1, y + h - 1), fill=fill)

    def ol(self, x, y, w, h, fill, edge=OL):
        self.rect(x, y, w, h, edge); self.rect(x + 1, y + 1, w - 2, h - 2, fill)

    def block(self, x, y, w, top, front, cTop, cFront, cTopL=None, edge=OL):
        """3/4 상자 — 윗면(top) + 앞면(front). 외곽선 1px, 윗면 맨 윗줄 밝게."""
        self.rect(x, y, w, top + front, edge)
        self.rect(x + 1, y + 1, w - 2, top - 1, cTop)
        if cTopL:
            self.rect(x + 1, y + 1, w - 2, 1, cTopL)
        self.rect(x + 1, y + top, w - 2, front - 1, cFront)
        self.rect(x + 1, y + top, w - 2, 1, edge)

    def shadow(self, x, y, w, h):
        lay = Image.new("RGBA", (W, H)); ImageDraw.Draw(lay).rectangle((x, y, x + w - 1, y + h - 1), fill=(20, 24, 40, 70))
        self.img.alpha_composite(lay)

    def txt(self, x, y, s, font=F7, fill="#ffffff", stroke=OL):
        self.d.text((x, y), s, font=font, fill=fill, stroke_width=1, stroke_fill=stroke)

    def ctxt(self, cx, y, s, font=F7, fill="#ffffff", stroke=OL):
        self.txt(int(cx - self.d.textlength(s, font=font) / 2), y, s, font, fill, stroke)

    def flat(self, x, y, s, font=F7, fill=OL):
        self.d.text((x, y), s, font=font, fill=fill)

    def tile(self, cx, cy, x, y, w=1, h=1):
        self.img.alpha_composite(KEN.crop((cx * 16, cy * 16, (cx + w) * 16, (cy + h) * 16)), (x, y))

    def logo(self, sym, x, y, name):
        if sym in LFR:
            k = LFR.index(sym); self.img.alpha_composite(LOGO.crop((k * 13, 0, k * 13 + 13, 13)), (x, y))
        else:
            self.d.ellipse((x, y, x + 12, y + 12), fill=OL); self.d.ellipse((x + 1, y + 1, x + 11, y + 11), fill=C["navyL"])
            self.flat(x + 3, y + 2, name[0], F7, "#ffffff")

    def grain(self, x0, y0, x1, y1, n, cols):
        for _ in range(n):
            self.d.point((self.r.randrange(x0, x1), self.r.randrange(y0, y1)), fill=self.r.choice(cols))

    def crate(self, x, y, top=C["crateT"], front=C["crate"], tape=C["crateD"]):
        """3/4 상자 9×8 — 윗면 3 · 앞면 5. 쌓으면 6px 씩 올라간다."""
        self.block(x, y, 9, 3, 5, top, front)
        self.rect(x + 4, y + 3, 1, 4, tape)

    def save(self, name, title, sub):
        out = self.img.resize((W * Z, H * Z), Image.NEAREST)
        head = Image.new("RGBA", (W * Z, 56), "#15131b")
        hd = ImageDraw.Draw(head)
        hd.text((16, 6), title, font=ImageFont.truetype(str(GAL / "Galmuri11.ttf"), 24), fill="#ffc83d")
        hd.text((16, 34), sub, font=ImageFont.truetype(str(GAL / "Galmuri9.ttf"), 20), fill="#9da3ae")
        full = Image.new("RGBA", (W * Z, H * Z + 56)); full.alpha_composite(head, (0, 0)); full.alpha_composite(out, (0, 56))
        (ROOT / "screenshots").mkdir(exist_ok=True)
        full.save(ROOT / "screenshots" / name)
        print("screenshots/" + name, full.size)


def rc(r):
    return C["upL"] if r > 0 else C["downL"] if r < 0 else "#ffffff"


def pct(r):
    return f"{r:+.1f}%"


# ════════════════════════════════════════════════════════════════════════
# L0 단지 전경
# ════════════════════════════════════════════════════════════════════════
def park():
    p = Pic(11, C["grass"])
    d = p.d
    p.grain(0, 0, W, H, 2200, [C["grassD"], C["grassL"], C["grassD"]])
    RX0, RX1 = 448, 490
    MAIN = (192, 210)

    def road_h(y0, y1, x0, x1, center=True):
        p.rect(x0, y0, x1 - x0, y1 - y0, C["asph"])
        p.grain(x0, y0, x1, y1, (x1 - x0) * (y1 - y0) // 30, [C["asphD"], C["asphL"]])
        p.rect(x0, y0, x1 - x0, 1, C["curbD"]); p.rect(x0, y1 - 1, x1 - x0, 1, C["curbD"])
        if center:
            for x in range(x0 + 4, x1 - 6, 14):
                p.rect(x, (y0 + y1) // 2, 7, 1, C["paint"])

    def road_v(x0, x1, y0, y1):
        p.rect(x0, y0, x1 - x0, y1 - y0, C["asph"])
        p.grain(x0, y0, x1, y1, (x1 - x0) * (y1 - y0) // 30, [C["asphD"], C["asphL"]])
        p.rect(x0, y0, 1, y1 - y0, C["curbD"]); p.rect(x1 - 1, y0, 1, y1 - y0, C["curbD"])

    road_h(*MAIN, 0, W)
    for (a, b) in ((100, 114), (288, 302)):
        road_h(a, b, 0, RX0 - 4, center=False); road_h(a, b, RX1 + 4, W, center=False)
    road_v(216, 230, 114, 192); road_v(216, 230, 210, 302)
    p.rect(0, 0, W, 22, C["asph"]); p.grain(0, 0, W, 22, 300, [C["asphD"], C["asphL"]]); p.rect(0, 21, W, 1, C["curbD"])

    # 강 + 환전 다리
    p.rect(RX0, 0, RX1 - RX0, H, C["water"])
    for _ in range(140):
        x, y = p.r.randrange(RX0 + 3, RX1 - 6), p.r.randrange(0, H)
        p.rect(x, y, p.r.randrange(2, 6), 1, p.r.choice([C["waterL"], C["waterD"]]))
    for x in (RX0 - 4, RX1):
        p.rect(x, 0, 4, H, C["dirt"]); p.rect(x + (0 if x < RX0 else 3), 0, 1, H, C["dirtD"])
    by0, by1 = MAIN
    p.rect(RX0 - 6, by0 - 3, RX1 - RX0 + 12, by1 - by0 + 9, OL)
    p.rect(RX0 - 5, by0 - 2, RX1 - RX0 + 10, by1 - by0 + 4, C["steel"])
    p.rect(RX0 - 5, by1 + 2, RX1 - RX0 + 10, 3, C["steelD"])
    p.rect(RX0 - 3, by0, RX1 - RX0 + 6, by1 - by0, C["asph"])
    for x in range(RX0 - 3, RX1 + 3, 3):
        d.point((x, by0 - 2), fill=C["steelL"]); d.point((x, by1 + 1), fill=C["steelL"])
    p.block(RX0 + 10, by0 + 4, 12, 4, 4, C["goldL"], C["gold"]); p.rect(RX0 + 11, by0 + 12, 2, 1, OL); p.rect(RX0 + 19, by0 + 12, 2, 1, OL)
    p.rect(RX0 + 20, by0 - 22, 2, 20, C["steelD"])
    p.block(RX0 - 6, by0 - 40, 54, 3, 16, C["steelL"], C["navy"])
    p.ctxt(RX0 + 21, by0 - 36, "₩1,398 ▲", F7, C["upL"], C["navy"])

    def tree(x, y):
        p.shadow(x - 2, y + 7, 14, 4)
        p.rect(x + 4, y + 6, 3, 4, "#7a4f33")
        d.ellipse((x - 1, y - 3, x + 11, y + 8), fill=OL); d.ellipse((x, y - 2, x + 10, y + 7), fill="#3f8a45")
        d.ellipse((x + 1, y - 2, x + 8, y + 4), fill="#56a85a"); d.point((x + 3, y), fill="#86c97a")

    def lamp(x, y):
        p.rect(x, y - 12, 1, 12, C["steelD"]); p.rect(x - 1, y - 13, 4, 2, OL); p.rect(x, y - 12, 2, 1, C["goldL"])

    def car(x, y, col, right=True):
        p.block(x, y, 14, 5, 3, col, OL); p.rect(x + (8 if right else 2), y + 1, 4, 3, C["glass"])

    def sign(x, y, name, rate):
        """업종 간판 — 기둥 둘 + 3/4 판(이름 · 섹터 오늘 등락 화살표)."""
        tw = int(d.textlength(name, font=F7)) + 18
        p.rect(x + 3, y + 12, 2, 5, C["steelD"]); p.rect(x + tw - 5, y + 12, 2, 5, C["steelD"])
        p.block(x, y, tw, 2, 11, C["steelL"], C["paper"])
        p.flat(x + 4, y + 2, name, F7, OL)
        ax, ay = x + tw - 10, y + 5
        col = C["up"] if rate > 0 else C["down"]
        if rate > 0:
            d.polygon([(ax, ay + 4), (ax + 3, ay), (ax + 6, ay + 4)], fill=col)
        else:
            d.polygon([(ax, ay), (ax + 3, ay + 4), (ax + 6, ay)], fill=col)

    def block_ground(x, y, w, h):
        p.rect(x, y, w, h, C["curbD"]); p.rect(x + 1, y + 1, w - 2, h - 2, C["pave"])
        for yy in range(y + 2, y + h - 1, 6):
            off = 0 if (yy // 6) % 2 else 4
            for xx in range(x + 2 + off, x + w - 2, 8):
                d.point((xx, yy), fill=C["paveD"])
        p.grain(x + 1, y + 1, x + w - 1, y + h - 1, w * h // 60, [C["paveL"], C["paveD"]])

    def building(x, y, w, kind, sym, name, roof=("roofA", "roofAL", "roofAD"), board=True):
        """3/4 공장 — 골함석 지붕 24 + 앞벽 11(창 띠·셔터 문) + 지붕 위 로고 간판."""
        R, RL, RD = (C[k] for k in roof)
        p.shadow(x + 3, y + 6, w, 33)
        p.block(x, y + 4, w, 24, 11, R, C["wall"], RL)
        for yy in range(y + 8, y + 27, 3):
            p.rect(x + 2, yy, w - 4, 1, RD)
        for xx in range(x + 4, x + w - 6, 7):
            p.rect(xx, y + 30, 4, 3, C["glassD"]); p.rect(xx, y + 30, 4, 1, C["glass"])
        dx = x + w // 2 - 5
        p.rect(dx, y + 30, 10, 8, OL); p.rect(dx + 1, y + 31, 8, 7, C["steel"])
        for yy in range(y + 32, y + 38, 2):
            p.rect(dx + 1, yy, 8, 1, C["steelM"])
        if kind == "etf":
            for k in (w - 18, w - 9):
                d.ellipse((x + k - 1, y + 9, x + k + 7, y + 17), fill=OL); d.ellipse((x + k, y + 10, x + k + 6, y + 16), fill=C["steelL"]); d.ellipse((x + k + 2, y + 12, x + k + 4, y + 14), fill=OL)
        else:
            p.block(x + w - 12, y + 1, 7, 3, 8, C["steelL"], C["steelM"])
            p.block(x + w - 24, y + 10, 8, 3, 4, C["steelL"], C["steelM"])
        if not board:
            return
        p.rect(x + 7, y + 18, 1, 4, OL); p.rect(x + 17, y + 18, 1, 4, OL)
        p.block(x + 4, y + 1, 17, 2, 16, C["navyL"], C["navy"])
        if sym is not None or name:
            p.logo(sym, x + 6, y + 4, name)

    def pile(x, y, rate):
        """내 마당 더미 — 팔레트 위 상자 2열, 높이 = 지금 가치 ÷ 산 값(원금 = 3층 = 6상자). 옆 기둥 노란 띠 = 원금."""
        p.shadow(x + 2, y + 36, 24, 3)
        p.block(x, y + 33, 22, 2, 3, "#a77b4f", "#86603c")
        n = max(1, min(12, round(6 * (1 + rate / 100))))
        for k in range(n):
            col, lay = k % 2, k // 2
            p.crate(x + 2 + col * 9, y + 26 - lay * 6, C["upL"] if k >= 6 else C["crateT"], C["crate"])
        p.rect(x + 22, y - 4, 2, 40, C["steelD"]); p.rect(x + 20, y + 14, 6, 2, C["paint"])

    def label(cx, y, name, val, rate):
        p.ctxt(cx, y, name, F7, "#ffffff")
        w1 = d.textlength(val + " ", font=F7); w = d.textlength(f"{val} {pct(rate)}", font=F7)
        x0 = int(cx - w / 2)
        p.txt(x0, y + 9, val, F7, C["cream"]); p.txt(int(x0 + w1), y + 9, pct(rate), F7, rc(rate))

    def mine(x, y, name, sym, val, rate, kind="stock", roof=None):
        building(x, y, 50, kind, sym, name, roof or ("roofA", "roofAL", "roofAD"))
        pile(x + 54, y + 2, rate)
        label(x + 38, y + 42, name, val, rate)

    def visit(x, y, name, sym):
        """견학 공장 — 관심 목록(로컬). 제 색 건물, 마당·더미 없음, 견학 깃발."""
        building(x, y, 44, "stock", sym, name)
        p.rect(x + 40, y - 10, 1, 16, C["steelD"]); d.polygon([(x + 41, y - 10), (x + 50, y - 7), (x + 41, y - 4)], fill=C["gold"], outline=OL)
        p.ctxt(x + 22, y + 42, name, F7, "#ffffff"); p.ctxt(x + 22, y + 51, "견학", F7, C["goldL"])

    def ghost(x, y, name):
        """이웃 공장 — 안 가진 같은 업종. 같은 건물을 빛 바래게."""
        lay = Pic(1, (0, 0, 0, 0)); keep = p.img, p.d
        p.img, p.d = lay.img, lay.d
        building(x, y, 40, "stock", None, "", board=False)
        p.img, p.d = keep
        g = ImageEnhance.Color(lay.img).enhance(0.05)
        g.putalpha(g.getchannel("A").point(lambda v: int(v * 0.55)))
        p.img.alpha_composite(g)
        p.ctxt(x + 20, y + 42, name, F7, "#dfe3ea", "#4a5160")

    # ── 국내 단지 ──
    block_ground(4, 24, RX0 - 12, 74); block_ground(4, 116, 210, 74); block_ground(232, 116, RX0 - 240, 74)
    block_ground(4, 212, 210, 74); block_ground(4, 304, 210, 100); block_ground(232, 212, RX0 - 240, 192)
    sign(8, 27, "반도체", 1.2)
    mine(14, 40, "삼성전자", "005930", "₩303만", 12.2)
    mine(102, 40, "가나전자", None, "₩41.0만", -3.1)
    visit(196, 40, "SK하이닉스", None)
    ghost(256, 44, "한미반도체"); ghost(306, 44, "리노공업"); ghost(356, 44, "테크윙")
    sign(8, 119, "자동차", -0.6)
    mine(14, 132, "현대차", "005380", "₩122만", -14.0)
    ghost(104, 136, "기아"); ghost(156, 136, "모비스")
    sign(236, 119, "금융", 0.4)
    mine(242, 132, "KB금융", "105560", "₩96.5만", 5.0)
    ghost(332, 136, "신한지주"); ghost(384, 136, "하나금융")
    sign(8, 215, "화학", -1.8)
    mine(14, 228, "다라화학", None, "₩18.2만", -9.8)
    ghost(104, 232, "LG화학"); ghost(156, 232, "롯데케미칼")

    # 사옥
    hx, hy, hw = 262, 222, 150
    p.shadow(hx + 4, hy + 6, hw, 62)
    p.block(hx, hy + 4, hw, 36, 24, C["roofH"], C["wall"], C["roofHL"])
    for yy in range(hy + 8, hy + 39, 4):
        for xx in range(hx + 2 + (2 if (yy // 4) % 2 else 0), hx + hw - 2, 6):
            p.rect(xx, yy, 4, 1, C["roofHD"])
    for row in range(2):
        for xx in range(hx + 6, hx + hw - 8, 10):
            p.rect(xx, hy + 44 + row * 9, 6, 6, OL); p.rect(xx + 1, hy + 45 + row * 9, 4, 4, C["glass"]); p.rect(xx + 1, hy + 45 + row * 9, 4, 1, "#bfe6ef")
    p.rect(hx + hw // 2 - 8, hy + 52, 16, 12, OL); p.rect(hx + hw // 2 - 7, hy + 53, 14, 11, C["glassD"])
    p.block(hx + hw // 2 - 26, hy + 12, 52, 2, 14, C["navyL"], C["navy"])
    p.ctxt(hx + hw // 2, hy + 15, "사옥", F7, C["goldL"], C["navy"])
    p.rect(hx + hw + 6, hy - 10, 1, 44, C["steelD"]); p.rect(hx + hw + 7, hy - 10, 12, 7, C["up"]); p.rect(hx + hw + 7, hy - 7, 12, 1, "#ffffff")
    p.ctxt(hx + hw // 2, hy + 70, "내 계좌 ₩581만 · $2,254", F7, C["cream"])
    # 사옥 앞마당: 게시판 · 시계탑 · 보기 설정
    gx, gy = 244, 326
    p.rect(gx + 4, gy + 33, 2, 8, C["steelD"]); p.rect(gx + 62, gy + 33, 2, 8, C["steelD"])
    p.block(gx, gy, 68, 3, 31, C["steelL"], C["steelM"])
    for k, (t, col) in enumerate([("1 가나전자", C["up"]), ("2 삼성전자", C["up"]), ("3 SK하이닉스", C["down"])]):
        p.ol(gx + 3, gy + 5 + k * 9, 62, 9, C["paper"], C["paperD"]); p.rect(gx + 4, gy + 6 + k * 9, 2, 7, col)
        p.flat(gx + 8, gy + 5 + k * 9, t, F7, OL)
    p.ctxt(gx + 34, gy + 44, "게시판", F7, "#ffffff")
    tx, ty = 334, 312
    p.shadow(tx + 2, ty + 48, 18, 4)
    p.block(tx, ty, 16, 4, 46, C["steelL"], C["wallD"])
    d.ellipse((tx + 2, ty + 8, tx + 13, ty + 19), fill=OL); d.ellipse((tx + 3, ty + 9, tx + 12, ty + 18), fill=C["cream"])
    p.rect(tx + 7, ty + 10, 1, 4, OL); p.rect(tx + 7, ty + 13, 3, 1, OL)
    p.ctxt(tx + 8, ty + 54, "정규장", F7, C["goldL"])
    kx, ky = 380, 336
    p.block(kx, ky, 24, 4, 20, C["steelL"], C["navy"])
    p.tile(6, 9, kx + 4, ky + 4)
    p.ctxt(kx + 12, ky + 28, "보기 설정", F7, "#ffffff")
    # 국내 단지 입구 판(하늘 = 맑음)
    p.block(4, 2, 124, 2, 16, C["steelL"], C["navy"])
    d.ellipse((8, 6, 17, 15), fill=C["goldD"]); d.ellipse((9, 7, 16, 14), fill=C["gold"]); d.point((11, 9), fill=C["goldL"])
    p.txt(22, 6, "국내 단지  코스피 +0.8%", F7, "#ffffff", C["navy"])
    # 안내도 + 빈 터
    ax, ay = 18, 316
    p.rect(ax + 6, ay + 37, 2, 10, C["steelD"]); p.rect(ax + 62, ay + 37, 2, 10, C["steelD"])
    p.block(ax, ay, 70, 3, 35, C["steelL"], C["paper"])
    for k in range(5):
        p.rect(ax + 4 + k * 13, ay + 7, 10, 8, C["grassD"] if k % 2 else C["pave"])
    p.rect(ax + 3, ay + 17, 64, 2, C["asph"])
    p.flat(ax + 4, ay + 23, "종목 찾기 →", F7, OL)
    p.ctxt(ax + 35, ay + 52, "단지 안내도", F7, "#ffffff")
    p.rect(108, 314, 100, 84, C["dirt"]); p.grain(108, 314, 208, 398, 300, [C["dirtD"], "#c99a6c"])
    for xx in range(108, 208, 6):
        p.rect(xx, 314, 1, 4, C["steelD"]); p.rect(xx, 394, 1, 4, C["steelD"])
    p.ctxt(158, 352, "빈 터", F7, "#ffffff")

    # ── 미국 단지 ──
    UX = RX1 + 6
    block_ground(UX, 24, W - UX - 4, 74); block_ground(UX, 116, W - UX - 4, 74); block_ground(UX, 212, W - UX - 4, 74); block_ground(UX, 304, W - UX - 4, 100)
    sign(UX + 4, 27, "반도체", -1.6)
    mine(UX + 10, 40, "엔비디아", "NVDA", "$812", 28.4)
    ghost(UX + 102, 44, "AMD"); ghost(UX + 152, 44, "브로드컴"); ghost(UX + 202, 44, "인텔")
    sign(UX + 4, 119, "소프트웨어", -0.9)
    mine(UX + 10, 132, "마이크로소프트", "MSFT", "$402", 7.7)
    ghost(UX + 102, 136, "오라클"); ghost(UX + 152, 136, "어도비")
    sign(UX + 4, 215, "지수 ETF", -0.7)
    mine(UX + 10, 228, "SPY", "SPY", "$1,040", 4.9, kind="etf", roof=("roofB", "roofBL", "roofBD"))
    visit(UX + 104, 228, "QQQ", "QQQ")
    p.rect(UX + 10, 314, 120, 82, C["dirt"]); p.grain(UX + 10, 314, UX + 130, 396, 300, [C["dirtD"], "#c99a6c"])
    p.ctxt(UX + 70, 350, "빈 터", F7, "#ffffff")
    p.block(UX, 2, 136, 2, 16, C["steelL"], C["navy"])
    for k in range(3):                                              # 비구름
        d.ellipse((UX + 5 + k * 3, 7, UX + 12 + k * 3, 13), fill="#9aa6bb")
    p.txt(UX + 22, 6, "미국 단지  나스닥 -1.1%", F7, "#ffffff", C["navy"])

    for x in range(8, RX0 - 10, 34):
        tree(x, 104)
    for x in range(UX + 6, W - 10, 34):
        tree(x, 104)
    for x in (96, 196, 300, 420, 590, 740):
        lamp(x, 222)
    car(60, 195, C["up"]); car(170, 201, C["steelL"], False); car(320, 195, C["gold"]); car(600, 201, C["downL"], False); car(700, 195, C["wall"])
    car(219, 150, C["grassL"]); car(700, 6, C["steelL"])

    # 미국 하늘 = 비: 어둑하게 + 빗줄 + 웅덩이
    lay = Image.new("RGBA", (W, H)); ld = ImageDraw.Draw(lay)
    ld.rectangle((RX1 + 2, 20, W, H), fill=(30, 40, 70, 60))
    for _ in range(420):
        x, y = p.r.randrange(RX1 + 2, W), p.r.randrange(20, H)
        ld.line((x, y, x - 1, y + 3), fill=(190, 210, 240, 150))
    for _ in range(10):
        x, y = p.r.randrange(RX1 + 10, W - 20), p.r.choice([195, 200, 104, 290])
        ld.ellipse((x, y, x + p.r.randrange(8, 16), y + 3), fill=(120, 160, 210, 110))
    p.img.alpha_composite(lay)

    p.save("mock-park.png", "단지 전경(L0) 2판 — 업종 구역 → 평가금액 순 · 국내 | 환전 다리 | 미국",
           "공장 옆 상자 = 지금 가치 ÷ 산 값(기둥 노란 띠 = 원금) · 깃발 = 견학(관심 목록) · 빛 바랜 건물 = 이웃 · 예시는 지어낸 것")


# ════════════════════════════════════════════════════════════════════════
# L1 공장 안
# ════════════════════════════════════════════════════════════════════════
def plant_inside():
    p = Pic(23, C["asph"])
    d = p.d
    GX = 258
    p.grain(0, 0, GX, H, 2600, [C["asphD"], C["asphL"]])

    ASK = [(72800, 3), (72700, 6), (72600, 2), (72500, 5), (72400, 4)]
    BID = [(72300, 7), (72200, 3), (72100, 5), (72000, 9), (71900, 2)]
    LANE, Y0, MED = 20, 62, 10

    def lane_y(i):
        return Y0 + i * LANE + (MED if i >= 5 else 0)

    for i in range(11):
        y = lane_y(i) if i < 10 else lane_y(9) + LANE
        if i in (0, 10):
            p.rect(0, y - 1, GX, 1, C["white"])
        elif i != 5:
            for x in range(0, GX, 10):
                p.rect(x, y - 1, 5, 1, "#c9ccd2")
    my = lane_y(5) - MED
    p.rect(0, my, GX, MED - 1, C["asphD"])
    for x in range(0, GX - 4, 8):
        p.rect(x, my + 1, 4, 1, C["paint"]); p.rect(x, my + MED - 3, 4, 1, C["paint"])

    def truck(x, y, cargo, cargoT, stripe, cab, cabT):
        """3/4 트럭(오른쪽 = 정문 쪽) — 짐칸 윗면 + 옆면, 운전석, 바퀴."""
        for wx in (x + 3, x + 17, x + 29):
            p.rect(wx, y + 15, 4, 2, OL)
        p.block(x, y + 2, 26, 6, 8, cargoT, cargo)
        for k in range(x + 4, x + 24, 5):
            p.rect(k, y + 9, 1, 6, stripe)
        p.block(x + 26, y + 5, 10, 4, 7, cabT, cab)
        p.rect(x + 31, y + 6, 4, 2, C["glass"]); p.rect(x + 31, y + 10, 4, 3, C["glassD"])

    for i in range(10):
        pr, n = (ASK + BID)[i]
        ask = i < 5
        y = lane_y(i)
        cargo, cargoT, stripe = (C["down"], C["downL"], C["downD"]) if ask else (C["up"], C["upL"], C["upD"])
        p.txt(4, y + 5, f"{pr:,}", F7, C["downL"] if ask else C["upL"], C["asphD"])
        for k in range(n):
            x = GX - 42 - k * 39
            if x < 50:
                p.txt(47, y + 5, f"+{n - k}", F7, "#ffffff", C["asphD"])
                break
            mine = (not ask) and pr == 72100 and k == 1
            if mine:
                truck(x, y, C["gold"], C["goldL"], C["goldD"], C["gold"], C["goldL"])
                gold_at = (x, y)
            else:
                truck(x, y, cargo, cargoT, stripe, C["wall"], C["steelL"])
    p.txt(66, my, "호가 차이 100원", F7, C["paint"], C["asphD"])
    gy_ = lane_y(9)
    p.txt(52, gy_ + 5, "↑ 금색 = 내 매수 10주", F7, C["goldL"], C["asphD"])

    # 정문 벽 · KRX 정문 · NXT 옆문 · 차단기 · 가격판
    p.rect(GX, 0, 8, H, OL); p.rect(GX + 1, 0, 6, H, C["wallD"]); p.rect(GX + 1, 0, 2, H, C["wall"])
    g0, g1 = lane_y(4), lane_y(5) + LANE
    p.rect(GX, g0, 8, g1 - g0, C["pave"])
    for y in range(g0, g1, 4):
        p.rect(GX + 2, y, 4, 1, C["paveD"])
    p.block(GX - 10, g1 + 2, 8, 3, 6, C["steelL"], C["steelM"])
    for k in range(0, 24, 4):
        p.rect(GX - 7, g1 - 3 - k, 2, 2, C["up"]); p.rect(GX - 7, g1 - 1 - k, 2, 2, "#ffffff")
    d.ellipse((GX - 9, g1 + 3, GX - 4, g1 + 8), fill="#57e06a")
    p.block(GX + 10, g0 - 4, 24, 3, 10, C["steelL"], C["navy"]); p.ctxt(GX + 22, g0 - 1, "KRX", F7, C["goldL"], C["navy"])
    ny = 300
    p.rect(GX, ny, 8, 22, C["pave"])
    p.block(GX + 10, ny + 4, 24, 3, 10, C["steelL"], C["navy"]); p.ctxt(GX + 22, ny + 7, "NXT", F7, C["goldL"], C["navy"])
    p.rect(0, ny - 1, GX, 1, "#c9ccd2"); p.rect(0, ny + 22, GX, 1, "#c9ccd2")
    p.txt(4, ny + 7, "NXT 옆문", F7, "#dfe3ea", C["asphD"])
    truck(GX - 42, ny + 2, C["up"], C["upL"], C["upD"], C["wall"], C["steelL"])
    sx, sy = GX - 118, 4
    for x in (sx + 10, sx + 98):
        p.rect(x, sy + 49, 3, 8, C["steelD"])
    p.block(sx, sy, 112, 3, 46, C["steelL"], C["navy"])
    p.rect(sx + 3, sy + 4, 106, 42, "#1a1d2b")
    for yy in range(sy + 5, sy + 45, 2):
        p.rect(sx + 4, yy, 104, 1, "#20243a")
    p.txt(sx + 8, sy + 6, "72,400", F11, C["led"], C["ledD"])
    p.txt(sx + 8, sy + 21, "+1.8%  15:59", F7, C["led"], C["ledD"])
    p.flat(sx + 6, sy + 34, "상한 94,100", F7, "#8a90a8"); p.flat(sx + 58, sy + 34, "하한 50,700", F7, "#8a90a8")
    # 정문 옆: 경고판 · 공문 게시판 · 머릿돌
    wx_, wy_ = 22, 344
    p.rect(wx_ + 7, wy_ + 14, 2, 14, C["steelD"])
    d.polygon([(wx_ + 8, wy_), (wx_ + 17, wy_ + 15), (wx_ - 1, wy_ + 15)], fill=OL)
    d.polygon([(wx_ + 8, wy_ + 2), (wx_ + 15, wy_ + 14), (wx_ + 1, wy_ + 14)], fill=C["hazard"])
    p.rect(wx_ + 8, wy_ + 6, 1, 4, OL); p.rect(wx_ + 8, wy_ + 11, 1, 1, OL)
    p.txt(wx_ - 10, wy_ + 30, "단기과열", F7, C["hazard"], C["asphD"])
    nx_, ny_ = 70, 334
    p.rect(nx_ + 6, ny_ + 35, 2, 12, C["steelD"]); p.rect(nx_ + 74, ny_ + 35, 2, 12, C["steelD"])
    p.block(nx_, ny_, 82, 3, 33, C["corkD"], C["cork"])
    p.ol(nx_ + 6, ny_ + 6, 46, 24, C["paper"], C["paperD"]); d.ellipse((nx_ + 27, ny_ + 4, nx_ + 31, ny_ + 8), fill=C["up"])
    p.flat(nx_ + 9, ny_ + 9, "무상증자", F7, OL); p.flat(nx_ + 9, ny_ + 19, "12/03", F7, "#6b5040")
    p.ol(nx_ + 56, ny_ + 8, 20, 22, C["paper"], C["paperD"]); d.ellipse((nx_ + 64, ny_ + 6, nx_ + 68, ny_ + 10), fill=C["down"])
    p.ctxt(nx_ + 41, ny_ + 50, "공문(DART)", F7, "#ffffff", C["asphD"])
    p.block(172, 360, 30, 3, 14, "#c9c4b6", "#a9a395"); p.flat(178, 364, "1975", F7, "#5d574a")
    p.ctxt(187, 380, "머릿돌", F7, "#dfe3ea", C["asphD"])

    # 안: 북쪽 벽(3/4 앞면) + 콘크리트 바닥
    IX = GX + 8
    WALL = 100
    p.rect(IX, 0, W - IX, WALL, "#c8c1b2")
    for yy in range(4, WALL, 8):
        p.rect(IX, yy, W - IX, 1, "#b7af9e")
    for xx in range(IX + 30, W, 48):
        p.rect(xx, 0, 1, WALL, "#b7af9e")
    p.rect(IX, WALL - 4, W - IX, 4, "#a59c89"); p.rect(IX, WALL, W - IX, 2, OL)
    p.rect(IX, WALL + 2, W - IX, H - WALL - 2, "#b3b8c2")
    for yy in range(WALL + 2, H, 16):
        p.rect(IX, yy, W - IX, 1, "#a5aab5")
    for xx in range(IX, W, 16):
        p.rect(xx, WALL + 2, 1, H - WALL - 2, "#a5aab5")
    p.grain(IX, WALL + 2, W, H, 1200, ["#a5aab5", "#c1c5ce"])

    # 생산 일지판(차트)
    cx0, cy0, cw, ch = IX + 8, 6, 312, 84
    p.rect(cx0 - 2, cy0 + ch, cw + 4, 3, "#9c937f")
    p.ol(cx0, cy0, cw, ch, C["steelM"]); p.rect(cx0 + 3, cy0 + 3, cw - 6, ch - 6, OL); p.rect(cx0 + 4, cy0 + 4, cw - 8, ch - 8, "#1f2436")
    for (rx, ry) in [(1, 1), (cw - 2, 1), (1, ch - 2), (cw - 2, ch - 2), (cw // 2 + 7, 1), (cw // 3 - 5, ch - 2)]:
        d.point((cx0 + rx, cy0 + ry), fill=C["steelL"])
    p.flat(cx0 + 7, cy0 + 5, "생산 일지 · 일봉 30", F7, "#8a90a8")
    rr = random.Random(5)
    price, bars = 66000.0, []
    for _ in range(30):
        o = price; c = o * (1 + rr.gauss(0.003, 0.018)); hi = max(o, c) * (1 + abs(rr.gauss(0, 0.007))); lo = min(o, c) * (1 - abs(rr.gauss(0, 0.007)))
        bars.append((o, hi, lo, c, rr.uniform(0.25, 1))); price = c
    lo_all, hi_all = min(b[2] for b in bars), max(b[1] for b in bars)
    py0, py1 = cy0 + 16, cy0 + 64

    def Y(v):
        return int(py1 - (v - lo_all) / (hi_all - lo_all) * (py1 - py0))
    for i, (o, hi, lo, c, v) in enumerate(bars):
        x = cx0 + 10 + i * 10
        col, colD = (C["up"], C["upD"]) if c >= o else (C["down"], C["downD"])
        p.rect(x + 3, Y(hi), 1, Y(lo) - Y(hi) + 1, "#7e869c")
        top, bot = min(Y(o), Y(c)), max(Y(o), Y(c)) + 1
        bot = max(bot, top + 3)
        for yy in range(top, bot, 3):
            p.rect(x, yy, 7, 2, col); p.rect(x, yy + 2, 7, 1, colD)
        vh = int(v * 12)
        p.rect(x + 1, cy0 + ch - 6 - vh, 5, vh, "#3a4260")
    ay = Y(64600)
    for x in range(cx0 + 6, cx0 + cw - 6, 3):
        d.point((x, ay), fill=C["gold"])
    p.txt(cx0 + cw - 44, ay - 10, "내 평단", F7, C["goldL"], "#1f2436")

    def clip(x, y, w, h, title):
        p.rect(x + 2, y + 2, w, h, "#9c937f")
        p.ol(x, y, w, h, "#8a6a48"); p.ol(x + 2, y + 4, w - 4, h - 6, C["paper"], C["paperD"])
        p.block(x + w // 2 - 7, y, 14, 2, 4, C["steelL"], C["steelM"])
        p.flat(x + 5, y + 6, title, F7, OL)
        d.ellipse((x + w - 20, y + h - 18, x + w - 5, y + h - 4), outline=C["up"])
        p.flat(x + w - 17, y + h - 15, "16", F7, C["up"])
    bx0 = cx0 + cw + 8
    clip(bx0, 4, 82, 88, "손님 기록")
    for k, (who, v) in enumerate([("개인", -42), ("외국인", 61), ("기관", -19)]):
        yy = 22 + k * 14
        p.flat(bx0 + 6, yy, who, F7, OL)
        mid = bx0 + 50
        p.rect(mid, yy, 1, 9, C["paperD"])
        w_ = max(2, int(abs(v) / 3))
        if v > 0:
            p.rect(mid + 1, yy + 2, w_, 5, C["up"])
        else:
            p.rect(mid - w_, yy + 2, w_, 5, C["down"])
    clip(bx0 + 88, 4, 82, 88, "외국인 칸")
    for k in range(20):
        x, y = bx0 + 95 + (k % 5) * 13, 20 + (k // 5) * 11
        if k < 11:
            p.crate(x, y)
        else:
            for xx in range(x, x + 9, 2):
                d.point((xx, y + 7), fill=C["paperD"])
    p.flat(bx0 + 94, 66, "한도의 54%", F7, "#6b5040")

    # 체결 벨트
    belt_y = (g0 + g1) // 2 - 8
    for x in range(IX, 700, 16):
        p.tile(2, 2, x, belt_y)
    for k, (t, f) in enumerate([(C["upL"], C["up"]), (C["crateT"], C["crate"]), (C["downL"], C["down"]), (C["upL"], C["up"]), (C["crateT"], C["crate"])]):
        p.crate(IX + 22 + k * 62, belt_y + 3, t, f)
    p.tile(3, 7, IX + 150, belt_y - 17)
    p.tile(0, 10, IX + 120, belt_y + 17)
    p.rect(700, belt_y - 10, 68, 36, C["asphD"])
    for yy in range(belt_y - 8, belt_y + 24, 3):
        p.rect(704, yy, 60, 1, "#3f444f")
    p.txt(714, belt_y + 27, "하역장", F7, "#ffffff")

    # 내 창고
    wx0, wy0, ww, wh = IX + 16, 236, 226, 166
    for k in range(0, ww, 6):
        p.rect(wx0 + k, wy0, 3, 3, C["hazard"]); p.rect(wx0 + k + 3, wy0, 3, 3, OL)
    for k in range(0, wh, 6):
        p.rect(wx0, wy0 + k, 3, 3, C["hazard"]); p.rect(wx0, wy0 + k + 3, 3, 3, OL)
        p.rect(wx0 + ww - 3, wy0 + k, 3, 3, C["hazard"]); p.rect(wx0 + ww - 3, wy0 + k + 3, 3, 3, OL)
    p.txt(wx0 + 8, wy0 + 6, "내 창고 · 42주", F7, "#ffffff")
    for y in range(belt_y + 16, wy0 + 4, 16):
        p.tile(4, 4, wx0 + 96, y)
    p.crate(wx0 + 99, belt_y + 34, C["goldL"], C["crate"], C["goldD"])
    def bigcrate(x, y, gain):
        t, f, e = (C["gold"], C["goldD"], "#a8730f") if gain else (C["crateT"], C["crate"], C["crateD"])
        p.block(x, y, 16, 5, 9, t, f)
        p.rect(x + 7, y + 5, 2, 8, e); p.rect(x + 1, y + 1, 14, 1, "#fff1d2" if gain else "#f6dcb0")
    # 선반(뒤) — 창고 맛
    for k in range(3):
        p.block(wx0 + 140 + k * 26, wy0 + 112, 22, 4, 40, C["steelL"], C["steelM"])
        for yy in (wy0 + 124, wy0 + 138):
            p.rect(wx0 + 141 + k * 26, yy, 20, 1, OL)
        p.crate(wx0 + 146 + k * 26, wy0 + 115)
    px, py = wx0 + 48, wy0 + 150
    p.shadow(px + 2, py + 6, 54, 5)
    p.block(px, py, 52, 3, 5, "#a77b4f", "#86603c")
    for k in range(12):
        col, lay = k % 3, k // 3
        x, y = px + 2 + col * 16, py - 13 - lay * 14
        if k < 8:
            bigcrate(x, y, k >= 6)
        else:
            for xx in range(x, x + 16, 3):
                d.point((xx, y + 13), fill="#8f96a3"); d.point((xx, y + 5), fill="#8f96a3")
    mx = px - 14
    p.rect(mx, py - 66, 3, 74, OL); p.rect(mx + 1, py - 65, 1, 72, C["steelL"])
    for k in range(0, 66, 7):
        p.rect(mx + 3, py - k, 2, 1, OL)
    oy = py - 13 - 14 - 1                                                   # 두 층(6상자) 위 = 원금
    p.rect(mx - 2, oy, 72, 2, C["paint"]); p.txt(px + 54, oy - 5, "원금", F7, C["paint"])
    sy_ = py - 13 - 3 * 14 + 4                                              # +40% 높이 근처
    p.block(mx - 4, sy_ - 6, 10, 2, 5, C["steelL"], C["steelM"]); d.ellipse((mx - 1, sy_ - 4, mx + 2, sy_ - 1), fill=C["gold"])
    p.txt(mx - 8, sy_ - 18, "센서 +40%", F7, C["goldL"])
    sx2, sy2 = wx0 + 120, wy0 + 18
    p.rect(sx2 + 40, sy2 + 44, 4, 8, C["steelD"]); p.block(sx2 + 30, sy2 + 51, 24, 2, 3, C["steelL"], C["steelM"])
    p.block(sx2, sy2, 88, 3, 42, C["steelL"], C["navy"]); p.rect(sx2 + 3, sy2 + 5, 82, 36, "#1a1d2b")
    p.txt(sx2 + 6, sy2 + 7, "평가 ₩304만", F7, "#ffffff", "#1a1d2b"); p.txt(sx2 + 6, sy2 + 18, "+₩75.9만", F7, C["upL"], "#1a1d2b")
    p.txt(sx2 + 6, sy2 + 28, "+33.2%", F9, C["upL"], "#1a1d2b")
    rx_, ry_ = wx0 + 10, wy0 + 26
    p.ol(rx_, ry_, 40, 22, "#ffffff", "#9aa0ad")
    p.flat(rx_ + 3, ry_ + 2, "수수료", F7, OL); p.flat(rx_ + 3, ry_ + 11, "0.015%", F7, OL)
    for k in range(3):
        cx_, cy_ = rx_ + 48 + k * 9, ry_ + 10 - k
        d.ellipse((cx_, cy_, cx_ + 8, cy_ + 8), fill=OL)
        d.ellipse((cx_ + 1, cy_ + 1, cx_ + 7, cy_ + 6), fill=C["gold"]); d.point((cx_ + 3, cy_ + 3), fill=C["goldL"])
    p.txt(rx_ + 48, ry_ + 20, "배당", F7, C["goldL"])

    # 로봇팔 둘(하루 단위 — 쉬는 자세)
    for k, t in enumerate(["차익", "비차익"]):
        x, y = 548 + k * 56, 198
        p.shadow(x + 2, y + 14, 20, 4)
        p.block(x, y + 6, 18, 4, 8, C["steelL"], C["steelM"])
        p.rect(x + 7, y - 12, 4, 18, OL); p.rect(x + 8, y - 11, 2, 16, C["hazard"])
        p.rect(x + 8, y - 14, 16, 4, OL); p.rect(x + 9, y - 13, 14, 2, C["hazard"])
        p.rect(x + 22, y - 12, 2, 8, OL); p.rect(x + 20, y - 4, 6, 2, OL)
        p.txt(x - 2, y + 18, t, F7, "#ffffff")
    clip(540, 240, 112, 60, "로봇팔")
    p.flat(546, 256, "순매수 +3.1만 주", F7, C["upD"])
    clip(540, 306, 112, 60, "빌린 상자")
    p.flat(546, 322, "공매도 비중 2.4%", F7, OL)
    clip(660, 240, 100, 60, "외상 장부")
    p.flat(666, 256, "신용 잔고율 0.8%", F7, OL)
    p.txt(540, 374, "기록판 켜고 끄기: 보기 설정", F7, "#ffffff")

    for x in (IX + 4, 520, 760):
        for y in (WALL + 8, 226):
            p.block(x - 3, y, 7, 3, 5, C["steelL"], C["steelD"])

    p.save("mock-plant.png", "공장 안(L1) 2판 — 가나전자(예시): 정문 대기열 = 호가 · 벨트 = 체결 · 벽 일지판 = 차트 · 내 창고",
           "위 다섯 줄 = 팔려는 트럭(매도호가) · 아래 = 사려는 트럭(매수호가) · 트럭 수 = 잔량 · 금색 = 내 주문 · 클립보드는 하루 단위(날짜 도장)")



if __name__ == "__main__":
    park()
    plant_inside()
