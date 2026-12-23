"""같은 종목·봉의 방에 나중에 붙어도 방금 읽은 봉을 본다 — 지시 19-3 하루 써 보기.

실시간이 없는 동안(가상 토스·끊긴 스트림) 방은 처음 받은 봉에 멈춰 있다. 예전엔 나중에 붙는 화면이
그 옛 봉을 그대로 받아, 자정을 넘긴 뒤에도 어제 봉 두 개를 「실시간」으로 보였다(차트 72,000 · 앱 79,200).
"""
import asyncio

import pandas as pd

from marketlens.api import ws
from marketlens.core.candle import to_frame

DAY = 86_400_000


def _bars(days: list[int], close: float) -> pd.DataFrame:
    return to_frame([{"ts": d * DAY, "open": close, "high": close, "low": close, "close": close, "volume": 0.0,
                      "closed": True} for d in days])


def test_late_joiner_sees_fresh_bars_not_the_rooms_old_ones(monkeypatch):
    hub = ws.StreamHub()

    async def idle(self, room):          # 스트림 없음(가상 토스처럼)
        await asyncio.sleep(3600)
    monkeypatch.setattr(ws.StreamHub, "_pump", idle)

    async def go():
        room, q1 = await hub.join("toss_kr", "005930", "1d", _bars([1, 2], 72000.0))
        again, q2 = await hub.join("toss_kr", "005930", "1d", _bars([2, 3], 79200.0))
        out = again.df[["ts", "close"]].values.tolist()
        await hub.leave(room, q1)
        await hub.leave(again, q2)
        return room is again, out

    same, out = asyncio.run(go())
    assert same
    assert out == [[1 * DAY, 72000.0], [2 * DAY, 79200.0], [3 * DAY, 79200.0]]


def test_merge_keeps_the_forming_bar_newer_than_fresh_history():
    kept = _bars([1, 2, 3], 10.0)
    fresh = _bars([1, 2], 20.0)
    out = ws.merge_fresh(kept, fresh)[["ts", "close"]].values.tolist()
    assert out == [[1 * DAY, 20.0], [2 * DAY, 20.0], [3 * DAY, 10.0]]
