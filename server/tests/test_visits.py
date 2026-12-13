"""견학 도감 — 본 종목만, 처음/마지막 날짜만, 개수 목표 없음."""
from __future__ import annotations

from datetime import datetime, timezone

from fastapi.testclient import TestClient

from marketlens.alerts import store as alerts
from marketlens.api.app import app
from marketlens.factory import visits


def test_visit_keeps_first_and_moves_last(monkeypatch, tmp_path):
    monkeypatch.setattr(alerts, "FOLDER", tmp_path)
    a = visits.visit("upbit", "KRW-BTC", datetime(2026, 12, 1, tzinfo=timezone.utc))
    b = visits.visit("upbit", "KRW-BTC", datetime(2026, 12, 5, tzinfo=timezone.utc))
    assert a["first"] == b["first"] == "2026-12-01T00:00:00+00:00" and b["last"].startswith("2026-12-05")
    assert len(visits.load()) == 1


def test_visits_endpoint_has_no_goal(monkeypatch, tmp_path):
    monkeypatch.setattr(alerts, "FOLDER", tmp_path)
    client = TestClient(app)
    client.post("/api/factory/visit", json={"provider": "toss_kr", "symbol": "005930"})
    client.post("/api/factory/visit", json={"provider": "upbit", "symbol": "KRW-BTC"})
    body = client.get("/api/factory/visits").json()
    assert [v["symbol"] for v in body["visits"]] == ["005930", "KRW-BTC"]
    assert body["visits"][0]["name"] == "삼성전자" and body["visits"][0]["journalDays"] == 0
    # 채우기 목표를 만들지 않는다 — 전체·남은 칸 같은 키가 없다
    assert set(body) == {"visits"}
    assert client.post("/api/factory/visit", json={"provider": "", "symbol": "x"}).status_code == 422
