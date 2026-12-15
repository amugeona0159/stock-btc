"""사무동 게시판(`factory/board.py`) — 토스가 주는 모양(실제 응답에서 옮김)으로 시험한다."""
import asyncio

from marketlens.factory import board, floor

TODAY = {"date": "2026-12-14", "updatedAt": "2026-12-14T13:01:00.000+09:00", "individual": None,
         "foreigner": {"buyVolume": "711599", "sellVolume": "4707645", "netBuyVolume": "-3996046"},
         "institution": {"buyVolume": "1285000", "sellVolume": "891000", "netBuyVolume": "394000", "breakdown": None}}
DONE = {"date": "2026-12-11", "updatedAt": "2026-12-14T06:50:04.000+09:00",
        "individual": {"netBuyVolume": "6696670"}, "foreigner": {"netBuyVolume": "-5813293"},
        "institution": {"netBuyVolume": "-1188282"}}


def test_last_settled_day_and_todays_interim_are_kept_apart():
    f = board.flows_of([TODAY, DONE])
    assert f["day"] == {"date": "2026-12-11", "foreigner": -5813293, "institution": -1188282, "individual": 6696670}
    assert f["today"]["date"] == "2026-12-14" and f["today"]["foreigner"] == -3996046 and "individual" not in f["today"]


def test_after_settlement_today_is_not_repeated():
    settled = {**TODAY, "individual": {"netBuyVolume": "3602046"}}
    f = board.flows_of([settled, DONE])
    assert f["day"]["date"] == "2026-12-14" and f["today"] is None


def test_nothing_settled_yet_is_none_not_zero():
    assert board.flows_of([]) == {"day": None, "today": None}


def test_fx_reads_toss_shape():
    fx = board.fx_of({"baseCurrency": "USD", "quoteCurrency": "KRW", "rate": "1321", "midRate": "1320.8",
                      "rateChangeType": "DOWN", "validFrom": "2026-12-14T13:00:51.000+09:00"})
    assert fx == {"pair": "USD/KRW", "rate": 1321.0, "change": "down", "at": "2026-12-14T13:00:51.000+09:00", "mid": 1320.8, "bp": None}
    assert board.fx_of({}) is None


def test_flows_are_cached(monkeypatch):
    calls = []

    async def fake(symbol):
        calls.append(symbol)
        return [TODAY, DONE]

    monkeypatch.setattr(board.toss, "investor_trading", fake)
    floor._cache.clear()

    async def run():
        await asyncio.gather(board.flows("005930"), board.flows("005930"))
        await board.flows("005930")

    asyncio.run(run())
    assert calls == ["005930"]
