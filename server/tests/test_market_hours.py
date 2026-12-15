"""장 열림 계산과 일본 검색 — 게임 지갑(27단계에 걷어 냄) 테스트 파일에서 옮겨 온, 게임과 무관한 둘."""
from __future__ import annotations


def _ms(text: str) -> int:
    import pandas as pd
    return int(pd.Timestamp(text).timestamp() * 1000)


def test_japan_search_keeps_only_tokyo_listings(monkeypatch):
    """'toyota' 에 뉴욕의 TM 이 섞이면 엔화 판에서 달러 종목을 사게 된다."""
    import asyncio

    from marketlens.providers import base, get as get_provider, yahoo

    async def world(self, query):
        return [base.item("TM", "Toyota ADR", "NYQ", "EQUITY"),
                base.item("7203.T", "TOYOTA MOTOR CORP", "JPX", "EQUITY")]

    monkeypatch.setattr(yahoo.YahooProvider, "search", world)
    found = asyncio.run(get_provider("yahoo_jp").search("toyota"))
    assert [r["symbol"] for r in found] == ["7203.T"]


def test_weekends_are_closed_and_skip_to_monday():
    from marketlens.core.timeframe import market_open, next_open_ms
    sat = _ms("2026-12-12 10:00+09:00")
    assert not market_open("kr", sat) and not market_open("jp", sat) and market_open("crypto", sat)
    assert next_open_ms("kr", sat) == _ms("2026-12-14 09:00+09:00")
    # 서머타임은 tz 가 처리한다 — 7월 뉴욕 09:30 은 KST 22:30
    assert next_open_ms("us", _ms("2026-07-14 20:00+09:00")) == _ms("2026-07-14 22:30+09:00")
