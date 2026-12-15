"""아무 종목이나 도트 로고(25단계) — 다른 사람이 써도 자기 종목 로고가 손그림 로고와 같은 꼴로 보이게.

손그림 로고(`web/art/gen_plant.py` `LOGOS`)가 있으면 그게 먼저다(화면이 고른다). 없으면 여기서 만든다:
토스 로고 그림(`static.toss.im/png-icons/securities/icn-sec-fill-{심볼}.png` — 판 색 정사각형 + 흰 무늬)을 받아
**13×13, 안쪽 지름 11 동그라미 + 자두 먹 테두리**(손그림과 같은 틀)로 줄인다.

뭉개지지 않게 하는 셋(처음 자동 축소는 흐릿한 얼룩이었다):
1. 색을 **3개로 묶는다**(판 색 + 무늬 색 둘, k-평균). 중간색이 안 생겨 칸마다 또렷하다.
2. 줄일 때 **칸마다 가장 많은 색**(다수결)을 쓴다 — 평균을 내면 가장자리가 섞인 색이 된다.
3. 무늬가 너무 작아 사라지면(한 칸도 안 남으면) 한 단계 덜 줄인 판에서 다시 고른다 — 로고가 판 색만 남지 않게.
4. (26단계 4차) 다수결에 무늬 쪽 덤을 주지 않는다 — 덤(×1.6)이 판 색 틈(SK 날개 사이·MS 네 칸 사이·애플 한 입)을 메워 얼룩이 됐다.
5. **글자 로고(SAMSUNG·kakao·「나스닥 100」)는 줄이지 않는다** — 11칸으로 글자는 못 남는다(줄·점이 됐다). 무늬가 옆으로 길거나(가로/세로 ≥ 2.2)
   따로 떨어진 조각이 다섯 이상이면 글자 로고로 보고 **판 색 동그라미만** 만든다. 화면이 그 위에 이름 첫 글자를 무늬 색(`ink`)으로 얹는다.

받은 그림과 만든 도트는 `store_data/logos/`(gitignore)에 묵힌다. 토스에 로고가 없으면 None(화면은 글자 배지).
보내는 것은 종목 심볼뿐이다(토스 CDN).
"""
from __future__ import annotations

import io
import json
from pathlib import Path

from PIL import Image

import httpx

STORE = Path(__file__).resolve().parents[3] / "store_data" / "logos"
CDN = "https://static.toss.im/png-icons/securities/icn-sec-fill-{}.png"
SIZE, INNER = 13, 5.6
VERSION = 3                        # 줄이는 방식을 바꾸면 올린다 — 옛 방식으로 묵힌 그림을 지우지 않고 새로 만든다
OUTLINE = (63, 38, 49, 255)        # Kenney 자두 먹 #3f2631 — 손그림 로고 테와 같다


def _safe(symbol: str) -> str | None:
    s = str(symbol or "")
    return s if s and len(s) <= 16 and all(c.isalnum() or c in ".-" for c in s) else None


def _d2(p, q) -> int:
    return sum((a - b) ** 2 for a, b in zip(p, q))


def _palette(img, k: int = 4) -> list[tuple[int, int, int]]:
    """그림의 대표색 최대 k 개(작은 k-평균). 판 색이 첫째(가장자리에서 가장 흔한 색).
    씨앗은 '이미 고른 색에서 가장 먼 색'을 차례로 — 세 띠 로고(GS)의 셋째 색이 평균에 묻히지 않게.
    가까운 두 색(가장자리 섞임)은 하나로 합친다."""
    px = list(img.convert("RGB").resize((64, 64), Image.NEAREST).getdata())
    edge = px[:64] + px[-64:]
    bg = max(set(edge), key=edge.count)
    cents = [bg]
    while len(cents) < k:
        far = max(px, key=lambda p: min(_d2(p, c) for c in cents))
        if min(_d2(far, c) for c in cents) < 60 ** 2:
            break
        cents.append(far)
    for _ in range(8):
        groups: list[list] = [[] for _ in cents]
        for p in px:
            groups[min(range(len(cents)), key=lambda i: _d2(p, cents[i]))].append(p)
        cents = [tuple(sum(c[i] for c in g) // len(g) for i in range(3)) if g else cents[j] for j, g in enumerate(groups)]
        cents = [c for j, c in enumerate(cents) if groups[j] or j == 0]
    # 너무 적은 색(전체의 1% 미만 — 가장자리 섞임)은 버린다
    counts = [sum(1 for p in px if min(range(len(cents)), key=lambda i: _d2(p, cents[i])) == j) for j in range(len(cents))]
    cents = [c for j, c in enumerate(cents) if j == 0 or counts[j] >= len(px) * 0.01]
    return cents


def _parts(mask: list[list[bool]], least: int = 8) -> int:
    """무늬 칸의 따로 떨어진 조각 수(4방향 이웃, 티끌 `least` 칸 미만은 안 센다)."""
    h, w = len(mask), len(mask[0])
    seen = [[False] * w for _ in range(h)]
    n = 0
    for y in range(h):
        for x in range(w):
            if not mask[y][x] or seen[y][x]:
                continue
            stack, size = [(x, y)], 0
            seen[y][x] = True
            while stack:
                cx, cy = stack.pop()
                size += 1
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < w and 0 <= ny < h and mask[ny][nx] and not seen[ny][nx]:
                        seen[ny][nx] = True
                        stack.append((nx, ny))
            n += size >= least
    return n


def _hex(c) -> str:
    return "#%02x%02x%02x" % tuple(c[:3])


def pixelate_info(raw: bytes):
    """토스 로고 그림 → (13×13 RGBA 도트, {"kind": "mark"|"word", "ink": "#rrggbb"})."""
    src = Image.open(io.BytesIO(raw)).convert("RGBA")
    bgfill = Image.new("RGBA", src.size, (255, 255, 255, 255))
    src = Image.alpha_composite(bgfill, src).convert("RGB")
    pal = _palette(src)

    def nearest(p):
        return min(range(len(pal)), key=lambda i: sum((a - b) ** 2 for a, b in zip(p, pal[i])))

    # 토스 그림은 판 한가운데 무늬가 3할 남짓이다 — 통째로 줄이면 무늬가 두세 칸으로 뭉친다.
    # 무늬(판 색이 아닌 칸)의 테두리 상자를 잘라 원 안 9칸에 꽉 채운다. 판 색은 둘레를 채운다.
    small = src.resize((120, 120), Image.BOX)
    lab = [[nearest(small.getpixel((x, y))) for x in range(120)] for y in range(120)]
    xs = [x for y in range(120) for x in range(120) if lab[y][x] != 0]
    ys = [y for y in range(120) for x in range(120) if lab[y][x] != 0]
    counts = [sum(row.count(i) for row in lab) for i in range(len(pal))]
    ink = pal[max(range(1, len(pal)), key=lambda i: counts[i])] if len(pal) > 1 else (255, 255, 255)
    kind = "mark"
    if xs:
        x0, x1, y0, y1 = min(xs), max(xs) + 1, min(ys), max(ys) + 1
        if (x1 - x0) / max(1, y1 - y0) >= 2.2 or _parts([[v != 0 for v in row] for row in lab]) >= 5:
            kind = "word"
        mx, my = (x0 + x1) / 2, (y0 + y1) / 2
        # 무늬의 가장 먼 점이 원(반지름 5.6칸) 안 4.9칸에 오게 — 둥근 무늬는 크게, 모난 무늬(테슬라 T)는 덜 크게
        reach = max(((x + 0.5 - mx) ** 2 + (y + 0.5 - my) ** 2) ** 0.5 for x, y in zip(xs, ys))
        side = max(max(x1 - x0, y1 - y0) * 1.08, reach * 11 / 4.9)
        cx0, cy0 = mx - side / 2, my - side / 2
    else:
        side, cx0, cy0 = 120.0, 0.0, 0.0
    N = 11   # 원 안 11칸을 다 쓴다 — 9칸이면 애플의 잎·한 입이 지워진다. 모서리 칸은 원 밖이라 버려진다
    cells = [[0] * N for _ in range(N)]
    if kind == "mark":
        for cy in range(N):
            for cx in range(N):
                votes = [0] * len(pal)
                for sy in range(6):
                    for sx in range(6):
                        x = int(cx0 + (cx + (sx + 0.5) / 6) * side / N)
                        y = int(cy0 + (cy + (sy + 0.5) / 6) * side / N)
                        votes[lab[y][x] if 0 <= x < 120 and 0 <= y < 120 else 0] += 1
                cells[cy][cx] = max(range(len(pal)), key=lambda i: votes[i])   # 덤 없는 다수결 — 판 색 틈도 살아남는다
    out = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    c = 6.0
    inside = lambda x, y: (x - c) ** 2 + (y - c) ** 2 <= INNER ** 2  # noqa: E731
    for y in range(SIZE):
        for x in range(SIZE):
            if inside(x, y):
                i = cells[y - 1][x - 1] if 1 <= y <= 11 and 1 <= x <= 11 else 0
                out.putpixel((x, y), (*pal[i], 255))
    for y in range(SIZE):
        for x in range(SIZE):
            if not inside(x, y) and any(0 <= x + dx < SIZE and 0 <= y + dy < SIZE and inside(x + dx, y + dy)
                                        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                out.putpixel((x, y), OUTLINE)
    return out, {"kind": kind, "ink": _hex(ink)}


def pixelate(raw: bytes):
    """토스 로고 그림 → 13×13 RGBA 도트(PIL Image)."""
    return pixelate_info(raw)[0]


async def logo_png(symbol: str) -> bytes | None:
    """종목 도트 로고 PNG(13×13)만."""
    got = await logo_entry(symbol)
    return got[0] if got else None


async def logo_entry(symbol: str) -> tuple[bytes, dict] | None:
    """종목 도트 로고 PNG(13×13)와 그 꼴({"kind", "ink"}). 묵혀 둔 것이 있으면 그것, 토스에 로고가 없으면 None(그 사실도 묵힌다)."""
    sym = _safe(symbol)
    if not sym:
        return None
    STORE.mkdir(parents=True, exist_ok=True)
    done, none = STORE / f"{sym}.v{VERSION}.png", STORE / f"{sym}.none"
    meta = STORE / f"{sym}.v{VERSION}.json"
    if done.exists() and meta.exists():
        return done.read_bytes(), json.loads(meta.read_text(encoding="utf-8"))
    if none.exists():
        return None
    try:
        async with httpx.AsyncClient(timeout=8.0) as http:
            res = await http.get(CDN.format(sym))
        if res.status_code != 200 or not res.content:
            none.write_text("", encoding="utf-8")
            return None
        img, info = pixelate_info(res.content)
    except Exception:  # noqa: BLE001 — 그림 하나 때문에 화면이 서지 않게. 다음에 다시 묻는다.
        return None
    buf = io.BytesIO()
    img.save(buf, "PNG")
    done.write_bytes(buf.getvalue())
    meta.write_text(json.dumps(info), encoding="utf-8")
    return buf.getvalue(), info
