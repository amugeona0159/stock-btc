"""목업 붓 한 벌(2026-12-17) — docs/RESEARCH-DESIGN.md 2장 규칙. mock_floor.py(첫 화면)·mock_line.py(라인 상세)가 같이 쓴다.

색 줄기(R)·외곽선(INK)·3/4 물건(solid, 윗면:앞면 = 1:2)·바닥 타일·벽·판 무리(plate)를 여기 한 곳에만 둔다 — 두 그림이 다른 말투가 되지 않게.
start(w, h) 로 그림판을 열고, save(name) 로 2배 확대 + 흑백 확인본을 남긴다.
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


img = None
d = None


def start(w, h, bg=None):
    global img, d, W, H
    W, H = w, h
    img = Image.new("RGBA", (w, h), bg or R["hud"][0])
    d = ImageDraw.Draw(img)
    return img, d


def save(name):
    out = img.resize((W * Z, H * Z), Image.NEAREST)
    out.save(ROOT / "screenshots" / f"{name}.png")
    out.convert("L").convert("RGBA").save(ROOT / "screenshots" / f"{name}-gray.png")
    print(f"screenshots/{name}.png", out.size)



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


