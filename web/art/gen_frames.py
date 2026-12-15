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

# 9×9 는 자르는 폭 3(나무만 11×11·4, 이름표는 5×5·2). 가운데 3×3 이 판 면(fill).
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
    # 작은 이름표(5×5, 자르는 폭 2) — 진열장 이름판·유리 안 글·금고 문 글·명판 꼬리표. 판이 낮아 9칸 틀로는 위아래가 겹친다.
    "tag": [
        ".AAA.",
        "ANNNA",
        "ANJJA",
        "AJJJA",
        ".AAA.",
    ],
    "tag-steel": [
        ".AAA.",
        "ALLLA",
        "ALBBA",
        "ADDDA",
        ".AAA.",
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
    print(len(FRAMES), "틀 →", OUT)


if __name__ == "__main__":
    build()
