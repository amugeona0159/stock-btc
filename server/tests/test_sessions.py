"""지금 장이 열려 있나 — 토스 장 운영 정보 기준(공휴일·조기 마감·미국 새벽)."""
from __future__ import annotations

import asyncio

import pandas as pd

from marketlens.factory import sessions
from marketlens.factory.sessions import _body as real_body, _windows as real_windows
from marketlens.providers import toss


def ms(stamp):
    return int(pd.Timestamp(stamp).timestamp() * 1000)


def kr_day(date, start="09:00", end="15:30"):
    return {"date": date, "integrated": {"regularMarket": {"startTime": f"{date}T{start}:00+09:00",
                                                          "endTime": f"{date}T{end}:00+09:00"}}}


HOLIDAY = {"result": {"today": {"date": "2026-05-05", "integrated": None},
                      "previousBusinessDay": kr_day("2026-05-04"), "nextBusinessDay": kr_day("2026-05-06")}}


def ask(monkeypatch, body, market, now):
    async def fake(code, date):
        return body
    monkeypatch.setattr(toss, "market_calendar", fake)
    monkeypatch.setattr(type(toss.client), "configured", property(lambda self: True))
    monkeypatch.setattr(sessions, "_windows", real_windows)
    monkeypatch.setattr(sessions, "_body", real_body)
    sessions._cache.clear()
    sessions._bodies.clear()
    return asyncio.run(sessions.state(market, now))


def test_holiday_on_a_weekday_is_closed(monkeypatch):
    s = ask(monkeypatch, HOLIDAY, "kr", ms("2026-05-05T10:00:00+09:00"))   # 화요일 어린이날
    assert s == {"marketOpen": False, "nextOpen": ms("2026-05-06T09:00:00+09:00"), "source": "toss", "holiday": True}


def test_early_close_follows_toss_times(monkeypatch):
    body = {"result": {"today": kr_day("2026-12-30", end="13:00"), "previousBusinessDay": kr_day("2026-12-29"),
                       "nextBusinessDay": kr_day("2027-01-04", start="10:00")}}
    assert ask(monkeypatch, body, "kr", ms("2026-12-30T12:59:00+09:00"))["marketOpen"] is True
    late = ask(monkeypatch, body, "kr", ms("2026-12-30T13:10:00+09:00"))
    assert late["marketOpen"] is False and late["nextOpen"] == ms("2027-01-04T10:00:00+09:00"), "개장 지연도 토스 시각"
    assert late["holiday"] is False, "일찍 끝난 날은 휴장일이 아니다"


def test_us_night_session_belongs_to_previous_kst_day(monkeypatch):
    def us_day(date, nxt):
        return {"date": date, "regularMarket": {"startTime": f"{date}T23:30:00+09:00", "endTime": f"{nxt}T06:00:00+09:00"}}
    body = {"result": {"previousBusinessDay": us_day("2026-12-14", "2026-12-15"), "today": us_day("2026-12-15", "2026-12-16"),
                       "nextBusinessDay": us_day("2026-12-16", "2026-12-17")}}
    assert ask(monkeypatch, body, "us", ms("2026-12-15T02:00:00+09:00"))["marketOpen"] is True, "KST 새벽은 전일 창 안"
    assert ask(monkeypatch, body, "us", ms("2026-12-15T12:00:00+09:00"))["nextOpen"] == ms("2026-12-15T23:30:00+09:00")


def test_without_toss_it_falls_back_to_weekdays_and_says_so(monkeypatch):
    async def down(code, date):
        raise RuntimeError("막힘")
    ask(monkeypatch, HOLIDAY, "kr", ms("2026-05-05T10:00:00+09:00"))      # 토스를 '켠' 상태로 만들고
    monkeypatch.setattr(toss, "market_calendar", down)                     # 그 토스가 막혔을 때
    sessions._cache.clear()
    sessions._bodies.clear()                                               # 원문 캐시도(달력 원문은 `_body` 가 묵힌다)
    s = asyncio.run(sessions.state("kr", ms("2026-05-05T10:00:00+09:00")))
    assert s["source"] == "weekdays" and s["marketOpen"] is True, "주말만 아는 계산은 공휴일을 모른다 — 그렇다고 밝힌다"
    assert asyncio.run(sessions.state("crypto", ms("2026-05-05T10:00:00+09:00")))["source"] == "always"


def kr_full(date):
    """국내 통합(KRX+NXT) 하루 — 프리 08:00~08:50(시가 단일가 ~09:00) · 정규 09:00~15:30(종가 단일가 15:20~) · 애프터 15:30~20:00."""
    t = lambda hm: f"{date}T{hm}:00+09:00"
    return {"date": date, "integrated": {
        "preMarket": {"startTime": t("08:00"), "singlePriceAuctionStartTime": t("08:50"), "endTime": t("09:00")},
        "regularMarket": {"startTime": t("09:00"), "singlePriceAuctionStartTime": t("15:20"), "endTime": t("15:30")},
        "afterMarket": {"startTime": t("15:30"), "singlePriceAuctionEndTime": t("16:00"), "endTime": t("20:00")}}}


def phase_at(monkeypatch, body, market, now):
    async def fake(code, date):
        return body
    monkeypatch.setattr(toss, "market_calendar", fake)
    monkeypatch.setattr(type(toss.client), "configured", property(lambda self: True))
    monkeypatch.setattr(sessions, "_windows", real_windows)
    monkeypatch.setattr(sessions, "_body", real_body)
    sessions._cache.clear()
    sessions._bodies.clear()
    return asyncio.run(sessions.phase(market, now))


KR_DAY = {"result": {"previousBusinessDay": kr_full("2026-12-11"), "today": kr_full("2026-12-14"),
                     "nextBusinessDay": kr_full("2026-12-15")}}


def test_kr_shift_phases_follow_the_calendar(monkeypatch):
    """한 날의 근무 단계 — 프리·시가 단일가·정규·종가 단일가·애프터·마감이 토스 시각 그대로 갈린다."""
    for hm, want in [("07:30", "closed"), ("08:10", "pre"), ("08:55", "open_auction"), ("10:00", "regular"),
                     ("15:25", "close_auction"), ("17:00", "after"), ("21:00", "closed")]:
        got = phase_at(monkeypatch, KR_DAY, "kr", ms(f"2026-12-14 {hm}+09:00"))
        assert got["phase"] == want, (hm, got)
    got = phase_at(monkeypatch, KR_DAY, "kr", ms("2026-12-14 21:00+09:00"))
    assert got["next"] == {"phase": "pre", "at": ms("2026-12-15 08:00+09:00")}, "다음 근무와 그 시각을 같이 낸다"


def test_us_day_market_and_after_market(monkeypatch):
    """미국 — 토스 데이마켓(한국 낮)·프리·정규·애프터. 미국 날짜 기준이라 한국 새벽은 전날 세션 안이다."""
    def us(date, nxt):
        return {"date": date,
                "dayMarket": {"startTime": f"{date}T10:00:00+09:00", "endTime": f"{date}T17:30:00+09:00"},
                "preMarket": {"startTime": f"{date}T18:00:00+09:00", "endTime": f"{date}T23:30:00+09:00"},
                "regularMarket": {"startTime": f"{date}T23:30:00+09:00", "endTime": f"{nxt}T06:00:00+09:00"},
                "afterMarket": {"startTime": f"{nxt}T06:00:00+09:00", "endTime": f"{nxt}T09:50:00+09:00"}}
    body = {"result": {"previousBusinessDay": us("2026-12-11", "2026-12-12"), "today": us("2026-12-14", "2026-12-15"),
                       "nextBusinessDay": us("2026-12-15", "2026-12-16")}}
    for stamp, want in [("2026-12-14 12:00+09:00", "day"), ("2026-12-14 20:00+09:00", "pre"),
                        ("2026-12-15 01:00+09:00", "regular"), ("2026-12-15 07:00+09:00", "after"),
                        ("2026-12-14 09:55+09:00", "closed")]:
        assert phase_at(monkeypatch, body, "us", ms(stamp))["phase"] == want, stamp


def test_weekday_holiday_is_its_own_phase_and_toss_down_says_so(monkeypatch):
    assert phase_at(monkeypatch, HOLIDAY, "kr", ms("2026-05-05 11:00+09:00"))["phase"] == "holiday"

    async def down(code, date):
        raise RuntimeError("막힘")
    monkeypatch.setattr(toss, "market_calendar", down)
    monkeypatch.setattr(sessions, "_body", real_body)
    sessions._bodies.clear()
    got = asyncio.run(sessions.phase("kr", ms("2026-12-14 10:00+09:00")))
    assert got["source"] == "weekdays" and got["phase"] in ("regular", "closed"), "토스에 못 닿으면 정규장만 아는 계산이라고 밝힌다"
