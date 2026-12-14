"""지금 장이 열려 있나 — 토스 장 운영 정보 기준(공휴일·조기 마감·미국 새벽)."""
from __future__ import annotations

import asyncio

import pandas as pd

from marketlens.factory import sessions
from marketlens.factory.sessions import _windows as real_windows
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
    sessions._cache.clear()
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
    s = asyncio.run(sessions.state("kr", ms("2026-05-05T10:00:00+09:00")))
    assert s["source"] == "weekdays" and s["marketOpen"] is True, "주말만 아는 계산은 공휴일을 모른다 — 그렇다고 밝힌다"
    assert asyncio.run(sessions.state("crypto", ms("2026-05-05T10:00:00+09:00")))["source"] == "always"
