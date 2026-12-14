"""도트 세상 그림 굽기 — `web/art/*.txt`(글자 격자) → `web/public/sprites/<이름>.png` + `sprites.json`.

돈 드는 도구 없이 그림을 저장소 안에서 고치고 diff 로 볼 수 있게 만든 길이다(사용자: 돈 쓰지 말 것, 2026-12-14).
- 팔레트는 `web/art/palette.txt` 한 벌. 거기 없는 글자가 나오면 **멈춘다** — 색이 조용히 늘어나면 세상이 갈라진다.
- 파일 하나 = 시트 하나. 파일 맨 위 `@size WxH` 가 프레임 크기, `== 이름` 아래 H 줄이 한 프레임.
  `== 이름 < 다른이름 flip` 이면 다른 프레임을 좌우로 뒤집는다(왼쪽 걷기 = 오른쪽 걷기 뒤집기).
- 프레임은 가로로 늘어놓는다. `sprites.json` 이 시트마다 프레임 크기·이름 순서를 들고 있다(Phaser spritesheet 그대로).
- `--preview` 는 모든 시트를 8배로 키운 미리보기를 `~/scratch/ml-shots/sprites-preview.png` 에 남긴다(눈으로 보는 용).

    python scripts/build_sprites.py [--preview]     # Pillow 가 있는 파이썬(서버 venv 에는 안 넣는다 — 굽는 도구일 뿐)
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / "web" / "art"
OUT = ROOT / "web" / "public" / "sprites"


def palette() -> dict[str, tuple[int, int, int, int]]:
    pal = {}
    for line in (ART / "palette.txt").read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        ch, colour = line.split()[:2]
        pal[ch] = (0, 0, 0, 0) if colour == "transparent" else (*bytes.fromhex(colour[1:]), 255)
    return pal


def parse(path: Path, pal) -> tuple[int, int, list[tuple[str, Image.Image]]]:
    lines = [l.rstrip("\n") for l in path.read_text(encoding="utf-8").splitlines()]
    size = next(l for l in lines if l.startswith("@size"))
    w, h = map(int, size.split()[1].split("x"))
    frames: dict[str, Image.Image] = {}
    order: list[str] = []
    i = 0
    while i < len(lines):
        line = lines[i]
        if not line.startswith("=="):
            i += 1
            continue
        head = line[2:].split()
        name = head[0]
        if len(head) >= 3 and head[1] == "<":
            src = frames[head[2]]
            img = src.transpose(Image.FLIP_LEFT_RIGHT) if "flip" in head[3:] else src.copy()
            i += 1
        else:
            rows = lines[i + 1:i + 1 + h]
            img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
            for y, row in enumerate(rows):
                if len(row) != w:
                    raise SystemExit(f"{path.name}:{name} {y}번째 줄 폭이 {len(row)} (기대 {w})")
                for x, ch in enumerate(row):
                    if ch not in pal:
                        raise SystemExit(f"{path.name}:{name} 팔레트에 없는 글자 {ch!r} ({x},{y})")
                    img.putpixel((x, y), pal[ch])
            i += 1 + h
        frames[name] = img
        order.append(name)
    return w, h, [(n, frames[n]) for n in order]


def main() -> None:
    pal = palette()
    OUT.mkdir(parents=True, exist_ok=True)
    atlas = {}
    sheets = []
    for path in sorted(ART.glob("*.txt")):
        if path.name == "palette.txt":
            continue
        w, h, frames = parse(path, pal)
        sheet = Image.new("RGBA", (w * len(frames), h), (0, 0, 0, 0))
        for k, (_, img) in enumerate(frames):
            sheet.alpha_composite(img, (k * w, 0))
        sheet.save(OUT / f"{path.stem}.png")
        atlas[path.stem] = {"frameWidth": w, "frameHeight": h, "frames": [n for n, _ in frames]}
        sheets.append((path.stem, sheet))
    (OUT / "sprites.json").write_text(json.dumps(atlas, ensure_ascii=False, indent=1), encoding="utf-8")
    # 화면(Phaser)이 굽기 전에 프레임 크기를 알아야 해서 같은 표를 TS 로도 남긴다 — 손으로 고치지 말 것.
    gen = ROOT / "web" / "src" / "plant" / "atlas.gen.ts"
    gen.parent.mkdir(parents=True, exist_ok=True)
    gen.write_text("// scripts/build_sprites.py 가 만든다 — 손으로 고치지 말 것.\n"
                   f"export const ATLAS = {json.dumps(atlas, ensure_ascii=False)} as const;\n", encoding="utf-8")
    print(f"{len(atlas)}개 시트 → {OUT}")
    if "--preview" in sys.argv:
        S = 8
        width = max(s.width for _, s in sheets) * S + 20
        height = sum(s.height * S + 30 for _, s in sheets) + 10
        can = Image.new("RGBA", (width, height), (90, 96, 104, 255))
        d = ImageDraw.Draw(can)
        y = 10
        for name, s in sheets:
            d.text((10, y), name, fill="white")
            can.alpha_composite(s.resize((s.width * S, s.height * S), Image.NEAREST), (10, y + 14))
            y += s.height * S + 30
        dest = Path.home() / "scratch" / "ml-shots" / "sprites-preview.png"
        can.save(dest)
        print("미리보기", dest)


if __name__ == "__main__":
    main()
