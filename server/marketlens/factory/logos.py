"""아무 종목이나 도트 로고 — 코드로 찍는 모노그램(2026-12-16, 사용자 "코드 도트로 찍을 때 굉장히 잘 찍어봐").

손그림 로고(`web/art/gen_plant.py` `LOGOS`)가 있으면 그게 먼저다(화면이 고른다). 없으면 여기서 찍는다:
**13×13, 안쪽 지름 11 동그라미 + 자두 먹 테두리**(손그림과 같은 틀) 위에 이름 첫 글자 하나.

- **토스 그림을 받지 않는다.** 예전(25단계)엔 토스 앱 아이콘(`static.toss.im`)을 받아 줄였는데, 그건 공개 API 가 아니라
  토스 앱이 쓰는 그림이다. 여러 사람이 쓰고 토스에 보여 줄 물건이라 걷었다. 이제 네트워크를 쓰지 않는다.
- 글자는 갈무리7(OFL, `fonts/Galmuri-OFL.md`)을 **제 크기(8px)** 로, 안티에일리어싱 없이 — 한글 7×7·영문 7칸 높이가 원 안 8×8 에 들어간다.
  글자 고르기: 이름이 한글·영문으로 시작하면 그 첫 글자(「LG에너지솔루션」→ L, 「현대차」→ 현), 아니면 티커 첫 글자. 숫자 종목코드는 쓰지 않는다.
- 판 색은 팔레트(`web/art/palette.txt`)의 로고 판 색 중 하나를 **심볼로 정한다**(crc32) — 같은 종목은 언제나 같은 색, 뜻은 없다
  (빨강·파랑이 오르내림으로 읽히지 않게 범례가 「로고 색은 이름표」라고 밝힌다). 밝은 판이면 글자를 자두 먹으로.
- **회사 로고(손그림 `LOGOS`)는 기본으로 켠다**(35단계, 사용자 2026-12-17 "회사 로고 디자인 도트로 다 찍어 … 느낌 내는거면" — 그 전엔
  2026-12-16 결정으로 기본 끔이었다). 대표 색 + 단순한 모양의 '느낌'만 찍는다(`web/art/brand_logos.py`). 여러 사람·토스에 보여 줄 때는
  이 PC 의 `.env` 에 `FACTORY_BRAND_LOGOS=0` 을 두면 모노그램만 나간다.
  켜고 끄는 곳은 여기 한 곳 — 화면은 늘 `/api/factory/logo/{심볼}` 만 부른다.
"""
from __future__ import annotations

import io
import json
import os
import re
import zlib
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageFont

SIZE, INNER = 13, 5.6
FONT = Path(__file__).with_name("fonts") / "Galmuri7.ttf"
SPRITES = Path(__file__).resolve().parents[3] / "web" / "public" / "sprites"

# palette.txt 글자 → 색. 판(배경)·글자 둘. 밝은 판(주황·하늘·노랑·연두)은 자두 먹 글자.
_C = {"3": "#0b3c7a", "4": "#d90a2b", "7": "#0a3a8c", "u": "#3f6aa8", "e": "#307e4d", "5": "#3a4250", "b": "#725839",
      "v": "#24473a", "8": "#f39a1d", "9": "#29a8e0", "Q": "#fdbe53", "p": "#7cc242", "W": "#f6f6f6", "A": "#3f2631"}
BOARDS = (("3", "W"), ("4", "W"), ("7", "W"), ("u", "W"), ("e", "W"), ("5", "W"), ("b", "W"), ("v", "W"),
          ("8", "A"), ("9", "A"), ("Q", "A"), ("p", "A"))


def _rgba(h: str) -> tuple[int, int, int, int]:
    return int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16), 255


OUTLINE = _rgba(_C["A"])
_SAFE = re.compile(r"^[0-9A-Za-z.\-]{1,16}$")


def letter(symbol: str, name: str | None) -> str:
    """찍을 글자 하나. 이름이 한글·영문으로 시작하면 그것, 아니면 티커의 첫 영문. 없으면 빈 글자(판만)."""
    for ch in (name or "").strip():
        if "가" <= ch <= "힣" or ch.isascii() and ch.isalpha():
            return ch.upper()
        break
    for ch in symbol:
        if ch.isascii() and ch.isalpha():
            return ch.upper()
    return ""


def board(symbol: str) -> tuple[str, str]:
    """(판 색, 글자 색) 팔레트 글자 — 심볼로 정해져 늘 같다."""
    return BOARDS[zlib.crc32(symbol.upper().encode()) % len(BOARDS)]


@lru_cache(maxsize=1)
def _font() -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONT), 8)


def monogram(symbol: str, name: str | None = None) -> Image.Image:
    """13×13 RGBA — 동그라미 판 + 자두 먹 테 + 가운데 글자 하나."""
    bg, ink = board(symbol)
    out = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    c = 6.0
    inside = lambda x, y: (x - c) ** 2 + (y - c) ** 2 <= INNER ** 2  # noqa: E731
    for y in range(SIZE):
        for x in range(SIZE):
            if inside(x, y):
                out.putpixel((x, y), _rgba(_C[bg]))
            elif any(0 <= x + dx < SIZE and 0 <= y + dy < SIZE and inside(x + dx, y + dy)
                     for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                out.putpixel((x, y), OUTLINE)
    ch = letter(symbol, name)
    if ch:
        mask = _font().getmask(ch, mode="1")
        box = mask.getbbox()
        if box:
            w, h = box[2] - box[0], box[3] - box[1]
            ox, oy = 6 - (w - 1) // 2, 6 - (h - 1) // 2          # 가운데(6,6)에 — 짝수 폭은 왼쪽으로 반 칸
            for y in range(box[1], box[3]):
                for x in range(box[0], box[2]):
                    if mask.getpixel((x, y)):
                        out.putpixel((ox + x - box[0], oy + y - box[1]), _rgba(_C[ink]))
    return out


def brand_on() -> bool:
    """회사 로고(손그림)를 쓰나 — 기본은 켬, 이 PC `.env` 의 `FACTORY_BRAND_LOGOS=0` 이면 끔."""
    return os.environ.get("FACTORY_BRAND_LOGOS", "").strip() != "0"


@lru_cache(maxsize=1)
def _brand_sheet() -> tuple[Image.Image, list[str]] | None:
    try:
        meta = json.loads((SPRITES / "sprites.json").read_text(encoding="utf-8"))
        frames = (meta.get("sheets") or meta)["p_logo"]["frames"]
        return Image.open(SPRITES / "p_logo.png").convert("RGBA"), list(frames)
    except (OSError, KeyError, ValueError):
        return None


def brand(symbol: str) -> Image.Image | None:
    """손그림 회사 로고 13×13 — 꺼져 있거나 그 종목 그림이 없으면 None."""
    got = _brand_sheet() if brand_on() else None
    if not got or symbol not in got[1]:
        return None
    i = got[1].index(symbol)
    return got[0].crop((i * SIZE, 0, i * SIZE + SIZE, SIZE))


@lru_cache(maxsize=512)
def _png(symbol: str, name: str | None, branded: bool) -> bytes:
    buf = io.BytesIO()
    ((brand(symbol) if branded else None) or monogram(symbol, name)).save(buf, "PNG")
    return buf.getvalue()


def logo_png(symbol: str, name: str | None = None) -> bytes | None:
    """로고 PNG(13×13) — 회사 로고를 켰고 그림이 있으면 그것, 아니면 모노그램. 심볼이 이상하면 None."""
    if not _SAFE.match(symbol or ""):
        return None
    return _png(symbol, name, brand_on())
