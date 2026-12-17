"""종목 도트 로고 — 코드로 찍는 모노그램(토스 그림을 받지 않는다)."""
import io
from pathlib import Path

from PIL import Image

from marketlens.factory import logos


def test_letter_picks_name_first_then_ticker():
    assert logos.letter("005380", "현대차") == "현"
    assert logos.letter("373220", "LG에너지솔루션") == "L"        # 이름이 영문으로 시작하면 종목코드 숫자가 아니라 L
    assert logos.letter("QWER", None) == "Q"
    assert logos.letter("QWER", "qwer holdings") == "Q"
    assert logos.letter("005930", None) == ""                     # 숫자만이면 판만


def test_monogram_is_a_ringed_disc_with_a_centered_glyph():
    im = logos.monogram("ZXCV")
    assert im.size == (13, 13)
    assert im.getpixel((0, 0))[3] == 0                            # 모서리는 비움
    assert im.getpixel((6, 0)) == logos.OUTLINE                   # 위 가운데는 테두리
    bg = im.getpixel((2, 6))
    glyph = [(x, y) for y in range(13) for x in range(13) if im.getpixel((x, y))[3] and im.getpixel((x, y)) not in (bg, logos.OUTLINE)]
    xs, ys = [x for x, _ in glyph], [y for _, y in glyph]
    assert glyph and 5 <= (min(xs) + max(xs)) / 2 <= 7 and 5 <= (min(ys) + max(ys)) / 2 <= 7
    assert len({im.getpixel(p) for p in glyph}) == 1               # 안티에일리어싱 없음 — 글자 색 하나


def test_same_symbol_same_board():
    assert logos.board("ZXCV") == logos.board("zxcv")
    assert logos.monogram("ZXCV").tobytes() == logos.monogram("ZXCV").tobytes()


def test_png_rejects_odd_symbols_and_never_touches_network():
    assert logos.logo_png("../etc") is None and logos.logo_png("") is None
    im = Image.open(io.BytesIO(logos.logo_png("AAPL", "애플")))
    assert im.size == (13, 13)
    src = Path(logos.__file__).read_text(encoding="utf-8")
    assert "httpx" not in src and "toss.im" not in src.split('"""', 2)[2]   # 토스 그림을 받지 않는다


def test_brand_logos_are_on_unless_this_pc_turns_them_off(monkeypatch):
    """회사 로고(손그림)는 기본으로 켠다(35단계) — `FACTORY_BRAND_LOGOS=0` 이면 모노그램만, 그림이 없는 종목은 언제나 모노그램."""
    logos._png.cache_clear()
    monkeypatch.setenv("FACTORY_BRAND_LOGOS", "0")
    off = Image.open(io.BytesIO(logos.logo_png("AAPL", "애플"))).convert("RGBA")
    assert off.tobytes() == logos.monogram("AAPL", "애플").tobytes()
    monkeypatch.delenv("FACTORY_BRAND_LOGOS", raising=False)
    on = Image.open(io.BytesIO(logos.logo_png("AAPL", "애플"))).convert("RGBA")
    assert on.tobytes() != off.tobytes() and on.tobytes() == logos.brand("AAPL").tobytes()
    assert logos.brand("JPM") is not None and logos.brand("105560") is not None      # 35단계 넓힌 것도 판에 있다
    assert logos.brand("ZXCV") is None                                       # 손그림이 없으면 모노그램으로
    plain = Image.open(io.BytesIO(logos.logo_png("ZXCV"))).convert("RGBA")
    assert plain.tobytes() == logos.monogram("ZXCV").tobytes()


def test_logo_is_revalidated_by_content_tag():
    """로고는 그림 꼬리표(ETag)로 매번 확인한다 — 7일 묵히면 로고를 새로 찍어도 옛 그림이 남았다(35단계, 실제 화면에서 봄)."""
    from fastapi.testclient import TestClient
    from marketlens.api.app import app
    c = TestClient(app)
    first = c.get("/api/factory/logo/AAPL?name=애플")
    assert first.status_code == 200 and first.headers["cache-control"] == "no-cache" and first.headers["etag"]
    again = c.get("/api/factory/logo/AAPL?name=애플", headers={"If-None-Match": first.headers["etag"]})
    assert again.status_code == 304 and again.content == b""
