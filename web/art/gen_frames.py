"""화면(DOM) 판·단추의 픽셀 틀 — CSS `border-image` 로 9칸 나눠 늘린다(모서리 3칸 그대로, 변은 늘림).
Kenney Pixel UI(CC0)의 짜임을 배워 우리 팔레트로 손으로 찍었다: 모서리 한 칸 깎기 + 안쪽 꺾임 한 칸, 왼쪽 위 밝은 테 1칸,
아래는 외곽선과 그늘 띠로 두껍게(빛은 왼쪽 위). 둥근 사각형·그림자 흐림(border-radius·box-shadow)은 코드가 그린 티가 나서 쓰지 않는다.

    python web/art/gen_frames.py     → web/public/sprites/ui/*.png
"""
from pathlib import Path
from PIL import Image

HERE = Path(__file__).parent
OUT = HERE.parent / "public" / "sprites" / "ui"
PAL = {}
for line in (HERE / "palette.txt").read_text(encoding="utf-8").splitlines():
    p = line.split()
    if len(p) >= 2 and len(p[0]) == 1 and p[1].startswith("#"):
        PAL[p[0]] = p[1]

# 9×9 는 자르는 폭 3(나무만 11×11·4, 작은 이름표는 3×3·1). 가운데 3×3 이 판 면(fill).
FRAMES = {
    # 짙은 남색 판 — 명판·칠판 글판·진열장 이름판·떠 있는 말풍선·창
    "plate": [
        ".AAAAAAA.",
        "AANNNNNAA",
        "ANJJJJJJA",
        "ANJJJJJJA",
        "ANJJJJJJA",
        "ANJJJJJJA",
        "AJJJJJJJA",
        "AAJJJJJAA",
        ".AAAAAAA.",
    ],
    # 작은 이름표(3×3, 자르는 폭 1) — 진열장 이름판·유리 안 글·금고 문 글·명판 꼬리표. 키가 그림 6~8칸이라 빛·그늘 띠를 넣으면
    # 판 면이 사라져 글자가 그늘 위에 앉는다(배율 2에서 못 읽었다). 모서리 한 칸 깎기 + 테 한 칸 + 한 색 면만.
    "tag": [
        ".A.",
        "AJA",
        ".A.",
    ],
    "tag-steel": [
        ".A.",
        "ALA",
        ".A.",
    ],
    # 안전 노랑 꼬리표(31단계) — 서킷브레이커 정지 추정. 거래정지(짙은 판)·장외(철판)와 갈라 보이게, 공사 표지 노랑.
    "tag-yellow": [
        ".A.",
        "AyA",
        ".A.",
    ],
    # 크림 단추 — 창고 탭·머리줄 단추(아래 띠가 두꺼워 눌릴 수 있어 보인다)
    "btn": [
        ".AAAAAAA.",
        "AAmmmmmAA",
        "AmMMMMMMA",
        "AmMMMMMMA",
        "AmMMMMMMA",
        "AMMMMMMMA",
        "AcccccccA",
        "AAcccccAA",
        ".AAAAAAA.",
    ],
    # 고른 탭·켜진 단추 — 노랑
    "btn-on": [
        ".AAAAAAA.",
        "AAYYYYYAA",
        "AYQQQQQQA",
        "AYQQQQQQA",
        "AYQQQQQQA",
        "AQQQQQQQA",
        "APPPPPPPA",
        "AAPPPPPAA",
        ".AAAAAAA.",
    ],
    # 가상 토스 도장(2026-12-23) — 노란 단추 + 아래 띠에 검정·노랑 사선 공사 테이프. 「작은 단추뿐」이라 다른 단추와 섞였다.
    # 아래 띠 가운데 3칸("yyA"/"Ayy")이 한 무늬라 CSS 에서 round 로 되풀이한다(stretch 면 사선이 뭉개진다).
    "btn-warn": [
        ".AAAAAAA.",
        "AAYYYYYAA",
        "AYQQQQQQA",
        "AYQQQQQQA",
        "AYQQQQQQA",
        "AQQQQQQQA",
        "AyAyyAyyA",
        "AAyAyyAAA",
        ".AAAAAAA.",
    ],
    # 철판 — 진열장 이름판·작은 딱지
    "steel": [
        ".AAAAAAA.",
        "AALLLLLAA",
        "ALBBBBBBA",
        "ALBBBBBBA",
        "ALBBBBBBA",
        "ABBBBBBBA",
        "ADDDDDDDA",
        "AADDDDDAA",
        ".AAAAAAA.",
    ],
    # 놋쇠 명판(2026-12-18) — 금고방 가구 이름패. 동 이름판·「미국동」 팻말과 같은 재질이라 화면 위 UI 가 아니라 가구에 붙은 판으로 읽힌다.
    "brass": [
        ".AAAAAAA.",
        "AAYYYYYAA",
        "AYQQQQQQA",
        "AQyyyyyyA",
        "AQyyyyyyA",
        "AQyyyyyyA",
        "AyyyyyyyA",
        "AAtttttAA",
        ".AAAAAAA.",
    ],
    # 나무틀 칠판(11×11, 자르는 폭 4) — 금고방 글판(배당·실현수익). 나무 틀 그대로, 면만 칠판 초록.
    "chalk": [
        ".AAAAAAAAA.",
        "AACCCCCCCAA",
        "ACcccccccbA",
        "ACcAAAAAcbA",
        "ACcAvvvAcbA",
        "ACcAvvvAcbA",
        "ACcAvvvAcbA",
        "ACcAAAAAcbA",
        "ActttttttbA",
        "AAbbbbbbbAA",
        ".AAAAAAAAA.",
    ],
    # 나무 틀(11×11, 자르는 폭 4) — 큰 창(범례·출입증). 바깥 자두 먹, 밝은 나무 테, 나무, 안쪽 먹, 짙은 면. 오른쪽·아래가 그늘.
    "wood": [
        ".AAAAAAAAA.",
        "AACCCCCCCAA",
        "ACcccccccbA",
        "ACcAAAAAcbA",
        "ACcAJJJAcbA",
        "ACcAJJJAcbA",
        "ACcAJJJAcbA",
        "ACcAAAAAcbA",
        "ActttttttbA",
        "AAbbbbbbbAA",
        ".AAAAAAAAA.",
    ],
}


# 명판 글자 배지 — 13×13 도트 원(로고 판과 같은 틀: 반폭 표 원, 자두 외곽선, 왼쪽 위 빛 한 줄, 오른쪽 아래 그늘). 라인 모자 색마다 한 장.
BADGES = {"yellow": ("y", "Y", "P"), "green": ("E", "j", "e"), "white": ("w", "W", "G"), "orange": ("O", "h", "o")}


def _spans(d):
    import math
    r = d / 2
    return [int(math.floor(math.sqrt(max(0, r * r - dy * dy)))) for dy in range(-(d // 2), d // 2 + 1)]


def badge(face, hi, sh):
    """13×13 — 바깥 지름 13 자두 먹, 안 지름 11 면. 빛·그늘은 안 원의 가장자리 한 칸만(면 한가운데는 한 색 — 글자 자리)."""
    rows = [["."] * 13 for _ in range(13)]
    for d, ch in ((13, "A"), (11, face)):
        for i, h in enumerate(_spans(d)):
            y = 6 - d // 2 + i
            for x in range(6 - h, 6 + h + 1):
                rows[y][x] = ch
    inner = _spans(11)
    for i, h in enumerate(inner):
        y = 1 + i
        for x in range(6 - h, 6 + h + 1):
            edge = abs(x - 6) == h or i == 0 or i == 10 or abs(x - 6) > inner[i - 1] if i else True
            if not edge:
                edge = i + 1 < len(inner) and abs(x - 6) > inner[i + 1]
            if edge:
                d = (x - 6) + (y - 6)
                if d < -3:
                    rows[y][x] = hi
                elif d > 3:
                    rows[y][x] = sh
    return ["".join(r) for r in rows]


# 닫기 X — 7×7 손으로 찍은 X. 단추의 배경 그림으로 깔아야 단추 테와 같이 기기 픽셀에 맞춰진다(글자·SVG 는 따로 맞춰져 한 칸 어긋났다).
XMARK = ["XX...XX", "XXX.XXX", ".XXXXX.", "..XXX..", ".XXXXX.", "XXX.XXX", "XX...XX"]
XCOLS = {"x-white": "W", "x-grey": "G", "x-yellow": "Y"}


# 게시판 쪽지(26단계 4차) — 종이에는 먹 테를 두르지 않는다(먹 테를 두르면 화면 판처럼 읽혔다). 왼쪽·위 밝은 종이(Y), 면(m), 오른쪽·아래 종이 그늘(M),
# 오른쪽 아래 귀가 접힌다(접힌 날개 M + 접힌 금 c, 그 너머는 비어 코르크가 보인다). 자르는 폭 3.
def _note():
    rows = []
    for y in range(9):
        r = ""
        for x in range(9):
            if x + y >= 15:
                ch = "."
            elif x + y == 14:
                ch = "M"
            elif x + y == 13:
                ch = "c"
            elif x == 8 or y == 8:
                ch = "M"
            elif x == 0 or y == 0:
                ch = "Y"
            else:
                ch = "m"
            r += ch
        rows.append(r)
    return rows


FRAMES["note"] = _note()
# 압정 4×4 — 둥근 머리(짙은 빨강 테 r, 면 R, 빛 한 점 Y)
PIN = [".rr.", "rYRr", "rRRr", ".rr."]
# 코르크 바탕 12×12 이음 무늬(순위 창 — 장면 게시판과 같은 판). 면 c 위에 짙은 알갱이 t·밝은 알갱이 C 를 고르지 않게 —
# 바둑판처럼 고르게 찍으면 이어 붙인 자리가 줄무늬로 읽힌다.
CORK = [
    "cccctccccccC",
    "cCccccccCccc",
    "ccccccctcccc",
    "ctccCccccccc",
    "cccccccccCct",
    "cccctcCccccc",
    "Cccccccccccc",
    "ccCccccctccc",
    "cccccCcccccC",
    "tcccccccccCc",
    "ccccCcctcccc",
    "ccCcccccccct",
]


def build():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, rows in FRAMES.items():
        n = len(rows)
        assert all(len(r) == n for r in rows), name
        im = Image.new("RGBA", (n, n), (0, 0, 0, 0))
        for y, r in enumerate(rows):
            for x, ch in enumerate(r):
                if ch != ".":
                    c = PAL[ch]
                    im.putpixel((x, y), (int(c[1:3], 16), int(c[3:5], 16), int(c[5:7], 16), 255))
        im.save(OUT / f"{name}.png")
    for name, cols in BADGES.items():
        rows = badge(*cols)
        im = Image.new("RGBA", (13, 13), (0, 0, 0, 0))
        for y, r in enumerate(rows):
            for x, ch in enumerate(r):
                if ch != ".":
                    c = PAL[ch]
                    im.putpixel((x, y), (int(c[1:3], 16), int(c[3:5], 16), int(c[5:7], 16), 255))
        im.save(OUT / f"badge-{name}.png")
    for name, ch in XCOLS.items():
        im = Image.new("RGBA", (7, 7), (0, 0, 0, 0))
        c = PAL[ch]
        for y, r in enumerate(XMARK):
            for x, v in enumerate(r):
                if v == "X":
                    im.putpixel((x, y), (int(c[1:3], 16), int(c[3:5], 16), int(c[5:7], 16), 255))
        im.save(OUT / f"{name}.png")
    im = Image.new("RGBA", (4, 4), (0, 0, 0, 0))
    for y, r in enumerate(PIN):
        for x, ch in enumerate(r):
            if ch != ".":
                c = PAL[ch]
                im.putpixel((x, y), (int(c[1:3], 16), int(c[3:5], 16), int(c[5:7], 16), 255))
    im.save(OUT / "pin.png")
    im = Image.new("RGBA", (12, 12), (0, 0, 0, 0))
    for y, r in enumerate(CORK):
        for x, ch in enumerate(r):
            c = PAL[ch]
            im.putpixel((x, y), (int(c[1:3], 16), int(c[3:5], 16), int(c[5:7], 16), 255))
    im.save(OUT / "cork.png")
    print(len(FRAMES), "틀 ·", len(BADGES), "배지 ·", len(XCOLS), "X →", OUT)


if __name__ == "__main__":
    build()
