"""화면이 묻는 ping 에 서버가 pong 으로 답한다 — 지시 10-4.

브라우저 웹소켓은 와이파이가 끊겨도 닫히지 않고 반쯤 열린 채 남는다. 그러면 차트가 멈춘 값을
「실시간」 불과 함께 보여 준다(세 시간 켜 두기 시험에서 실제로 2분간 그랬다). 화면은 15초마다
ping 을 보내고 40초 동안 아무것도 못 받으면 다시 붙는다 — 그 짝이 이 pong 이다.
"""
import asyncio

import pandas as pd
from fastapi.testclient import TestClient

from marketlens.api import app as app_module


class _Room:
    def __init__(self, df):
        self.df = df


class _Hub:
    async def join(self, provider, symbol, timeframe, history):
        return _Room(history), asyncio.Queue()

    async def leave(self, room, queue):
        return None


def _candles(n=60):
    ts = pd.date_range("2026-01-01", periods=n, freq="h", tz="UTC")
    close = pd.Series(range(100, 100 + n), dtype=float)
    return pd.DataFrame({"ts": (ts.astype("int64") // 10**6), "open": close, "high": close + 1,
                         "low": close - 1, "close": close, "volume": 1.0, "closed": True})


def test_ping_gets_a_pong_while_subscribed(monkeypatch):
    async def fake_load(provider, symbol, timeframe, limit):
        return _candles()
    monkeypatch.setattr(app_module, "load_candles", fake_load)
    monkeypatch.setattr(app_module, "hub", _Hub())
    client = TestClient(app_module.app, client=("127.0.0.1", 5000))
    with client.websocket_connect("/ws") as ws:
        ws.send_json({"action": "subscribe", "provider": "binance", "symbol": "BTCUSDT", "timeframe": "1h", "indicators": []})
        assert ws.receive_json()["type"] == "snapshot"
        ws.send_json({"action": "ping"})
        assert ws.receive_json() == {"type": "pong"}
