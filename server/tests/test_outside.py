"""창밖 날씨 — 공장 바깥은 시장 전체(상장 시장 지수)다. 시세는 토스로만."""
from __future__ import annotations

import asyncio

import pandas as pd

from marketlens.factory import outside, stockinfo
from marketlens.providers import toss


class FakeProvider:
    def __init__(self, market, catalog=None, closes=None):
        self.info = type("Info", (), {"market": market, "lists_symbols": catalog is not None})()
        self._catalog, self._closes = catalog, closes or {}
        self.asked: list[str] = []

    async def catalog(self):
        return self._catalog or []

    async def history(self, symbol, tf, n):
        self.asked.append(symbol)
        closes = self._closes[symbol]
        ts = [int(pd.Timestamp(f"2026-12-{10 + i:02d}", tz="UTC").timestamp() * 1000) for i in range(len(closes))]
        return pd.DataFrame({"ts": ts, "close": closes})


def run(monkeypatch, providers, pairs, markets=(), indicators=None, listings=None, wanted=None):
    monkeypatch.setattr(outside, "get_provider", lambda k: providers[k])
    asked, looked = [], []

    async def fake_indicator(symbol, count=3):
        asked.append(symbol)
        return [(f"2026-12-{10 + i:02d}", c) for i, c in enumerate((indicators or {})[symbol])]

    async def fake_info(symbols):
        looked.append(list(symbols))
        return {s: {"market": m, "name": None} for s, m in (listings or {}).items() if s in symbols}
    monkeypatch.setattr(toss, "indicator_daily", fake_indicator)
    monkeypatch.setattr(toss, "stock_info", fake_info)
    monkeypatch.setattr(type(toss.client), "configured", property(lambda self: True))
    outside._cache.clear()
    stockinfo._info.clear()
    run.looked = looked
    return asyncio.run(outside.outside(pairs, list(markets), wanted)), asked


def test_each_stock_gets_its_listing_index_from_toss(monkeypatch):
    us = FakeProvider("us", closes={"QQQ": [100, 100.2], "SPY": [100, 101]})
    providers = {"toss_kr": FakeProvider("kr"), "toss_us": us, "yahoo": FakeProvider("us")}
    r, asked = run(monkeypatch, providers,
                   [("toss_kr", "005930"), ("toss_kr", "247540"), ("toss_us", "AAPL"), ("toss_us", "JPM")],
                   indicators={"KOSPI": [100, 101], "KOSDAQ": [100, 97]},
                   listings={"005930": "KOSPI", "247540": "KOSDAQ", "AAPL": "NASDAQ", "JPM": "NYSE"})
    assert run.looked == [["005930", "247540", "AAPL", "JPM"]], "상장 시장은 종목 정보 API 한 번에"
    got = {k: v["index"] for k, v in r["items"].items()}
    assert got == {"toss_kr:005930": "KOSPI", "toss_kr:247540": "KOSDAQ",
                   "toss_us:AAPL": "NASDAQ", "toss_us:JPM": "SP500"}
    assert sorted(asked) == ["KOSDAQ", "KOSPI"], "국내 지수는 토스 시장 지표 API 에서"
    assert sorted(us.asked) == ["QQQ", "SPY"], "미국은 토스에서 거래되는 지수 ETF 로"
    w = {k: v["weather"] for k, v in r["indexes"].items()}
    assert w == {"KOSPI": "sun", "KOSDAQ": "rain", "NASDAQ": "cloud", "SP500": "sun"}, "문턱 ±0.5%"
    assert r["indexes"]["NASDAQ"]["proxy"] == "QQQ" and r["indexes"]["KOSPI"]["proxy"] is None, "ETF 라는 걸 밝힌다"
    assert all(v["source"] == "toss" for v in r["indexes"].values())
    assert r["indexes"]["KOSPI"]["day"] == "2026-12-11" and r["indexes"]["SP500"]["day"] == "2026-12-11", "몇 일 장인지 밝힌다"
    assert r["indexes"]["KOSPI"]["isToday"] is False
    # 장 단계도 같이 — 미국 일봉은 프리마켓부터 오늘 봉이 서서, 정규장이 닫혔다는 것만으로는 「오늘 마감」인지 「장 전」인지 못 가른다.
    assert all(isinstance(v.get("phase"), str) for v in r["indexes"].values()), "지수마다 장 단계"


def test_markets_toss_lacks_get_no_weather(monkeypatch):
    """일본·코인은 토스에 없다 — 다른 출처로 메우지 않고 날씨를 안 그린다."""
    providers = {"yahoo_jp": FakeProvider("jp"), "upbit": FakeProvider("crypto")}
    r, asked = run(monkeypatch, providers, [("yahoo_jp", "7203.T"), ("upbit", "KRW-ETH")], markets=["jp", "crypto"])
    assert r["items"] == {"yahoo_jp:7203.T": {"index": None, "guessed": False},
                          "upbit:KRW-ETH": {"index": None, "guessed": False}}
    assert r["indexes"] == {} and asked == []


def test_unknown_listing_is_a_stated_guess_and_empty_regions_still_have_weather(monkeypatch):
    providers = {"toss_kr": FakeProvider("kr"), "toss_us": FakeProvider("us", closes={"QQQ": [100, 99]})}
    r, _ = run(monkeypatch, providers, [("toss_kr", "999999")], markets=["us"], indicators={"KOSPI": [100, 99]})
    assert r["items"]["toss_kr:999999"] == {"index": "KOSPI", "guessed": True}, "모르면 지역 기본값 + 짐작이라고 밝힘"
    assert set(r["indexes"]) == {"KOSPI", "NASDAQ"}, "산 게 없는 지역도 날씨를 받는다"


def test_failed_index_is_not_cached(monkeypatch):
    async def broken(symbol, count=3):
        raise RuntimeError("막힘")
    monkeypatch.setattr(outside, "get_provider", lambda k: FakeProvider("kr"))
    monkeypatch.setattr(toss, "indicator_daily", broken)
    outside._cache.clear()
    r = asyncio.run(outside.outside([], ["kr"]))
    assert r["indexes"]["KOSPI"]["weather"] is None and "error" in r["indexes"]["KOSPI"]
    assert "KOSPI" not in outside._cache, "실패를 1분 동안 묵히지 않는다"


def test_listing_is_asked_once_and_failure_falls_back_to_a_stated_guess(monkeypatch):
    providers = {"toss_kr": FakeProvider("kr")}
    run(monkeypatch, providers, [("toss_kr", "005930")], indicators={"KOSPI": [100, 100]}, listings={"005930": "KOSPI"})
    outside._cache.clear()
    asyncio.run(outside.outside([("toss_kr", "005930")], []))
    assert run.looked == [["005930"]], "한 번 안 상장 시장은 다시 안 묻는다"

    async def down(symbols):
        raise RuntimeError("토스 막힘")
    monkeypatch.setattr(toss, "stock_info", down)
    stockinfo._info.clear()
    r = asyncio.run(outside.outside([("toss_kr", "247540")], []))
    assert r["items"]["toss_kr:247540"] == {"index": "KOSPI", "guessed": True}


def test_factory_names_fall_back_to_toss_name_but_table_wins(monkeypatch):
    """공장 이름표: 표에 있으면 표, 없으면 토스 이름, 그것도 없으면 None(지어내지 않는다)."""
    from marketlens.api import factory as api

    async def fake_info(symbols):
        return {"247540": {"market": "KOSDAQ", "name": "에코프로비엠"}, "005930": {"market": "KOSPI", "name": "토스식 이름"}}
    monkeypatch.setattr(toss, "stock_info", fake_info)
    monkeypatch.setattr(type(toss.client), "configured", property(lambda self: True))
    stockinfo._info.clear()
    asyncio.run(stockinfo.learn([("toss_kr", "247540"), ("toss_kr", "005930"), ("upbit", "KRW-BTC")]))
    assert api._named("toss_kr", "247540")["name"] == "에코프로비엠"
    assert api._named("toss_kr", "005930")["name"] == "삼성전자", "표가 먼저 — 추천·알림과 같은 이름"
    assert api._named("toss_kr", "999999")["name"] is None


def test_app_home_can_ask_for_indexes_by_name_and_unknown_names_are_dropped(monkeypatch):
    """앱 홈의 시장 카드 — 산 종목이 없어도 지수 넷을 이름으로 받는다. 표에 없는 이름(NIKKEI)은 조용히 메우지 않는다."""
    providers = {"toss_us": FakeProvider("us", closes={"QQQ": [100, 101], "SPY": [100, 99]})}
    r, asked = run(monkeypatch, providers, [], indicators={"KOSPI": [100, 102], "KOSDAQ": [100, 100.2]},
                   wanted=["KOSPI", "KOSDAQ", "NASDAQ", "SP500", "NIKKEI"])
    assert set(r["indexes"]) == {"KOSPI", "KOSDAQ", "NASDAQ", "SP500"}
    assert r["indexes"]["KOSPI"]["weather"] == "sun" and r["indexes"]["SP500"]["weather"] == "rain"
    assert r["indexes"]["KOSDAQ"]["weather"] == "cloud"


def test_index_rows_carry_level_and_recent_closes_for_the_board(monkeypatch):
    providers = {"toss_kr": FakeProvider("kr"), "toss_us": FakeProvider("us", closes={"QQQ": [500, 505, 510]})}
    r, _ = run(monkeypatch, providers, [("toss_us", "AAPL")], markets=["kr"],
               indicators={"KOSPI": [2600, 2620, 2650.5]}, listings={"AAPL": "NASDAQ"})
    k, q = r["indexes"]["KOSPI"], r["indexes"]["NASDAQ"]
    assert k["last"] == 2650.5 and k["closes"] == [2600, 2620, 2650.5], "전광판은 지수 수준과 최근 종가를 그린다"
    assert q["last"] == 510 and q["closes"][-1] == 510
