"""다른 사이트가 이 PC 브라우저를 빌려 쓰기 길을 부르지 못하게 — 지시함 1-3.

`_local_only` 는 접속한 쪽 IP 만 본다. 그런데 이 PC 브라우저에서 열린 남의 사이트가
127.0.0.1:8000 을 부르면 IP 는 127.0.0.1 이라 그대로 통과한다. 두 길이 있다:
- **CSRF**: `fetch(…, {mode:"no-cors", body: new Blob([json])})` 는 Content-Type 이 없어
  사전 확인(preflight) 없이 나가고, FastAPI 는 Content-Type 이 없으면 본문을 JSON 으로 읽는다.
  응답은 못 읽어도 요청은 실행된다.
- **DNS 리바인딩**: 남의 도메인이 127.0.0.1 을 가리키게 바꾸면 브라우저는 같은 출처로 보고
  응답까지 읽게 해 준다 — 확인표 번호를 읽어 confirm 까지 부를 수 있다. 이건 Host 로만 막힌다.
그래서 `/api/*` 는 Host 가 이 PC 주소일 때만, 쓰기(POST·PUT·PATCH·DELETE)는 Origin 도
이 PC 주소일 때만(없으면 — curl·스크립트 — 통과) 받는다. 실제 토스로는 아무것도 안 나간다.
"""
from fastapi.testclient import TestClient

from marketlens.api import setup as setup_api
from marketlens.api.app import app

EVIL = "http://evil.example"


def _near(**kw) -> TestClient:
    return TestClient(app, client=("127.0.0.1", 5000), **kw)


def _no_write(monkeypatch):
    """막혀야 하는 요청이 처리기까지 오면 바로 터지게 — `.env`·토스를 건드리지 않는다."""
    def boom(*a, **k):
        raise AssertionError("막혀야 하는 요청이 처리기까지 왔다")
    monkeypatch.setattr(setup_api, "write_env", boom)
    from marketlens.factory import order
    monkeypatch.setattr(order, "confirm", boom)
    monkeypatch.setattr(order, "preview", boom)


def test_rebinding_host_is_refused_even_for_reads(monkeypatch):
    _no_write(monkeypatch)
    c = _near(base_url="http://evil.example:8000")
    for path in ("/api/factory/account", "/api/setup/status"):
        r = c.get(path)
        assert r.status_code == 403, (path, r.status_code)
    r = c.post("/api/factory/order/confirm", json={"ticket": "x"})
    assert r.status_code == 403


def test_cross_site_writes_are_refused(monkeypatch):
    _no_write(monkeypatch)
    c = _near()
    bodies = {
        "/api/setup/keys": {"clientId": "a" * 10, "clientSecret": "b" * 10},
        "/api/factory/order/preview": {"symbol": "005930", "side": "buy", "kind": "limit", "quantity": "1", "price": "1"},
        "/api/factory/order/confirm": {"ticket": "x"},
        "/api/train": {},
    }
    for path, body in bodies.items():
        for headers in ({"origin": EVIL}, {"origin": "null"}, {"sec-fetch-site": "cross-site"}):
            r = c.post(path, json=body, headers=headers)
            assert r.status_code == 403, (path, headers, r.status_code)
    # Content-Type 없는 본문(브라우저 no-cors Blob 과 같은 모양)
    import json
    r = c.post("/api/factory/order/confirm", content=json.dumps({"ticket": "x"}), headers={"origin": EVIL})
    assert r.status_code == 403
    r = c.delete("/api/setup/keys", headers={"origin": EVIL})
    assert r.status_code == 403


def test_this_pc_still_works():
    """vite(5173) 프록시·같은 출처·Origin 없는 스크립트는 그대로 통과한다(검사기의 403 이 아님)."""
    c = _near()
    for headers in ({}, {"origin": "http://localhost:5173"}, {"origin": "http://127.0.0.1:5173"},
                    {"origin": "http://127.0.0.1:8000", "sec-fetch-site": "same-origin"}):
        r = c.post("/api/factory/order/confirm", json={}, headers=headers)
        assert r.status_code != 403, (headers, r.status_code, r.text)
    for host in ("http://localhost:5173", "http://127.0.0.1:8000", "http://[::1]:8000"):
        r = TestClient(app, client=("127.0.0.1", 5000), base_url=host).get("/api/health")
        assert r.status_code == 200, host


def test_extra_origin_from_env_is_allowed(monkeypatch):
    """LAN·터널로 열 때는 `MARKET_LENS_ORIGINS` 에 적은 주소만 더 받는다(CORS 와 같은 목록)."""
    monkeypatch.setenv("MARKET_LENS_ORIGINS", "http://192.168.0.7:5173")
    c = TestClient(app, client=("127.0.0.1", 5000), base_url="http://192.168.0.7:8000")
    assert c.get("/api/health").status_code == 200
    r = c.post("/api/factory/order/confirm", json={}, headers={"origin": "http://192.168.0.7:5173"})
    assert r.status_code != 403


def test_websocket_from_other_sites_is_refused():
    """웹소켓은 CORS 가 안 걸려 브라우저가 남의 사이트 연결을 막지 않는다 — 손잡기에서 거절해야 한다."""
    import pytest
    from starlette.websockets import WebSocketDisconnect
    c = _near()
    for headers in ({"origin": EVIL}, {"origin": "null"}):
        with pytest.raises(WebSocketDisconnect) as e:
            with c.websocket_connect("/ws", headers=headers):
                pass
        assert e.value.code == 1008, headers
    # 시험 도구는 웹소켓에 base_url 주소를 안 싣는다(늘 testserver) — Host 를 직접 넣는다.
    with pytest.raises(WebSocketDisconnect) as e:
        with c.websocket_connect("/ws", headers={"host": "evil.example:8000"}):
            pass
    assert e.value.code == 1008


def test_websocket_from_this_pc_is_accepted():
    """이 PC 화면(vite 5173)에서 온 연결은 받는다 — 첫 메시지가 틀리면 오류 한 줄로 답하는 데까지 간다."""
    for headers in ({}, {"origin": "http://localhost:5173"}):
        with _near().websocket_connect("/ws", headers=headers) as ws:
            ws.send_json({"action": "nope"})
            assert ws.receive_json()["type"] == "error"
