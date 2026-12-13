"""공장 일지 — 다시 보기 프레임을 모으기만 하고, 끝난 장만 한 번 남긴다."""
from __future__ import annotations

import numpy as np
import pandas as pd
from fastapi.testclient import TestClient

from marketlens.alerts import store as alerts
from marketlens.api import factory as factory_api
from marketlens.api.app import app
from marketlens.factory import journal, pulse
from test_pulse import bars

KST = "Asia/Seoul"


def frame(at, workers=1, flow="even", alarm=False, price=100.0):
    return {"at": at, "price": price, "workers": workers, "flow": flow, "change15": 0.0, "alarm": alarm, "rvol": 1.0}


def test_summary_only_counts_what_replay_saw():
    t0 = int(pd.Timestamp("2026-12-11 09:00", tz=KST).timestamp() * 1000)
    fr = [frame(t0 + k * 60_000, workers=1 + (k == 40) * 4, flow=["in", "out", "even"][k % 3],
                alarm=k in (10, 11, 50), price=100 + k * 0.01) for k in range(90)]
    page = journal.summarize({"frames": fr, "session": "session"}, KST)
    assert page["day"] == "2026-12-11" and page["minutes"] == 90
    assert page["inMinutes"] + page["outMinutes"] + page["evenMinutes"] == 90
    assert page["busiest"] == {"at": t0 + 40 * 60_000, "workers": 5}
    assert page["alarms"] == 2, "켜져 있던 분이 아니라 켜진 횟수"
    assert len(page["buckets"]) == 3 and page["change"] > 0
    assert journal.summarize({"frames": [], "session": "session"}, KST) is None
    assert journal.summarize({"frames": fr, "session": "recent"}, None)["day"] is None, "코인은 날짜로 남기지 않는다"


def test_summary_matches_replay_frames():
    """일지는 다시 보기와 같은 프레임에서 나온다 — 규칙이 한 벌."""
    df = bars(n=600)
    df["ts"] = int(pd.Timestamp("2026-12-11 08:00", tz=KST).timestamp() * 1000) + np.arange(600) * 60_000
    rep = pulse.replay(df, "kr")
    page = journal.summarize(rep, KST)
    assert page["minutes"] == len(rep["frames"]) == 390
    assert page["avgWorkers"] == round(sum(f["workers"] for f in rep["frames"]) / 390, 2)


def _fake(monkeypatch, tmp_path, market, now):
    monkeypatch.setattr(alerts, "FOLDER", tmp_path)
    monkeypatch.setattr(factory_api, "_replay", {})
    monkeypatch.setattr(factory_api, "_now_ms", lambda: now)
    df = bars(n=600)
    df["ts"] = int(pd.Timestamp("2026-12-11 08:00", tz=KST).timestamp() * 1000) + np.arange(600) * 60_000

    class Fake:
        class info:
            pass

        async def history(self, symbol, timeframe, limit):
            return df

    Fake.info.market = market
    monkeypatch.setattr(factory_api, "get_provider", lambda key: Fake())
    return TestClient(app)


def test_finished_session_is_kept_once(monkeypatch, tmp_path):
    after = int(pd.Timestamp("2026-12-11 18:00", tz=KST).timestamp() * 1000)     # 장 끝난 뒤
    client = _fake(monkeypatch, tmp_path, "kr", after)
    body = client.get("/api/factory/journal", params={"provider": "toss_kr", "symbol": "005930"}).json()
    assert body["done"] and body["latest"]["day"] == "2026-12-11" and len(body["past"]) == 1
    factory_api._replay.clear()
    again = client.get("/api/factory/journal", params={"provider": "toss_kr", "symbol": "005930"}).json()
    assert len(again["past"]) == 1, "같은 날은 한 번만"


def test_open_session_is_not_kept(monkeypatch, tmp_path):
    during = int(pd.Timestamp("2026-12-11 14:00", tz=KST).timestamp() * 1000)    # 장 중
    client = _fake(monkeypatch, tmp_path, "kr", during)
    body = client.get("/api/factory/journal", params={"provider": "toss_kr", "symbol": "005930"}).json()
    assert body["latest"] and not body["done"] and body["past"] == []
