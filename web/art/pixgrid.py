"""글자 격자 도구 — 그림 생성기(`gen_plant.py`)가 도형을 찍어 `*.txt` 로 남긴다. 굽기는 `scripts/build_sprites.py`.

예전 `gen_vehicles.py`(물류센터 트럭·지게차) 안에 있던 것을 옮겼다 — 그 그림들은 화면이 안 써서 걷었다(26단계 8차).
"""
from pathlib import Path

HERE = Path(__file__).parent


class Grid:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.px = [["."] * w for _ in range(h)]

    def rect(self, x, y, w, h, ch):
        for yy in range(max(0, y), min(self.h, y + h)):
            for xx in range(max(0, x), min(self.w, x + w)):
                self.px[yy][xx] = ch

    def box(self, x, y, w, h, fill, edge):
        self.rect(x, y, w, h, edge)
        self.rect(x + 1, y + 1, w - 2, h - 2, fill)

    def dot(self, x, y, ch):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.px[y][x] = ch

    def text(self):
        return "\n".join("".join(r) for r in self.px)


def write(name, size, frames, header):
    out = [header, f"@size {size[0]}x{size[1]}"]
    for fname, grid in frames:
        out += [f"== {fname}", grid.text()]
    (HERE / f"{name}.txt").write_text("\n".join(out) + "\n", encoding="utf-8")
