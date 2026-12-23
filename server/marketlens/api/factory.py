"""공장 화면 — 라인마다 필요한 시세, 토스 계좌 읽기와 실제 주문(확인표 두 걸음). 설계는 `docs/FACTORY.md`."""
from __future__ import annotations

import asyncio
import logging
import time

import pandas as pd

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, Field

from ..alerts import store as alert_store
from ..events.detectors import detect as detect_daily
from ..factory import pulse as pulse_mod
from ..factory import stockinfo
from ..positions.store import currency_of
from ..providers import get as get_provider
from ..screen import names

log = logging.getLogger("marketlens.factory")
router = APIRouter(prefix="/api/factory", tags=["factory"])

SPARK = 30
TIMEOUT = 12.0
MAX_ITEMS = 24


async def _quote(provider_key: str, symbol: str) -> dict:
    provider = get_provider(provider_key)
    frame = await asyncio.wait_for(provider.history(symbol, "1d", SPARK + 1), TIMEOUT)
    if frame is None or len(frame) < 2:
        raise ValueError("일봉이 모자라요")
    closes = [float(v) for v in frame["close"].tolist()]
    return {"price": closes[-1], "prevClose": closes[-2], "spark": closes[-SPARK:]}


def _market(provider: str) -> str | None:
    try:
        return get_provider(provider).info.market
    except Exception:                                          # noqa: BLE001
        return None


def _now_ms() -> int:
    """테스트가 바꿔 끼울 수 있게 한 곳에서."""
    return int(time.time() * 1000)


async def _session_state(provider: str) -> dict:
    """그 시장 정규장이 지금 열려 있나 + 닫혔으면 다음 개장(ms). **토스 장 운영 정보 기준**이라 공휴일·조기 마감도 안다
    (`factory/sessions.py`). 토스에 못 닿으면 주말만 아는 계산으로 내려가고 `marketSource` 로 밝힌다. 코인은 늘 열려 있다."""
    from ..factory import sessions

    now = _now_ms()
    s = await sessions.state(_market(provider), now)
    # 장 단계도 — 정규장이 닫혀도 프리마켓·애프터마켓이면 거래가 되므로 「장이 닫혀 있다」로만 적으면 틀린다(앱 종목 화면).
    ph = (await sessions.phase(_market(provider), now))["phase"]
    return {"marketOpen": s["marketOpen"], "nextOpen": s["nextOpen"], "marketSource": s["source"], "holiday": s["holiday"], "phase": ph}


def _named(provider: str, symbol: str) -> dict:
    return {"provider": provider, "symbol": symbol, "currency": currency_of(provider),
            "market": _market(provider),
            # 이름 표가 먼저(추천·알림과 같은 이름), 없으면 토스가 쓰는 이름(`factory/stockinfo.py`), 그것도 없으면 None.
            "name": names.of(symbol) or stockinfo.name(symbol), "ticker": names.ticker(symbol)}


@router.get("/quotes")
async def factory_quotes(items: str = Query("", description="provider:symbol,…")) -> dict:
    """종목마다 지금 값·전일 종가·최근 30일. **못 받은 것은 `error` 로 남긴다** —
    빠지면 라인이 조용히 사라져 '그 종목을 판 것'으로 읽힌다."""
    pairs = [tuple(part.split(":", 1)) for part in items.split(",") if ":" in part]
    pairs = list(dict.fromkeys(pairs))[:MAX_ITEMS]
    got, _ = await asyncio.gather(asyncio.gather(*[_quote(p, s) for p, s in pairs], return_exceptions=True),
                                  stockinfo.learn(pairs))     # 이름표에 없는 종목의 토스 이름 — 시세와 같이 받는다
    states = {p: await _session_state(p) for p in dict.fromkeys(p for p, _ in pairs)}   # 시장마다 한 번
    out = []
    for (provider, symbol), value in zip(pairs, got):
        row = {**_named(provider, symbol), **states[provider]}
        if isinstance(value, BaseException):
            log.warning("공장 시세 실패 %s:%s — %s", provider, symbol, str(value)[:60])
            row["error"] = str(value)[:80] or type(value).__name__
        else:
            row.update(value)
        out.append(row)
    return {"quotes": out}


@router.get("/outside")
async def factory_outside(items: str = Query("", description="provider:symbol,…"),
                          markets: str = Query("", description="kr,us,… — 산 게 없어도 지역 날씨를 그릴 시장"),
                          indexes: str = Query("", description="KOSPI,KOSDAQ,… — 종목과 무관하게 볼 지수(앱 홈)")) -> dict:
    """창밖 날씨 — 종목마다 상장 시장 지수(코스피·코스닥·나스닥·S&P 500·닛케이·비트코인)의 오늘 변동."""
    from ..factory import outside

    pairs = [tuple(part.split(":", 1)) for part in items.split(",") if ":" in part]
    pairs = list(dict.fromkeys(pairs))[:MAX_ITEMS]
    return await outside.outside(pairs, [m for m in markets.split(",") if m], [k for k in indexes.split(",") if k])


# ── 지난 장 다시 보기(`pulse.replay`) ──────────────────────────────────────
REPLAY_TTL = 600.0            # 지난 장은 안 바뀐다. 코인은 10분 묵혀도 "최근 6시간" 이 크게 안 변한다
REPLAY_BARS = 800             # 정규장 390분 + 장외·전날(평소를 잴 앞 구간)
_replay: dict[tuple[str, str], tuple[float, dict]] = {}


@router.get("/replay")
async def factory_replay(provider: str, symbol: str) -> dict:
    """지난 장(코인은 최근 6시간)을 분마다 다시 틀 그림 값. 계산 규칙은 살아있는 공장과 한 벌이다."""
    hit = _replay.get((provider, symbol))
    if hit and time.monotonic() - hit[0] < REPLAY_TTL:
        return hit[1]
    try:
        frame = await asyncio.wait_for(get_provider(provider).history(symbol, "1m", REPLAY_BARS), TIMEOUT * 2)
    except Exception as exc:                                       # noqa: BLE001
        raise HTTPException(502, "1분봉을 못 받았어요 — 잠시 뒤 다시") from exc
    body = {"provider": provider, "symbol": symbol, **pulse_mod.replay(frame, _market(provider))}
    _replay[(provider, symbol)] = (time.monotonic(), body)
    return body


class VisitBody(BaseModel):
    provider: str = Field(min_length=1, max_length=40)
    symbol: str = Field(min_length=1, max_length=40)


@router.post("/visit")
async def factory_visit(body: VisitBody) -> dict:
    """견학 도감에 한 줄 — 차트 옆 큰 공장을 열 때 화면이 부른다(미니는 안 센다)."""
    from ..factory import visits
    return visits.visit(body.provider, body.symbol)


@router.get("/visits")
async def factory_visits() -> dict:
    """견학 도감 — 처음 본 순서. 이름은 표에서, 일지 수는 남겨 둔 일지에서. 개수 목표·보상은 없다."""
    from ..factory import journal, visits
    rows = sorted(visits.load().values(), key=lambda r: r["first"])
    # 이름은 `_named` 과 같은 순서 — 표가 먼저, 없으면 토스가 쓰는 이름. 표만 보면 표에 없는 보유 종목이 번호로 뜬다.
    return {"visits": [{**r, "name": names.of(r["symbol"]) or stockinfo.name(r["symbol"]), "ticker": names.ticker(r["symbol"]),
                        "journalDays": len(journal.past(r["provider"], r["symbol"], limit=10_000))} for r in rows]}


@router.get("/journal")
async def factory_journal(provider: str, symbol: str) -> dict:
    """공장 일지 — 마지막 장(코인은 최근 6시간) 한 장 + 남겨 둔 지난 장들. 다시 보기와 같은 프레임을 모은다."""
    from ..core.timeframe import SESSION_START
    from ..factory import journal

    market = _market(provider)
    zone = SESSION_START[market][0] if market in SESSION_START else None
    rep = await factory_replay(provider, symbol)
    page = journal.summarize(rep, zone)
    done = False
    if page and page["day"]:
        # 끝난 장만 남긴다 — 오늘 장이 아직 열려 있으면 '지금까지' 로만 보여 준다.
        today = pd.Timestamp(_now_ms(), unit="ms", tz="UTC").tz_convert(zone).date().isoformat()
        done = page["day"] != today or not (await _session_state(provider))["marketOpen"]
        if done:
            journal.keep(provider, symbol, page)
    past = journal.past(provider, symbol)
    return {"provider": provider, "symbol": symbol, "latest": page, "done": done,
            "past": past, "weeks": journal.weeks(past)}


# ── 살아있는 공장(목표 4): 최근 1분봉 → 작업자·입고/출고·셔터·사건 ──
PULSE_TTL = 30.0          # 같은 종목은 30초에 한 번만 받는다 — 라인 여덟 개 × 탭 여러 개가 토스 429 를 부른다
DAILY_TTL = 1800.0
EVENT_DAYS = 3            # `!` 에 올리는 사건은 최근 사흘
MINUTE_BARS = 240
_pulse: dict[tuple[str, str], tuple[float, dict]] = {}
_daily: dict[tuple[str, str], tuple[float, object]] = {}


async def _daily_frame(provider: str, symbol: str):
    now = time.monotonic()
    hit = _daily.get((provider, symbol))
    if hit and now - hit[0] < DAILY_TTL:
        return hit[1]
    frame = await asyncio.wait_for(get_provider(provider).history(symbol, "1d", 150), TIMEOUT)
    _daily[(provider, symbol)] = (now, frame)
    return frame


@router.get("/pulse")
async def factory_pulse(items: str = Query("", description="provider:symbol,…")) -> dict:
    """라인마다 '지금' — 계산은 `factory/pulse.py` 한 곳. 장이 닫힌 종목은 1분봉을 받지 않는다(새 봉이 없다).

    못 받은 것은 `error` 로 남기고 보통(작업자 2명)으로 그린다 — 0 으로 그리면 "문 닫았다" 로 읽힌다.
    """
    pairs = [tuple(part.split(":", 1)) for part in items.split(",") if ":" in part][:MAX_ITEMS]
    now_ms = _now_ms()
    since_ms = now_ms - EVENT_DAYS * 86_400_000
    since_iso = pd.Timestamp(since_ms, unit="ms", tz="UTC").isoformat(timespec="seconds")
    fired = alert_store.log(since=since_iso)

    async def one(provider: str, symbol: str) -> dict:
        hit = _pulse.get((provider, symbol))
        if hit and time.monotonic() - hit[0] < PULSE_TTL:
            return hit[1]
        state = await _session_state(provider)
        frame, error = None, None
        if state["marketOpen"]:
            try:
                frame = await asyncio.wait_for(get_provider(provider).history(symbol, "1m", MINUTE_BARS), TIMEOUT)
            except Exception as exc:                                   # noqa: BLE001
                error = str(exc) or type(exc).__name__
        row = pulse_mod.pulse(frame, state["marketOpen"])
        try:
            daily = await _daily_frame(provider, symbol)
            if daily is not None and len(daily):
                row["events"] += pulse_mod.daily_events(detect_daily(daily, symbol), since_ms)
        except Exception as exc:                                       # noqa: BLE001
            log.info("일봉 사건 건너뜀 %s:%s — %s", provider, symbol, exc)
        row["events"] += pulse_mod.alert_events(fired, provider, symbol, since_iso)
        row["events"].sort(key=lambda e: -e["at"])
        row.update(provider=provider, symbol=symbol, nextOpen=state["nextOpen"], holiday=state["holiday"], error=error)
        _pulse[(provider, symbol)] = (time.monotonic(), row)
        return row

    return {"pulse": list(await asyncio.gather(*(one(p, s) for p, s in pairs)))}



@router.get("/phase")
async def factory_phase(markets: str = Query("kr,us", description="kr,us")) -> dict:
    """시장마다 지금 근무 단계(`factory/sessions.phase`) — 프리·시가 단일가·정규·종가 단일가·애프터·데이마켓·마감·휴장."""
    from ..factory import sessions

    now_ms = _now_ms()
    out = {}
    for m in [m for m in markets.split(",") if m in ("kr", "us")]:
        out[m] = await sessions.phase(m, now_ms)
    return {"phases": out, "now": now_ms}


@router.get("/breaker")
async def factory_breaker() -> dict:
    """서킷브레이커 **추정**(31단계, `factory/breaker.py`) — 지수 기준선 + 체결 멈춤. 토스가 직접 알려 주지 않아 늘 추정이다."""
    from ..factory import breaker
    now_ms = _now_ms()
    return {"breaker": await breaker.estimate(now_ms), "now": now_ms}


@router.get("/floor")
async def factory_floor(items: str = Query("", description="provider:symbol,… (토스 종목만)"),
                        book: bool = Query(True, description="호가 잔량도 받나 — 단면 공장은 안 그려서 꺼요(토스 요청 절반)")) -> dict:
    """물류센터 바닥 — 레인마다 체결·호가 줄·상하한가·유의사항·가동(`factory/floor.py`). 토스 종목이 아니면 `error`."""
    from ..factory import floor, sessions

    pairs = [tuple(part.split(":", 1)) for part in items.split(",") if ":" in part]
    pairs = list(dict.fromkeys(pairs))[:MAX_ITEMS]
    now_ms = _now_ms()
    phases = {m: await sessions.phase(m, now_ms) for m in {_market(p) for p, _ in pairs} if m in ("kr", "us")}

    async def one(provider: str, symbol: str) -> dict:
        row = {"provider": provider, "symbol": symbol}
        market = _market(provider)
        if provider not in ("toss_kr", "toss_us"):
            return {**row, "error": "토스 종목만 바닥 시세를 받아요"}
        ph = phases[market]["phase"]
        try:
            return {**row, "phase": ph, **await floor.lane(symbol, ph, now_ms, book=book)}
        except Exception as exc:                                       # noqa: BLE001
            return {**row, "phase": ph, "error": str(exc)[:80] or type(exc).__name__}

    lanes = await asyncio.gather(*[one(p, s) for p, s in pairs])
    return {"lanes": lanes, "phases": phases, "now": now_ms}


@router.get("/board")
async def factory_board(items: str = Query("", description="provider:symbol,… (국내 토스 종목만 투자자 줄이 붙어요)"),
                        fx: bool = Query(False, description="달러/원 환율도")) -> dict:
    """사무동 게시판 — 레인마다 외국인·기관·개인 순매수(확정일 + 오늘 잠정) · 달러/원(`factory/board.py`)."""
    from ..factory import board

    pairs = [tuple(part.split(":", 1)) for part in items.split(",") if ":" in part]
    pairs = list(dict.fromkeys(pairs))[:MAX_ITEMS]

    async def one(provider: str, symbol: str) -> dict:
        row = {"provider": provider, "symbol": symbol}
        if provider != "toss_kr":
            return {**row, "error": "투자자별 매매는 국내 종목만 있어요"}
        try:
            return {**row, **await board.flows(symbol)}
        except Exception as exc:                                       # noqa: BLE001
            return {**row, "error": str(exc)[:80] or type(exc).__name__}

    out: dict = {"flows": list(await asyncio.gather(*[one(p, s) for p, s in pairs])), "fx": None}
    if fx:
        try:
            out["fx"] = await board.fx()
        except Exception as exc:                                       # noqa: BLE001
            out["fxError"] = str(exc)[:80] or type(exc).__name__
    return out


@router.get("/market")
async def factory_market() -> dict:
    """시장 소식(22단계) — 거래대금 순위·업종 등락·코스피·코스닥 투자자별 매매대금·환율(`factory/news.py`). 전광판과 명판 딱지가 쓴다."""
    from ..factory import news
    from ..providers import toss
    if not toss.client.configured:
        return {"ranks": {}, "sectors": {}, "investors": {}, "fx": None}
    return await news.market()


@router.get("/sectors")
async def factory_sectors(items: str = Query("", description="provider:symbol,… (토스 종목만)")) -> dict:
    """내 종목의 업종(23단계) — 토스 섹터 나무를 좁혀 찾고 하루 묵힌다(`factory/sectors.py`). 다 찾기 전엔 있는 만큼."""
    from ..factory import sectors
    from ..providers import toss
    pairs = [tuple(x.split(":", 1)) for x in items.split(",") if ":" in x]
    if not toss.client.configured or not pairs:
        return {"ready": True, "sectors": {}}
    return await sectors.of([(p, s) for p, s in pairs])


@router.get("/corp-events")
async def factory_corp_events(items: str = Query("", description="provider:symbol,… (국내 종목만 봐요)")) -> dict:
    """기업 행사(34단계) — DART 공시에서 증자·감자·액면분할·병합·회사분할·합병만 골라 하루 묵힌다(`factory/corp_events.py`). 키가 없으면 빈 답."""
    from ..factory import corp_events
    return await corp_events.of([x.split(":", 1)[1] for x in items.split(",") if x.startswith("toss_kr:")][:200])


@router.get("/standing")
async def factory_standing(items: str = Query("", description="provider:symbol,… (토스 종목만)"), raw: bool = False) -> dict:
    """상장 상태(24단계) — 거래정지·정리매매·상장폐지 라인에 자물쇠·꼬리표. 10분 묵힘."""
    from ..factory import stockinfo
    syms = [x.split(":", 1)[1] for x in items.split(",") if x.startswith(("toss_kr:", "toss_us:"))][:400]   # 토스 종목 정보는 200개씩 — 보유가 많아도 다 묻는다
    if raw:   # 확인용 — 토스 상장 칸 원문(시장·상태·상장폐지일·거래정지)
        return {"raw": await stockinfo.raw_standing(syms)}
    return {"standing": await stockinfo.standing(syms)}


@router.get("/flows")
async def factory_flows() -> dict:
    """돈·주식이 계좌를 드나든 길(24단계) — 결제 대기·최근 30일 입출금·환전·이자·수수료·입출고. 1분 묵힘."""
    from ..factory import account
    return {"flows": await account.flows()}


@router.get("/book")
async def factory_book(items: str = Query("", description="provider:symbol,… (토스 종목만)")) -> dict:
    """호가 잔량(24단계) — 라인 명판 아래 매수·매도 잔량 막대와 반장 말. 5초 묵힘, 게임 켜기와 따로 읽는다."""
    from ..factory import floor
    from ..providers import toss
    syms = [x.split(":", 1)[1] for x in items.split(",") if x.startswith(("toss_kr:", "toss_us:"))][:60]   # 공장에 선 라인 수만큼(넓은 공장도 60이면 넉넉하다)
    if not toss.client.configured or not syms:
        return {"books": {}}
    return {"books": await floor.books(syms)}


@router.get("/stock")
async def factory_stock(provider: str, symbol: str) -> dict:
    """라인 하나를 눌렀을 때(22단계) — 팔 수 있는 수량(내 계좌) + 국내 종목이면 하루 단위 동향(`factory/news.py`)."""
    from ..factory import account, desk, news
    from ..providers import toss
    if provider not in ("toss_kr", "toss_us") or not toss.client.configured:
        return {"sellable": None, "trends": None, "card": None}
    try:
        seq = await account._seq()
        sell = await desk.sellable(seq, symbol)
    except Exception:  # noqa: BLE001 — 원문은 내보내지 않는다
        sell = None
    from ..factory import stockcard
    trends, card = await asyncio.gather(news.trends(symbol) if provider == "toss_kr" else asyncio.sleep(0), stockcard.card(provider, symbol))
    return {"sellable": sell, "trends": trends, "card": card}


@router.get("/account")
async def factory_account() -> dict:
    """내 실제 토스 계좌(읽기만) — 공장의 라인·명판·수익판·배당·금고(`factory/account.py`, 21단계). 계좌번호는 안 준다."""
    from ..factory import account
    from ..providers import toss

    view = await account.view()
    # 가상 토스(29단계)면 화면이 「가상」 띠를 단다 — 실제 계좌와 헷갈리면 안 된다.
    return {**view, "virtual": True} if toss.virtual() else view


@router.get("/logo/{symbol}")
async def factory_logo(symbol: str, request: Request, name: str | None = None):
    """종목 도트 로고 — 손그림이 없는 종목은 코드로 찍은 모노그램(13×13, `factory/logos.py`). 네트워크를 쓰지 않는다.
    캐시는 그림 내용 꼬리표(ETag) + 매번 확인 — 예전엔 7일 묵혀서 로고를 새로 찍어도(35단계) 브라우저가 옛 글자 로고를 계속 보였다."""
    import hashlib
    from fastapi import Response
    from ..factory import logos
    png = logos.logo_png(symbol, (name or "")[:40] or None)
    if png is None:
        raise HTTPException(404, "로고 없음")
    tag = '"' + hashlib.sha1(png).hexdigest()[:16] + '"'
    head = {"Cache-Control": "no-cache", "ETag": tag}
    if request.headers.get("if-none-match") == tag:
        return Response(status_code=304, headers=head)
    return Response(png, media_type="image/png", headers=head)


# ── 실제 주문(27단계, `factory/order.py`) — 확인표 → 확인 두 걸음. 이 PC 에서 온 요청만 받는다(출입증 설정과 같은 문). ──
class OrderPreviewBody(BaseModel):
    provider: str
    symbol: str
    side: str
    kind: str = "limit"
    quantity: str | None = None
    price: str | None = None
    amount: str | None = None


class OrderChangeBody(BaseModel):
    ref: str
    kind: str = "limit"
    price: str | None = None
    quantity: str | None = None


class OrderConfirmBody(BaseModel):
    ticket: str
    highValue: bool = False


async def _order_call(request, fn):
    from ..api.setup import _local_only
    from ..factory import order
    from ..providers import toss
    _local_only(request)
    if not toss.client.configured:
        raise HTTPException(400, "토스 API 키가 아직 없어요 — 공장 화면의 「토스 연결」에서 키를 넣어 주세요")
    try:
        out = await fn(order)
        return _virtual_words(out) if toss.virtual() else out
    except order.OrderProblem as exc:
        return {"ok": False, "problems": [str(exc)], "notes": [], "message": str(exc)}
    except LookupError:
        return {"ok": False, "problems": ["토스 종합매매 계좌를 찾지 못했어요 — 토스증권 앱에서 종합매매 계좌가 열려 있는지 확인해 주세요"], "notes": [], "message": "토스 종합매매 계좌를 찾지 못했어요 — 토스증권 앱에서 종합매매 계좌가 열려 있는지 확인해 주세요"}
    except Exception:  # noqa: BLE001 — 원문(계좌 정보가 섞일 수 있다)은 내보내지 않는다
        log.exception("주문 처리 실패")
        return {"ok": False, "problems": ["토스의 답을 받지 못했어요 — 잠시 뒤 다시 시도해 주세요"], "notes": [], "message": "토스의 답을 받지 못했어요 — 잠시 뒤 다시 시도해 주세요"}



def _virtual_words(out: dict) -> dict:
    """가상 토스(29단계)로 띄웠으면 확인표·결과 말에 그 사실을 적는다 — 「토스에 주문을 넣었다」 만 보면 실제로 들어간 줄 안다."""
    out = {**out, "virtual": True}
    if out.get("ticket"):
        out["notes"] = ["가상 토스 — 실제 계좌로는 아무것도 안 나가요", *(out.get("notes") or [])]
    if isinstance(out.get("message"), str) and out["message"].startswith("토스"):
        out["message"] = "가상 " + out["message"]
    return out


@router.post("/order/preview")
async def order_preview(body: OrderPreviewBody, request: Request) -> dict:
    """새 주문 확인표 — 아무것도 보내지 않는다."""
    return await _order_call(request, lambda o: o.preview(body.provider, body.symbol, body.side, body.kind, body.quantity, body.price, body.amount))


@router.post("/order/modify")
async def order_modify(body: OrderChangeBody, request: Request) -> dict:
    """대기 주문 정정 확인표."""
    return await _order_call(request, lambda o: o.preview_modify(body.ref, body.kind, body.price, body.quantity))


@router.post("/order/cancel")
async def order_cancel(body: OrderChangeBody, request: Request) -> dict:
    """대기 주문 취소 확인표."""
    return await _order_call(request, lambda o: o.preview_cancel(body.ref))


class CondLeg(BaseModel):
    side: str
    trigger: str
    price: str | None = None


class CondBody(BaseModel):
    provider: str | None = None     # 새로 걸 때
    symbol: str | None = None
    ref: str | None = None          # 고칠 때
    type: str = "SINGLE"
    kind: str = "limit"
    quantity: str
    expire: str
    first: CondLeg
    second: CondLeg | None = None


class CondRefBody(BaseModel):
    ref: str


def _legs(body: CondBody) -> tuple[dict, dict | None]:
    return body.first.model_dump(), (body.second.model_dump() if body.second else None)


@router.post("/order/conditional/preview")
async def cond_preview(body: CondBody, request: Request) -> dict:
    """새 조건주문 확인표(28단계) — 아무것도 보내지 않는다. 보내는 것은 `/order/confirm` 하나."""
    from ..factory import conditional as cond
    a, b = _legs(body)
    return await _order_call(request, lambda o: cond.preview(body.provider or "", body.symbol or "", body.type, body.kind,
                                                               body.quantity, body.expire, a, b))


@router.post("/order/conditional/modify")
async def cond_modify(body: CondBody, request: Request) -> dict:
    from ..factory import conditional as cond
    a, b = _legs(body)
    return await _order_call(request, lambda o: cond.preview_modify(body.ref or "", body.type, body.kind, body.quantity, body.expire, a, b))


@router.post("/order/conditional/cancel")
async def cond_cancel(body: CondRefBody, request: Request) -> dict:
    from ..factory import conditional as cond
    return await _order_call(request, lambda o: cond.preview_cancel(body.ref))


@router.post("/order/confirm")
async def order_confirm(body: OrderConfirmBody, request: Request) -> dict:
    """확인표 그대로 토스에 보낸다 — 화면이 주문 내용을 다시 보내는 칸이 없다."""
    return await _order_call(request, lambda o: o.confirm(body.ticket, body.highValue))
