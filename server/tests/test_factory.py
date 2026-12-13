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
        "provider": "yahoo", "symbol": "AAPL", "side": "buy", "shares": 3, "price": 1})
    assert res.status_code == 200, res.text
    assert res.json()["trade"]["price"] == 100.0
    assert game.load().find("yahoo", "AAPL").shares == 3
    assert not positions.path().exists()

    res = client.post("/api/factory/trade", json={
        "provider": "yahoo", "symbol": "AAPL", "side": "sell", "shares": 5})
    assert res.status_code == 400 and "가진 것보다" in res.json()["detail"]


def test_reset_starts_over():
    w = game.Wallet()
    game.trade(w, "yahoo", "AAPL", "buy", 1, 100)
    game.save(w)
    TestClient(app).post("/api/factory/reset")
    assert game.load().holdings == []
