"""처음 켜는 사람의 키 넣기(api/setup.py) — .env 는 그 줄만 바꾸고, 키를 바꾸는 길은 이 PC 에서만."""
from fastapi.testclient import TestClient

from marketlens.api import setup


def test_write_env_changes_only_those_lines(tmp_path):
    env = tmp_path / ".env"
    env.write_text("# 주석\nFINNHUB_API_KEY=abc\nTOSS_CLIENT_ID=old\nTOSS_ACCOUNT_SEQ=3\n", encoding="utf-8")
    setup.write_env(env, {"TOSS_CLIENT_ID": "new", "TOSS_CLIENT_SECRET": "sec", "TOSS_ACCOUNT_SEQ": None})
    text = env.read_text(encoding="utf-8")
    assert "# 주석" in text and "FINNHUB_API_KEY=abc" in text
    assert "TOSS_CLIENT_ID=new" in text and "TOSS_CLIENT_SECRET=sec" in text and "TOSS_ACCOUNT_SEQ" not in text and "old" not in text


def test_keys_only_from_this_pc(monkeypatch):
    from fastapi import FastAPI
    app = FastAPI()
    app.include_router(setup.router)
    far = TestClient(app, client=("203.0.113.9", 5000))
    assert far.post("/api/setup/keys", json={"clientId": "aaaaaaaaaa", "clientSecret": "bbbbbbbbbb"}).status_code == 403
    assert far.delete("/api/setup/keys").status_code == 403


def test_bad_format_is_refused_without_touching_env(monkeypatch, tmp_path):
    from fastapi import FastAPI
    monkeypatch.setattr(setup, "ENV", tmp_path / ".env")
    app = FastAPI()
    app.include_router(setup.router)
    near = TestClient(app, client=("127.0.0.1", 5000))
    got = near.post("/api/setup/keys", json={"clientId": "a b", "clientSecret": "x"}).json()
    assert got["problem"] == "format" and not (tmp_path / ".env").exists()


def test_failed_key_is_not_saved(monkeypatch, tmp_path):
    from fastapi import FastAPI
    monkeypatch.setattr(setup, "ENV", tmp_path / ".env")
    monkeypatch.delenv("TOSS_CLIENT_ID", raising=False)
    monkeypatch.delenv("TOSS_CLIENT_SECRET", raising=False)

    async def probe():
        return {"ok": False, "problem": "auth", "accounts": 0, "chosen": None}
    monkeypatch.setattr(setup, "_probe", probe)
    app = FastAPI()
    app.include_router(setup.router)
    near = TestClient(app, client=("127.0.0.1", 5000))
    got = near.post("/api/setup/keys", json={"clientId": "abcdefghij", "clientSecret": "klmnopqrst"}).json()
    import os
    assert got["problem"] == "auth" and not (tmp_path / ".env").exists() and "TOSS_CLIENT_ID" not in os.environ
