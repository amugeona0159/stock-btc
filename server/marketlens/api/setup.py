"""처음 켜는 사람이 자기 토스 키를 넣는 곳(25단계, 사용자 2026-12-15 "여러 사람이 본인 주식 계좌를 등록하면 쓸 수 있게").

토스 Open API 약관은 받은 자료를 **본인 거래에만** 쓰게 한다 — 그래서 이 게임은 **각자 자기 PC 에서 자기 키로** 돈다.
키는 이 PC 의 `.env`(gitignore)에만 적고 밖으로 보내지 않는다. 키를 바꾸는 길은 **이 PC 에서 온 요청만** 받는다
(서버를 LAN·터널로 열어 둬도 남이 키를 바꾸거나 지우지 못하게).

- `GET  /api/setup/status` — 키가 있나 · 토큰이 받아지나(아니면 왜: 키 틀림 / IP 미등록 / 연결 안 됨) · 종합매매 계좌가 몇 개고 무엇을 보나.
- `POST /api/setup/keys`   — 키 저장 → 곧바로 토큰을 받아 본다. 실패하면 저장하지 않는다(틀린 키로 덮어쓰지 않게).
- `POST /api/setup/account` — 종합매매 계좌가 여럿이면 몇 번째를 볼지(`TOSS_ACCOUNT_SEQ`).
- `DELETE /api/setup/keys` — 연결 끊기(키·토큰 지움).
- `GET  /api/setup/ip`     — 이 PC 의 바깥 IP(토스 허용 IP 에 넣을 값). 바깥 서비스(ipify)에 묻는다 — 보내는 것은 없다.

계좌번호는 화면에 안 준다 — 여러 계좌는 "종합매매 1·2" 처럼 순서로만 부른다.
"""
from __future__ import annotations

import os
import re
from pathlib import Path

import httpx
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

router = APIRouter(prefix="/api/setup", tags=["setup"])

ENV = Path(__file__).resolve().parents[3] / ".env"
LOCAL = {"127.0.0.1", "::1", "localhost", "testclient"}
KEY_RE = re.compile(r"^[A-Za-z0-9._\-]{8,200}$")


def _local_only(request: Request) -> None:
    host = request.client.host if request.client else ""
    if host not in LOCAL:
        raise HTTPException(403, "키는 이 PC 에서만 바꿀 수 있어요")


def write_env(path: Path, values: dict[str, str | None]) -> None:
    """`.env` 의 그 줄만 바꾼다(없으면 덧붙인다, None 이면 지운다). 다른 줄·주석은 그대로 둔다."""
    lines = path.read_text(encoding="utf-8").splitlines() if path.exists() else []
    seen: set[str] = set()
    out = []
    for line in lines:
        key = line.split("=", 1)[0].strip() if "=" in line and not line.lstrip().startswith("#") else None
        if key in values:
            seen.add(key)
            if values[key] is not None:
                out.append(f"{key}={values[key]}")
            continue
        out.append(line)
    for k, v in values.items():
        if k not in seen and v is not None:
            out.append(f"{k}={v}")
    path.write_text("\n".join(out) + "\n", encoding="utf-8")


def _apply(values: dict[str, str | None]) -> None:
    for k, v in values.items():
        if v is None:
            os.environ.pop(k, None)
        else:
            os.environ[k] = v


async def _probe() -> dict:
    """지금 키로 토큰을 받아 보고 계좌를 센다 → {ok, problem?, accounts, chosen}. problem: keys·auth·ip·network."""
    from ..factory import account
    from ..factory.floor import _cache
    from ..providers import toss
    from ..providers.base import ProviderUnavailable
    if not toss.client.configured:
        return {"ok": False, "problem": "keys", "accounts": 0, "chosen": None}
    try:
        await toss.client.token()
    except ProviderUnavailable as exc:
        # 토스는 키가 틀리면 401, 허용 IP 밖이면 403 — 둘 다 같은 말로 올라오니 원인을 다시 가른다.
        return {"ok": False, "problem": "ip" if "403" in str(exc.__cause__ or "") else "auth", "accounts": 0, "chosen": None}
    except Exception:  # noqa: BLE001
        return {"ok": False, "problem": "network", "accounts": 0, "chosen": None}
    try:
        _cache.pop(("account", "list"), None)
        accs = await toss.accounts()
    except Exception as exc:  # noqa: BLE001
        text = str(exc)
        return {"ok": False, "problem": "ip" if "403" in text else "network", "accounts": 0, "chosen": None}
    usable = [a for a in accs if str(a.get("accountType") or "BROKERAGE") == "BROKERAGE"]
    picked = account.pick_account(accs, os.environ.get("TOSS_ACCOUNT_SEQ", "").strip() or None)
    chosen = next((k for k, a in enumerate(usable) if picked and a.get("accountSeq") == picked.get("accountSeq")), None)
    return {"ok": picked is not None, "problem": None if picked else "no-account", "accounts": len(usable), "chosen": chosen}


@router.get("/status")
async def status() -> dict:
    from ..providers import toss
    return {**await _probe(), "virtual": bool(toss.virtual())}


def _not_virtual() -> None:
    """가상 토스로 띄운 동안에는 실제 `.env` 의 키를 바꾸지 않는다(29단계) — 가상 화면에서 누른 것이 실제 설정을 덮으면 안 된다."""
    from ..providers import toss
    if toss.virtual():
        raise HTTPException(409, "가상 토스로 띄운 동안에는 토스 API 키를 바꾸지 않아요")


class Keys(BaseModel):
    clientId: str
    clientSecret: str


@router.post("/keys")
async def save_keys(body: Keys, request: Request) -> dict:
    _local_only(request)
    _not_virtual()
    cid, sec = body.clientId.strip(), body.clientSecret.strip()
    if not KEY_RE.match(cid) or not KEY_RE.match(sec):
        return {"ok": False, "problem": "format", "accounts": 0, "chosen": None}
    from ..providers import toss
    before = {k: os.environ.get(k) for k in ("TOSS_CLIENT_ID", "TOSS_CLIENT_SECRET", "TOSS_ACCOUNT_SEQ")}
    _apply({"TOSS_CLIENT_ID": cid, "TOSS_CLIENT_SECRET": sec, "TOSS_ACCOUNT_SEQ": None})
    toss.client.forget()
    got = await _probe()
    if not got["ok"]:
        _apply(before)          # 안 되는 키로 덮어쓰지 않는다 — 원래 키(있었다면)로 되돌린다
        toss.client.forget()
        return got
    write_env(ENV, {"TOSS_CLIENT_ID": cid, "TOSS_CLIENT_SECRET": sec, "TOSS_ACCOUNT_SEQ": None})
    _forget_account()
    return got


class Pick(BaseModel):
    index: int


@router.post("/account")
async def pick(body: Pick, request: Request) -> dict:
    _local_only(request)
    _not_virtual()
    from ..providers import toss
    accs = await toss.accounts()
    usable = [a for a in accs if str(a.get("accountType") or "BROKERAGE") == "BROKERAGE"]
    if not 0 <= body.index < len(usable):
        raise HTTPException(400, "그런 계좌가 없어요")
    seq = str(usable[body.index]["accountSeq"])
    _apply({"TOSS_ACCOUNT_SEQ": seq})
    write_env(ENV, {"TOSS_ACCOUNT_SEQ": seq})
    _forget_account()
    return await _probe()


@router.delete("/keys")
async def forget_keys(request: Request) -> dict:
    _local_only(request)
    _not_virtual()
    from ..providers import toss
    _apply({"TOSS_CLIENT_ID": None, "TOSS_CLIENT_SECRET": None, "TOSS_ACCOUNT_SEQ": None})
    write_env(ENV, {"TOSS_CLIENT_ID": None, "TOSS_CLIENT_SECRET": None, "TOSS_ACCOUNT_SEQ": None})
    toss.client.forget()
    _forget_account()
    return await _probe()


def _forget_account() -> None:
    """계좌가 바뀌었다 — 묵혀 둔 계좌 자료(보유·거래내역·서류)를 다 버린다. 앞 사람 계좌가 남아 보이면 안 된다."""
    from ..factory.floor import _cache
    for key in list(_cache):
        if str(key[0]).startswith(("account", "acct-")):
            _cache.pop(key, None)


@router.get("/ip")
async def my_ip() -> dict:
    try:
        async with httpx.AsyncClient(timeout=5.0) as http:
            res = await http.get("https://api.ipify.org", params={"format": "json"})
            return {"ip": res.json().get("ip")}
    except Exception:  # noqa: BLE001
        return {"ip": None}
