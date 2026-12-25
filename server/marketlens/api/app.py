"""FastAPI 앱.

키가 없는 프로바이더가 있어도 앱은 정상적으로 뜬다 — 그 프로바이더만 '비활성'으로
목록에 남는다. 하나 빠졌다고 전체가 안 뜨면 처음 여는 사람이 아무것도 볼 수 없다.
"""
from __future__ import annotations

import asyncio
import contextlib
import logging
import os
import time
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.gzip import GZipMiddleware

load_dotenv()  # 라우터가 환경변수를 읽기 전에 .env 를 올린다

from ..core.series import IndicatorRequest, candles_payload, compute_requests, tail_patch  # noqa: E402
from ..indicators import catalog  # noqa: E402
from ..signals.engine import evaluate  # noqa: E402
from ..alerts import push as push_layer  # noqa: E402
from ..alerts.watch import Watcher  # noqa: E402
from .alerts import router as alerts_router  # noqa: E402
from .positions import router as positions_router  # noqa: E402
from .factory import router as factory_router  # noqa: E402
from .setup import router as setup_router
from .auth import guard  # noqa: E402
from .hostguard import host_guard, socket_refused  # noqa: E402
from .routes import load_candles, router  # noqa: E402
from .ws import hub  # noqa: E402
from ..providers.base import ProviderError  # noqa: E402

log = logging.getLogger("marketlens")
WEB_DIST = Path(__file__).resolve().parents[3] / "web" / "dist"

# 미확정 봉이 바뀔 때마다 지표를 다시 굴리면 1분봉에서 초당 수십 번이 된다.
# 봉이 닫히는 순간에는 무조건 계산하고, 그 사이에는 이 간격으로만.
LIVE_RECOMPUTE_SECONDS = 1.5

# 다른 주소(LAN·터널)에서 열 일이 생기면 `MARKET_LENS_ORIGINS` 로 더한다
# (쉼표 구분). 없으면 개발용 두 개만 — **`*` 를 기본값으로 두지 않는다.**
ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173"]
ORIGINS += [o.strip() for o in (os.environ.get("MARKET_LENS_ORIGINS") or "").split(",")
            if o.strip()]

watcher = Watcher(push_layer.send)


@contextlib.asynccontextmanager
async def lifespan(_app: FastAPI):
    """알림 감시를 앱과 같이 켜고 끈다.

    **켜는 조건을 둔다.** 알림 규칙이 없으면 시세를 부를 이유가 없고, 개발 중에
    켜 두면 저장소의 알림 파일이 계속 자란다.
    """
    if (os.environ.get("MARKET_LENS_WATCH") or "").strip() == "1":
        watcher.start()
        log.info("알림 감시 시작")
    try:
        yield
    finally:
        await watcher.stop()


app = FastAPI(title="market-lens", version="0.1.0", lifespan=lifespan)
# 화면 묶음(JS·CSS)을 줄여 보낸다(지시 14-1) — 압축 없이 2.1MB 라 폰 4G 에서 첫 화면이 10초 넘게 걸렸다.
# 맨 안쪽(먼저 단 것)이라 웹소켓·토큰 검사와 상관없다.
app.add_middleware(GZipMiddleware, minimum_size=1024)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)
# **토큰 검사는 CORS 뒤에 온다.** 순서가 바뀌면 브라우저가 401 을 CORS 오류로
# 읽어서, 화면에는 "네트워크 오류" 만 뜨고 진짜 이유가 안 보인다.
app.middleware("http")(guard)
# **주소 검사는 맨 바깥**(나중에 단 미들웨어가 먼저 돈다) — 남의 사이트가 이 PC 브라우저로 부르는 길을 막는다(`hostguard.py`).
app.middleware("http")(host_guard)
app.include_router(router)
app.include_router(alerts_router)
app.include_router(positions_router)
app.include_router(factory_router)
app.include_router(setup_router)


@app.get("/api/health")
def health() -> dict:
    return {"ok": True, "indicators": len(catalog.catalog())}


@app.websocket("/ws")
async def live(socket: WebSocket) -> None:
    """구독 하나당 소켓 하나.

    클라이언트가 보내는 것: {action:"subscribe", provider, symbol, timeframe, indicators:[...]}
    서버가 보내는 것: snapshot(전체) → candle(갱신) → analysis(지표·시그널 재계산).
    구독에 `patch: true` 가 있으면 analysis 대신 analysisPatch(바뀐 끝부분만)가 올 수 있다.
    """
    if await socket_refused(socket):      # 이 PC 주소·출처가 아니면 받지 않는다(`hostguard.py`)
        return
    await socket.accept()
    room = queue = None
    reader: asyncio.Task | None = None
    # 보내는 쪽이 둘(실시간 루프 · 클라이언트 요청 응답)이라 잠근다.
    # 두 코루틴이 같은 소켓에 동시에 쓰면 프레임이 섞인다.
    send_lock = asyncio.Lock()

    async def send(payload: dict) -> None:
        async with send_lock:
            await socket.send_json(payload)

    # 이 소켓에 마지막으로 보낸 지표 묶음. 견주기와 보내기를 같은 잠금 안에서 해야
    # 화면이 가진 것과 어긋나지 않는다.
    sent: list[dict] | None = None
    patching = False

    async def send_analysis(result: dict) -> None:
        nonlocal sent
        async with send_lock:
            patch = tail_patch(sent, result["indicators"]) if patching else None
            sent = result["indicators"]
            if patch is None:
                await socket.send_json({"type": "analysis", **result})
            else:
                await socket.send_json({"type": "analysisPatch", "patch": patch, "signal": result["signal"]})

    try:
        request = await socket.receive_json()
        if request.get("action") != "subscribe":
            await send({"type": "error", "reason": "첫 메시지는 subscribe 여야 해요"})
            return

        provider = request["provider"]
        symbol = request["symbol"]
        timeframe = request.get("timeframe", "1h")
        limit = int(request.get("limit", 500))
        patching = request.get("patch") is True      # 옛 화면(폰에 남은 번들)은 통째로 받는다
        # 지표 선택은 도중에 바뀐다. 리스트를 통째로 갈아끼울 수 있게 한 겹 감싼다.
        selection = [_parse_requests(request.get("indicators"))]

        history = await load_candles(provider, symbol, timeframe, limit)
        room, queue = await hub.join(provider, symbol, timeframe, history)
        first = await _analysis(room.df, selection[0], timeframe)
        sent = first["indicators"]
        await send({
            "type": "snapshot",
            "provider": provider, "symbol": symbol, "timeframe": timeframe,
            "candles": candles_payload(room.df),
            **first,
        })

        async def read_client() -> None:
            """구독 중에도 클라이언트가 지표를 껐다 켠다. 그때 소켓을 다시 열지는 않는다."""
            while True:
                message = await socket.receive_json()
                if message.get("action") == "ping":
                    # 화면이 15초마다 묻는다 — 반쯤 열린 채 죽은 연결(와이파이 끊김)에서 낡은 값이
                    # 「실시간」으로 남지 않게, 답이 40초 안 오면 화면이 다시 붙는다(지시 10-4).
                    await send({"type": "pong"})
                    continue
                if message.get("action") != "indicators":
                    continue
                selection[0] = _parse_requests(message.get("indicators"))
                await send_analysis(await _analysis(room.df, selection[0], timeframe))

        reader = asyncio.create_task(read_client())

        last_sent = 0.0
        while True:
            if reader.done():
                await reader          # 읽기 쪽이 죽었으면 그 예외를 그대로 올린다
            message = await queue.get()
            await send(message)
            if message.get("type") != "candle":
                continue
            closed_bar = message["candle"].get("closed")
            now = time.monotonic()
            if closed_bar or now - last_sent >= LIVE_RECOMPUTE_SECONDS:
                last_sent = now
                await send_analysis(await _analysis(room.df, selection[0], timeframe))

    except WebSocketDisconnect:
        pass
    except KeyError as exc:
        await _safe_send(socket, {"type": "error", "reason": f"빠진 항목: {exc}"})
    except Exception as exc:  # noqa: BLE001
        log.exception("웹소켓 처리 실패")
        # 원문 예외(영어·코드 이름)는 로그에만 — 화면에는 할 일(지시 10-3).
        reason = (exc.detail if isinstance(exc, HTTPException) else str(exc) if isinstance(exc, ProviderError)
                  else "실시간 연결을 처리하다 서버에서 막혔어요 — 잠시 뒤 다시 붙어요. 계속되면 서버 창(uvicorn)의 오류를 확인해 주세요")
        await _safe_send(socket, {"type": "error", "reason": reason})
    finally:
        if reader is not None:
            reader.cancel()
        if room is not None and queue is not None:
            await hub.leave(room, queue)


def _parse_requests(raw: list | None) -> list[IndicatorRequest]:
    items = raw if raw else [dict(d) for d in catalog.DEFAULT_SET]
    return [IndicatorRequest.parse(item, i) for i, item in enumerate(items)]


async def _analysis(df, requests, timeframe) -> dict:
    indicators, signal = await asyncio.gather(
        asyncio.to_thread(compute_requests, df, requests, timeframe),
        asyncio.to_thread(evaluate, df),
    )
    return {"indicators": indicators, "signal": signal.to_dict()}


async def _safe_send(socket: WebSocket, payload: dict) -> None:
    try:
        await socket.send_json(payload)
    except Exception:  # noqa: BLE001 - 이미 끊긴 소켓
        pass


# 빌드된 프론트가 있으면 같은 포트에서 서빙한다. 없으면 API 만 뜬다(dev 서버가 따로 돈다).
if WEB_DIST.is_dir():
    app.mount("/assets", StaticFiles(directory=WEB_DIST / "assets"), name="assets")

    @app.get("/{path:path}")
    def spa(path: str) -> FileResponse:
        """실제 파일이 있으면 그걸 주고, 없으면 SPA 로 넘긴다.

        **`/assets` 만 마운트해서는 부족하다.** `manifest.webmanifest`·`sw.js`·
        아이콘은 `dist` **뿌리**에 놓이는데, 그것들까지 `index.html` 로 돌려주면
        서비스 워커가 HTML 을 받아 등록에 실패한다 — 그러면 푸시가 통째로 안 온다.
        실제로 그랬다.
        """
        candidate = (WEB_DIST / path).resolve()
        # `..` 로 dist 밖을 못 나가게 한다.
        inside = candidate.is_relative_to(WEB_DIST.resolve())
        if path and inside and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(WEB_DIST / "index.html")
