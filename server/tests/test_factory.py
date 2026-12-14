"""게임 지갑. 실제 장부와 안 섞이는지, 체결가를 서버가 정하는지."""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from marketlens.alerts import store as alerts
from marketlens.api import factory as factory_api
from marketlens.api.app import app
from marketlens.factory import game
from marketlens.positions import store as positions


@pytest.fixture(autouse=True)
def _isolated(tmp_path, monkeypatch):
    monkeypatch.setattr(alerts, "FOLDER", tmp_path)
    factory_api._recent.clear()
    # 벽시계를 장중으로 고정한다(2026-12-14 월 23:40 KST = 뉴욕 09:40) — 안 걸면 돌리는 시각에 따라
    # 미국 종목 체결 테스트가 "장이 닫혀 있다" 로 빨개진다.
    monkeypatch.setattr(factory_api, "_now_ms", lambda: _ms("2026-12-14 23:40+09:00"))


def _ms(text: str) -> int:
    import pandas as pd
    return int(pd.Timestamp(text).timestamp() * 1000)


def test_buy_then_sell_moves_cash_and_average():
    w = game.Wallet()
    game.trade(w, "upbit", "KRW-BTC", "buy", 0.05, 50_000_000)
    game.trade(w, "upbit", "KRW-BTC", "buy", 0.05, 60_000_000)
    held = w.find("upbit", "KRW-BTC")
    assert held.avg == pytest.approx(55_000_000)
    spent = 5_500_000 * (1 + game.FEE)
    assert w.cash["KRW"] == pytest.approx(game.START_CASH["KRW"] - spent)

    entry = game.trade(w, "upbit", "KRW-BTC", "sell", 0.1, 66_000_000)
    assert w.find("upbit", "KRW-BTC") is None
    assert entry["gain"] == pytest.approx(0.1 * 11_000_000 - 6_600_000 * game.FEE)


def test_currencies_are_never_added():
    w = game.Wallet()
    game.trade(w, "yahoo", "AAPL", "buy", 10, 200)
    assert w.cash["USD"] == pytest.approx(game.START_CASH["USD"] - 2000 * (1 + game.FEE))
    assert w.cash["KRW"] == game.START_CASH["KRW"]


@pytest.mark.parametrize("args, words", [
    (("upbit", "KRW-BTC", "buy", 1, 50_000_000), "현금이 모자란다"),
    (("upbit", "KRW-BTC", "sell", 1, 50_000_000), "가진 것보다"),
    (("binance", "BTCUSDT", "buy", 1, 10), "binance"),
    (("upbit", "KRW-BTC", "buy", 1, 0), "시세"),
])
def test_refusals_speak_plainly(args, words):
    w = game.Wallet()
    with pytest.raises(game.TradeError, match=words):
        game.trade(w, *args)
    assert w.cash == game.START_CASH and not w.holdings


def test_api_fills_at_the_server_price_and_leaves_the_real_ledger_alone(monkeypatch):
    async def fake_prices(pairs):
        return {pair: 100.0 for pair in pairs}

    monkeypatch.setattr(factory_api.quotes, "last_prices", fake_prices)
    client = TestClient(app)
    # 화면이 값을 끼워 보내도 무시된다 — 모델에 그런 칸이 없다.
    res = client.post("/api/factory/trade", json={
        "provider": "toss_us", "symbol": "AAPL", "side": "buy", "shares": 3, "price": 1})
    assert res.status_code == 200, res.text
    assert res.json()["trade"]["price"] == 100.0
    assert game.load().find("toss_us", "AAPL").shares == 3
    assert not positions.path().exists()

    res = client.post("/api/factory/trade", json={
        "provider": "toss_us", "symbol": "AAPL", "side": "sell", "shares": 5})
    assert res.status_code == 400 and "가진 것보다" in res.json()["detail"]


def test_reset_starts_over():
    w = game.Wallet()
    game.trade(w, "yahoo", "AAPL", "buy", 1, 100)
    game.save(w)
    TestClient(app).post("/api/factory/reset")
    assert game.load().holdings == []


def test_decor_costs_cash_but_does_not_lower_the_grade():
    w = game.Wallet()
    before = game.standing(w, {})
    game.buy_decor(w, "plants", before["grade"])
    after = game.standing(w, {})
    assert w.cash["KRW"] == game.START_CASH["KRW"] - 300_000
    assert after["growth"] == pytest.approx(before["growth"])
    assert after["byCurrency"]["KRW"]["decor"] == 300_000


@pytest.mark.parametrize("item, grade, words", [
    ("robot", 1, "Lv.5"),
    ("nope", 10, "없는 물건"),
])
def test_decor_refusals(item, grade, words):
    with pytest.raises(game.TradeError, match=words):
        game.buy_decor(game.Wallet(), item, grade)


def test_decor_cannot_be_bought_twice():
    w = game.Wallet()
    game.buy_decor(w, "cat", 1)
    with pytest.raises(game.TradeError, match="이미"):
        game.buy_decor(w, "cat", 1)


def test_grade_follows_growth_and_unpriced_holdings_count_at_cost():
    w = game.Wallet()
    game.trade(w, "yahoo", "AAPL", "buy", 10, 100)
    # 시세를 못 받으면 평단 — 등급이 곤두박질치지 않는다.
    assert game.standing(w, {})["grade"] == 1
    # 달러만 썼다 — 등급은 달러 성장(+11.4%) 그대로. 5% 마다 한 단계라 Lv.3
    rich = game.standing(w, {("yahoo", "AAPL"): 180})
    assert rich["byCurrency"]["USD"]["growth"] == pytest.approx((800 - 1000 * game.FEE) / 7000 * 100)
    assert rich["grade"] == 3
    # 화면의 등급 막대가 멈출 자리 — 등급 식을 화면에 다시 적지 않게 서버가 준다.
    assert rich["max"] == game.GRADE_MAX and rich["step"] == game.GRADE_STEP


def test_untouched_currencies_do_not_dilute_the_grade():
    """통화를 하나 더 연다고(엔화) 원화만 쓰던 사람의 등급이 깎이면 안 된다."""
    w = game.Wallet()
    game.trade(w, "upbit", "KRW-BTC", "buy", 0.1, 50_000_000)
    s = game.standing(w, {("upbit", "KRW-BTC"): 60_000_000})
    assert s["growth"] == pytest.approx(s["byCurrency"]["KRW"]["growth"])
    assert s["byCurrency"]["JPY"]["growth"] == 0


def test_yen_is_its_own_currency():
    w = game.Wallet()
    game.trade(w, "yahoo_jp", "7203.T", "buy", 100, 3000)
    assert w.cash["JPY"] == pytest.approx(game.START_CASH["JPY"] - 300_000 * (1 + game.FEE))
    assert w.cash["USD"] == game.START_CASH["USD"] and w.cash["KRW"] == game.START_CASH["KRW"]


def test_every_region_currency_matches_its_markets():
    """지역 공장의 판·금고는 그 지역 통화로 그린다. 시장의 통화와 어긋나면 엉뚱한 금고가 뜬다."""
    from marketlens.providers import get as get_provider
    for r in game.REGIONS:
        for key in game.TRADABLE:
            if get_provider(key).info.market == r["market"]:
                assert positions.currency_of(key) == r["currency"], (r["id"], key)


def test_the_server_measures_the_grade_itself(monkeypatch):
    async def no_prices(pairs):
        return {}

    monkeypatch.setattr(factory_api.quotes, "last_prices", no_prices)
    res = TestClient(app).post("/api/factory/decor", json={"id": "robot", "grade": 10})
    assert res.status_code == 400 and "Lv.5" in res.json()["detail"]
    res = TestClient(app).post("/api/factory/decor", json={"id": "cat"})
    assert res.status_code == 200
    assert res.json()["wallet"]["decor"] == ["cat"]


def test_every_tradable_market_has_a_region():
    """살 수 있는 시장인데 지도에 자리가 없으면 그 종목은 지도에서 사라진다."""
    from marketlens.providers import get as get_provider
    markets = {r["market"] for r in game.REGIONS if r["market"]}
    for key in game.TRADABLE:
        assert get_provider(key).info.market in markets, key


def test_wallet_view_tells_the_market_of_each_holding():
    w = game.Wallet()
    game.trade(w, "upbit", "KRW-BTC", "buy", 0.01, 50_000_000)
    view = factory_api._view(w, game.standing(w, {}))
    assert view["holdings"][0]["market"] == "crypto"
    assert [r["id"] for r in view["regions"]] == ["seoul", "crypto", "newyork", "tokyo"]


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


def test_buildings_go_in_order_in_the_region_currency_and_keep_the_grade():
    w = game.Wallet()
    with pytest.raises(game.TradeError, match="앞 단계"):
        game.buy_build(w, "newyork-2", 10)
    with pytest.raises(game.TradeError, match="Lv.2"):
        game.buy_build(w, "newyork-1", 1)
    before = game.standing(w, {})["grade"]
    game.buy_build(w, "newyork-1", 2)
    assert w.cash["USD"] == game.START_CASH["USD"] - 700 and w.cash["KRW"] == game.START_CASH["KRW"]
    after = game.standing(w, {})
    assert after["byCurrency"]["USD"]["growth"] == pytest.approx(0) and after["grade"] == before
    assert game.region_level(w, "newyork") == 1
    with pytest.raises(game.TradeError, match="이미"):
        game.buy_build(w, "newyork-1", 2)


def test_every_region_has_three_buildings():
    for r in game.REGIONS:
        levels = sorted(b["level"] for b in game.BUILDS if b["region"] == r["id"])
        assert levels == [1, 2, 3], r["id"]


def test_build_api_checks_the_grade_on_the_server(monkeypatch):
    async def no_prices(pairs):
        return {}

    monkeypatch.setattr(factory_api.quotes, "last_prices", no_prices)
    res = TestClient(app).post("/api/factory/build", json={"id": "seoul-1", "grade": 9})
    assert res.status_code == 400 and "Lv.2" in res.json()["detail"]


def test_stocks_do_not_fill_while_the_market_is_closed(monkeypatch):
    """마감 뒤 소식을 보고 어제 종가에 사는 길을 막는다. 코인은 24시간이라 그대로."""
    async def fake_prices(pairs):
        return {pair: 100.0 for pair in pairs}

    monkeypatch.setattr(factory_api.quotes, "last_prices", fake_prices)
    monkeypatch.setattr(factory_api, "_now_ms", lambda: _ms("2026-12-14 16:00+09:00"))   # 월요일 오후 4시
    client = TestClient(app)
    res = client.post("/api/factory/trade", json={"provider": "toss_kr", "symbol": "005930", "side": "buy", "shares": 1})
    assert res.status_code == 400 and "12/15 (화) 09:00 KST" in res.json()["detail"]
    res = client.post("/api/factory/trade", json={"provider": "toss_us", "symbol": "AAPL", "side": "buy", "shares": 1})
    assert res.status_code == 400 and "12/14 (월) 23:30 KST" in res.json()["detail"]
    # 코인은 24시간이라 장 시간 막기에 안 걸린다(사용자 게임에선 새 매수가 빠졌고, 검사 모드에서만 산다).
    w = game.load(); w.check = True; game.save(w)
    res = client.post("/api/factory/trade", json={"provider": "upbit", "symbol": "KRW-BTC", "side": "buy", "shares": 0.001})
    assert res.status_code == 200


def test_weekends_are_closed_and_skip_to_monday():
    from marketlens.core.timeframe import market_open, next_open_ms
    sat = _ms("2026-12-12 10:00+09:00")
    assert not market_open("kr", sat) and not market_open("jp", sat) and market_open("crypto", sat)
    assert next_open_ms("kr", sat) == _ms("2026-12-14 09:00+09:00")
    # 서머타임은 tz 가 처리한다 — 7월 뉴욕 09:30 은 KST 22:30
    assert next_open_ms("us", _ms("2026-07-14 20:00+09:00")) == _ms("2026-07-14 22:30+09:00")



def test_new_buys_are_toss_only_but_old_holdings_can_be_sold(monkeypatch):
    """토스 기준: 코인·야후·야후 일본으로는 새로 못 산다. 이미 들고 있던 건 팔 수 있다(돈이 묶이지 않게)."""
    async def fake_prices(pairs):
        return {pair: 100.0 for pair in pairs}
    monkeypatch.setattr(factory_api.quotes, "last_prices", fake_prices)
    monkeypatch.setattr(factory_api, "_now_ms", lambda: _ms("2026-12-14 10:00+09:00"))   # 도쿄·서울 장중
    w = game.load()
    game.trade(w, "yahoo_jp", "7203.T", "buy", 10, 3000)       # 예전에 산 것
    game.save(w)
    client = TestClient(app)
    res = client.post("/api/factory/trade", json={"provider": "yahoo_jp", "symbol": "6758.T", "side": "buy", "shares": 1})
    assert res.status_code == 400 and "토스 종목뿐" in res.json()["detail"]
    res = client.post("/api/factory/trade", json={"provider": "upbit", "symbol": "KRW-BTC", "side": "buy", "shares": 0.001})
    assert res.status_code == 400, "코인은 빠졌다"
    res = client.post("/api/factory/trade", json={"provider": "yahoo_jp", "symbol": "7203.T", "side": "sell", "shares": 10})
    assert res.status_code == 200, res.text
    view = client.get("/api/factory/wallet").json()
    assert view["tradable"] == ["toss_kr", "toss_us"]
    assert [r["id"] for r in view["regions"] if r.get("paused")] == ["crypto", "tokyo"], "코인·도쿄는 보류"


def test_check_mode_lets_checks_buy_coins_and_survives_reset(monkeypatch):
    """검사 스크립트만 켜는 검사 모드 — 코인도 사고, 처음부터 해도 유지. 사용자 지갑은 기본이 꺼짐."""
    async def fake_prices(pairs):
        return {pair: 100.0 for pair in pairs}
    monkeypatch.setattr(factory_api.quotes, "last_prices", fake_prices)
    assert game.load().check is False
    w = game.load(); w.check = True; game.save(w)
    client = TestClient(app)
    client.post("/api/factory/reset")
    assert game.load().check is True
    res = client.post("/api/factory/trade", json={"provider": "upbit", "symbol": "KRW-BTC", "side": "buy", "shares": 0.001})
    assert res.status_code == 200, res.text
    assert client.get("/api/factory/wallet").json()["tradable"] == ["toss_kr", "toss_us", "upbit"]
