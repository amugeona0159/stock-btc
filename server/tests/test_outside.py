"""창밖 날씨 — 공장 바깥은 시장 전체(상장 시장 지수)다."""
from __future__ import annotations

import asyncio

import pandas as pd

from marketlens.factory import outside


class FakeProvider:
    def __init__(self, market, catalog=None, closes=None):
        self.info = type("Info", (), {"market": market, "lists_symbols": catalog is not None})()
        self._catalog, self._closes = catalog, closes

    async def catalog(self):
        return self._catalog

    async def history(self, symbol, tf, n):
        return pd.DataFrame({"close": self._closes[symbol]})


def run(monkeypatch, providers, pairs, markets=()):
    monkeypatch.setattr(outside, "get_provider", lambda k: providers[k])
    outside._cache.clear()
    return asyncio.run(outside.outside(pairs, list(markets)))


def test_each_stock_gets_its_listing_index(monkeypatch):
    idx = FakeProvider("x", closes={"^KS11": [100, 101], "^KQ11": [100, 97], "^IXIC": [100, 100.2],
                                    "^GSPC": [100, 100], "^N225": [100, 99], "KRW-BTC": [100, 102]})
    providers = {
        "toss_kr": FakeProvider("kr", catalog=[{"symbol": "005930", "market": "KOSPI"},
                                               {"symbol": "247540", "market": "KOSDAQ"}]),
        "toss_us": FakeProvider("us", catalog=[{"symbol": "AAPL", "market": "NASDAQ"},
                                               {"symbol": "JPM", "market": "NYSE"}]),
        "yahoo": idx, "yahoo_jp": idx, "upbit": FakeProvider("crypto", closes=idx._closes),
    }
    r = run(monkeypatch, providers, [("toss_kr", "005930"), ("toss_kr", "247540"), ("toss_us", "AAPL"),
                                     ("toss_us", "JPM"), ("yahoo", "035720.KQ"), ("upbit", "KRW-ETH")])
    got = {k: v["index"] for k, v in r["items"].items()}
    assert got == {"toss_kr:005930": "KOSPI", "toss_kr:247540": "KOSDAQ", "toss_us:AAPL": "NASDAQ",
                   "toss_us:JPM": "SP500", "yahoo:035720.KQ": "KOSDAQ", "upbit:KRW-ETH": "BTC"}
    assert not any(v["guessed"] for v in r["items"].values())
    w = {k: v["weather"] for k, v in r["indexes"].items()}
    assert w["KOSPI"] == "sun" and w["KOSDAQ"] == "rain" and w["NASDAQ"] == "cloud", "문턱 ±0.5%"


def test_unknown_listing_is_a_stated_guess_and_empty_regions_still_have_weather(monkeypatch):
    idx = FakeProvider("x", closes={"^KS11": [100, 99], "^N225": [100, 100]})
    providers = {"toss_kr": FakeProvider("kr", catalog=[]), "yahoo": idx, "yahoo_jp": idx}
    r = run(monkeypatch, providers, [("toss_kr", "999999")], markets=["jp"])
    assert r["items"]["toss_kr:999999"] == {"index": "KOSPI", "guessed": True}, "모르면 지역 기본값 + 짐작이라고 밝힘"
    assert set(r["indexes"]) == {"KOSPI", "NIKKEI"}, "산 게 없는 지역도 날씨를 받는다"


def test_failed_index_is_not_cached(monkeypatch):
    class Broken(FakeProvider):
        async def history(self, *a):
            raise RuntimeError("막힘")
    r = run(monkeypatch, {"yahoo": Broken("x")}, [], markets=["kr"])
    assert r["indexes"]["KOSPI"]["weather"] is None and "error" in r["indexes"]["KOSPI"]
    assert "KOSPI" not in outside._cache, "실패를 1분 동안 묵히지 않는다"
