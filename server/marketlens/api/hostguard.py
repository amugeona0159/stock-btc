"""이 PC 주소로 온 요청만 받는다 — 다른 사이트가 이 PC 브라우저를 빌려 부르는 길을 막는다.

`_local_only`(접속 IP 검사)만으로는 모자라다. 이 PC 브라우저에서 열린 남의 사이트가
127.0.0.1:8000 을 부르면 IP 는 127.0.0.1 이다.
- **Host** 가 이 PC 주소가 아니면 `/api/*` 를 통째로 거절한다. DNS 리바인딩(남의 도메인을
  127.0.0.1 로 돌려 같은 출처처럼 응답을 읽는 것)은 Host 로만 잡힌다 — 확인표 번호를 읽어
  confirm 까지 부를 수 있으므로 읽기도 막는다.
- **쓰기**(POST·PUT·PATCH·DELETE)는 Origin 도 이 PC 주소여야 한다. `null`(샌드박스·파일)도
  거절한다. Origin 이 없으면(curl·스크립트, 브라우저 밖) 통과 — 그건 이 PC 에서 직접 부른 것이다.
  Content-Type 없는 본문은 브라우저가 사전 확인 없이 보내고 FastAPI 는 그걸 JSON 으로 읽으므로
  CORS 만 믿으면 요청은 실행된다(응답만 못 읽을 뿐).
- 더 받을 주소는 CORS 와 같은 `MARKET_LENS_ORIGINS` 한 곳에서만 — 두 벌이면 어긋난다.
- **웹소켓(/ws)** 도 같은 검사(`socket_refused`) — HTTP 미들웨어는 웹소켓을 거치지 않는다.
시험: `server/tests/test_hostguard.py`.
"""
from __future__ import annotations

import os
from urllib.parse import urlsplit

from fastapi import Request
from fastapi.responses import JSONResponse

LOCAL = frozenset({"127.0.0.1", "localhost", "::1", "testserver"})
WRITES = frozenset({"POST", "PUT", "PATCH", "DELETE"})
GUARDED = ("/api/",)


def _name(hostport: str) -> str:
    """`127.0.0.1:8000`·`[::1]:8000`·`http://localhost:5173` → 호스트 이름만(소문자)."""
    v = hostport.strip()
    if "://" not in v:
        v = "//" + v
    try:
        return (urlsplit(v).hostname or "").lower()
    except ValueError:
        return ""


def allowed_hosts() -> frozenset[str]:
    extra = {_name(o) for o in (os.environ.get("MARKET_LENS_ORIGINS") or "").split(",") if o.strip()}
    return LOCAL | {h for h in extra if h}


def _refuse(why: str) -> JSONResponse:
    return JSONResponse({"detail": f"이 서버는 이 PC 화면에서 온 요청만 받아요({why})"}, status_code=403)


def refusal(headers, *, origin_too: bool) -> str | None:
    """거절할 까닭(「주소」·「출처」) 또는 None. HTTP 쓰기 길과 웹소켓이 이 한 벌을 같이 쓴다."""
    ok = allowed_hosts()
    if _name(headers.get("host") or "") not in ok:
        return "주소"
    if origin_too:
        origin = headers.get("origin")
        if origin is not None and _name(origin) not in ok:
            return "출처"
        if (headers.get("sec-fetch-site") or "").lower() == "cross-site":
            return "출처"
    return None


async def host_guard(request: Request, call_next):
    if request.url.path.startswith(GUARDED):
        why = refusal(request.headers, origin_too=request.method in WRITES)
        if why:
            return _refuse(why)
    return await call_next(request)


async def socket_refused(socket) -> bool:
    """웹소켓은 CORS 가 아예 안 걸려 남의 사이트도 바로 연결된다(브라우저가 막지 않는다) —
    그래서 읽기뿐이어도 쓰기 길처럼 Host·Origin 을 다 본다. 거절이면 받기 전에 닫는다(손잡기 403)."""
    if refusal(socket.headers, origin_too=True):
        await socket.close(code=1008)
        return True
    return False
