"""종목 도트 로고(25단계) — 토스 로고 그림을 13×13 동그라미로. 네트워크 없이 만든 그림으로 잰다."""
import io

from PIL import Image

from marketlens.factory import logos


def _near(px, rgb, tol=24):
    return all(abs(a - b) <= tol for a, b in zip(px[:3], rgb))


def _tile(bg=(40, 50, 70), mark=(255, 255, 255)):
    im = Image.new("RGBA", (480, 480), (*bg, 255))
    for y in range(200, 280):            # 판 가운데 작은 무늬(토스 그림처럼 3할 남짓)
        for x in range(210, 270):
            im.putpixel((x, y), (*mark, 255))
    buf = io.BytesIO()
    im.save(buf, "PNG")
    return buf.getvalue()


def test_pixelate_makes_a_13px_circle_with_plum_outline():
    out = logos.pixelate(_tile())
    assert out.size == (13, 13)
    assert out.getpixel((0, 0))[3] == 0                    # 모서리는 비었다
    assert out.getpixel((6, 0)) == logos.OUTLINE            # 위 가운데는 테두리
    assert _near(out.getpixel((6, 6)), (255, 255, 255))      # 가운데는 무늬
    assert _near(out.getpixel((2, 6)), (40, 50, 70))         # 가장자리 안쪽은 판 색


def test_small_mark_fills_the_circle():
    """무늬가 판의 3할이어도 원 안에서 여러 칸을 차지한다 — 통째로 줄이면 두세 칸으로 뭉친다."""
    out = logos.pixelate(_tile())
    white = sum(1 for y in range(13) for x in range(13) if _near(out.getpixel((x, y)), (255, 255, 255)))
    assert white >= 25


def test_bad_symbol_is_refused_without_network():
    import asyncio
    assert asyncio.run(logos.logo_png("../etc")) is None
    assert asyncio.run(logos.logo_png("")) is None


def _word_tile(bg=(20, 30, 160)):
    """가로로 긴 글자 로고 흉내 — 떨어진 글자 일곱 개(SAMSUNG 처럼)."""
    im = Image.new("RGBA", (480, 480), (*bg, 255))
    for k in range(7):
        for y in range(225, 255):
            for x in range(90 + k * 44, 90 + k * 44 + 30):
                im.putpixel((x, y), (255, 255, 255, 255))
    buf = io.BytesIO()
    im.save(buf, "PNG")
    return buf.getvalue()


def test_word_logo_becomes_a_plain_disc_with_ink():
    """글자 로고는 11칸으로 줄이면 줄·점이 된다 — 판 색 동그라미만 만들고 글자 색(ink)을 알린다(26단계 4차)."""
    out, info = logos.pixelate_info(_word_tile())
    assert info["kind"] == "word" and info["ink"] in ("#ffffff", "#fefefe", "#fdfdfd")
    assert all(_near(out.getpixel((x, 6)), (20, 30, 160)) for x in range(2, 11))   # 가운데 줄도 판 색뿐
    _, mark = logos.pixelate_info(_tile())
    assert mark["kind"] == "mark"


def test_majority_keeps_background_gaps():
    """무늬 사이 판 색 틈(마이크로소프트 네 칸 사이 같은)이 메워지지 않는다 — 다수결에 무늬 덤을 주지 않는다."""
    im = Image.new("RGBA", (480, 480), (40, 50, 70, 255))
    for (x0, y0) in ((180, 180), (244, 180), (180, 244), (244, 244)):
        for y in range(y0, y0 + 56):
            for x in range(x0, x0 + 56):
                im.putpixel((x, y), (255, 255, 255, 255))
    buf = io.BytesIO(); im.save(buf, "PNG")
    out = logos.pixelate(buf.getvalue())
    assert _near(out.getpixel((6, 6)), (40, 50, 70))        # 네 칸 사이 가운데는 판 색
