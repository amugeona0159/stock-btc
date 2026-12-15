"""공장 화면 — 라인마다 필요한 시세와 게임 지갑. 설계는 `docs/FACTORY.md`."""
from __future__ import annotations

import asyncio
import logging
import time

import pandas as pd

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, Field

from ..core.timeframe import market_open
from ..alerts import store as alert_store
from ..events.detectors import detect as detect_daily
from ..factory import game
from ..factory import idle
from ..factory import pulse as pulse_mod
from ..factory import stockinfo
from ..factory import timemachine as tm
from ..positions import quotes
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
        raise ValueError("일봉이 모자란다")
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

    s = await sessions.state(_market(provider), _now_ms())
    return {"marketOpen": s["marketOpen"], "nextOpen": s["nextOpen"], "marketSource": s["source"], "holiday": s["holiday"]}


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


# 등급용 시세는 15초 묵혀 쓴다. 화면이 20초마다 지갑을 다시 받는데, 매번 종목 수만큼
# 분봉을 받으면 지갑 한 번에 3초가 걸려 첫 화면이 비어 있었다. **체결에는 안 쓴다** —
# `trade` 는 늘 그 순간 시세를 새로 받는다.
STANDING_TTL = 15.0
_recent: dict[tuple[str, str], tuple[float, float]] = {}


async def _standing(wallet: game.Wallet) -> dict:
    now = time.monotonic()
    pairs = [(h.provider, h.symbol) for h in wallet.holdings]
    stale = [p for p in pairs if p not in _recent or now - _recent[p][0] > STANDING_TTL]
    if stale:
        for pair, price in (await quotes.last_prices(stale)).items():
            _recent[pair] = (now, price)
    prices = {p: _recent[p][1] for p in pairs if p in _recent}
    return game.standing(wallet, prices)


def _regions(wallet: game.Wallet) -> list[dict]:
    """지역 목록. 새로 살 수 없는 시장(지금은 도쿄 — 토스에 없다)은 **보류**: 문을 닫아 두되,
    그 시장 종목을 이미 들고 있으면 열어 둔다(팔러 들어갈 수 있게)."""
    buyable = {_market(p) for p in game.buyable(wallet)}
    held = {_market(h.provider) for h in wallet.holdings}
    out = []
    for r in game.REGIONS:
        row = {**r, "level": game.region_level(wallet, r["id"])}
        if r["market"] and r["market"] not in buyable and r["market"] not in held:
            row.update(market=None, paused=True)
        out.append(row)
    return out


def _view(wallet: game.Wallet, standing: dict) -> dict:
    return {
        "standing": standing,
        "shop": [{**item, "owned": item["id"] in wallet.decor} for item in game.SHOP],
        "shopCurrency": game.SHOP_CURRENCY,
        "regions": _regions(wallet),
        "builds": [{**item, "currency": game.build_currency(item), "owned": item["id"] in wallet.builds}
                   for item in game.BUILDS],
        "decor": wallet.decor,
        "cash": wallet.cash,
        "startCash": game.START_CASH,
        "fee": game.FEE,
        "tradable": list(game.buyable(wallet)),  # 화면의 '사기' 검색이 보는 시장 — 새로 사는 곳만
        "started": wallet.started,
        "holdings": [{**_named(h.provider, h.symbol), "shares": h.shares, "avg": h.avg}
                     for h in wallet.holdings],
        "log": wallet.log,
        "logLimit": game.LOG_LIMIT,
        "parts": wallet.parts,
        "perks": [{**item, "owned": item["id"] in wallet.perks} for item in game.PERKS],
        "store": {"level": wallet.store, "hours": idle.store_hours(wallet.store), "next": idle.next_store(wallet.store)},
    }


@router.get("/wallet")
async def wallet_view() -> dict:
    wallet = game.load()
    return _view(wallet, await _standing(wallet))


class TradeBody(BaseModel):
    provider: str
    symbol: str
    side: str
    shares: float = Field(gt=0)


@router.post("/trade")
async def trade(body: TradeBody) -> dict:
    """체결가는 **여기서** 받는다. 화면이 보낸 값으로 체결하지 않는다."""
    if body.provider not in game.TRADABLE:
        raise HTTPException(400, f"게임에서는 {body.provider} 시장을 쓰지 않는다")
    if body.side == "buy" and body.provider not in game.buyable(game.load()):
        raise HTTPException(400, "게임에서 새로 사는 건 토스 종목뿐이다 — 들고 있던 것은 팔 수 있다")
    # **장이 닫혀 있으면 체결하지 않는다.** 마감 뒤 나온 소식을 보고 어제 종가에 사서 다음 날 갭으로
    # 이기는 길이 열린다 — 이미 본 값에 사는 것이다(타임머신이 다음 시가에 체결하는 것과 같은 이유).
    state = await _session_state(body.provider)
    if not state["marketOpen"]:
        when = ""
        if state["nextOpen"]:
            local = pd.Timestamp(state["nextOpen"], unit="ms", tz="UTC").tz_convert("Asia/Seoul")
            when = f" — 다음 개장 {local.month}/{local.day} ({'월화수목금토일'[local.weekday()]}) {local:%H:%M} KST"
        raise HTTPException(400, f"{'오늘은 휴장일이라 ' if state.get('holiday') else ''}장이 닫혀 있다{when}")
    prices = await quotes.last_prices([(body.provider, body.symbol)])
    price = prices.get((body.provider, body.symbol))
    wallet = game.load()
    try:
        entry = game.trade(wallet, body.provider, body.symbol, body.side, body.shares,
                           price or 0.0)
    except game.TradeError as exc:
        raise HTTPException(400, str(exc)) from exc
    game.save(wallet)
    return {"trade": entry, "wallet": _view(wallet, await _standing(wallet))}


@router.post("/reset")
async def reset() -> dict:
    wallet = game.Wallet(check=game.load().check)   # 검사 모드는 처음부터 해도 유지(검사가 지갑을 비우고 다시 시작한다)
    game.save(wallet)
    return _view(wallet, game.standing(wallet, {}))


class BuildBody(BaseModel):
    id: str


@router.post("/build")
async def build(body: BuildBody) -> dict:
    """지역 건물. 꾸미기와 같이 등급은 **서버가 지금 시세로 다시 잰다.**"""
    wallet = game.load()
    standing = await _standing(wallet)
    try:
        entry = game.buy_build(wallet, body.id, standing["grade"])
    except game.TradeError as exc:
        raise HTTPException(400, str(exc)) from exc
    game.save(wallet)
    return {"trade": entry, "wallet": _view(wallet, await _standing(wallet))}


class DecorBody(BaseModel):
    id: str


@router.post("/decor")
async def decor(body: DecorBody) -> dict:
    """꾸미기 구입. 등급은 **서버가 지금 시세로 다시 잰다** — 화면이 보낸 등급을 믿지 않는다."""
    wallet = game.load()
    standing = await _standing(wallet)
    try:
        entry = game.buy_decor(wallet, body.id, standing["grade"])
    except game.TradeError as exc:
        raise HTTPException(400, str(exc)) from exc
    game.save(wallet)
    return {"trade": entry, "wallet": _view(wallet, await _standing(wallet))}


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
        raise HTTPException(502, "1분봉을 못 받았다 — 잠시 뒤 다시") from exc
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
    return {"visits": [{**r, "name": names.of(r["symbol"]), "ticker": names.ticker(r["symbol"]),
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


# ── 방치형 정산(`factory/idle.py`) ──────────────────────────────────────────
IDLE_TTL = 60.0               # 같은 종목 5분봉은 1분에 한 번만 받는다
IDLE_MAX_BARS = 700           # 이틀(576봉) + 평소를 잴 앞 구간
_idle_bars: dict[tuple[str, str], tuple[float, object]] = {}
_settle_lock = asyncio.Lock()


async def _bars5(provider: str, symbol: str, need: int):
    hit = _idle_bars.get((provider, symbol))
    if hit and time.monotonic() - hit[0] < IDLE_TTL and len(hit[1]) >= min(need, IDLE_MAX_BARS) * 0.9:
        return hit[1]
    frame = await asyncio.wait_for(get_provider(provider).history(symbol, "5m", min(need, IDLE_MAX_BARS)), TIMEOUT * 2)
    _idle_bars[(provider, symbol)] = (time.monotonic(), frame)
    return frame


@router.post("/settle")
async def settle() -> dict:
    """자리 비운 사이 공장이 만든 것을 센다. 화면이 열릴 때와 1분마다 부른다.

    라인마다 [마지막 정산, 지금) 중 창고 상한까지를 5분봉으로 센다. **두 번 세지 않는다** — 정산한 끝을
    라인에 적고 다음은 거기서 시작한다. 시세를 못 받은 라인은 끝을 안 옮겨 다음에 다시 센다.
    """
    async with _settle_lock:
        wallet = game.load()
        now = _now_ms()
        rows: list[dict] = []

        async def one(h: game.Holding) -> dict | None:
            if h.settled is None:
                h.settled = now
                return None
            start, end, dropped = idle.window(h.settled, now, wallet.store)
            if end <= start:
                return None
            market = _market(h.provider)
            need = (end - start) // (idle.BAR_MIN * 60_000) + 100
            try:
                bars = await _bars5(h.provider, h.symbol, int(need))
            except Exception as exc:                               # noqa: BLE001
                return {**_named(h.provider, h.symbol), "error": str(exc) or type(exc).__name__}
            # 장이 열려 있으면 확정된 마지막 봉 끝까지만 센다 — 진행 중인 봉은 다음 정산에서.
            until = end
            if market_open(market or "", now) and bars is not None and len(bars):
                done = bars[bars["closed"]] if "closed" in bars else bars
                if len(done):
                    until = min(end, int(done["ts"].iloc[-1]) + idle.BAR_MIN * 60_000)
            share = idle.dust(h.avg * h.shares, game.START_CASH.get(currency_of(h.provider), 0.0))
            made = idle.produce(bars, start, until, market, share)
            h.settled = max(h.settled, until)
            return {**_named(h.provider, h.symbol), **made, "share": share, "from": start, "to": until,
                    "dropped": dropped}

        for row in await asyncio.gather(*(one(h) for h in wallet.holdings)):
            if row:
                rows.append(row)
        gained = sum(r.get("parts", 0.0) for r in rows)
        wallet.parts += gained
        game.save(wallet)
        return {"gained": gained, "lines": rows, "capHours": idle.store_hours(wallet.store),
                "wallet": _view(wallet, await _standing(wallet))}


class PerkBody(BaseModel):
    id: str


@router.post("/perk")
async def perk(body: PerkBody) -> dict:
    # 정산과 같은 잠금 — 정산이 지갑을 읽고 쓰는 사이에 끼면 한쪽 저장이 다른 쪽을 덮어 부품이 되살아나거나 사라진다.
    async with _settle_lock:
        wallet = game.load()
        try:
            game.buy_perk(wallet, body.id)
        except game.TradeError as exc:
            raise HTTPException(400, str(exc)) from exc
        game.save(wallet)
    return {"wallet": _view(wallet, await _standing(wallet))}


@router.post("/store")
async def store() -> dict:
    async with _settle_lock:                     # perk 와 같은 이유
        wallet = game.load()
        try:
            game.upgrade_store(wallet)
        except game.TradeError as exc:
            raise HTTPException(400, str(exc)) from exc
        game.save(wallet)
    return {"wallet": _view(wallet, await _standing(wallet))}


# ── 타임머신(`factory/timemachine.py`) ────────────────────────────────────────
# 과거 시세는 안 바뀌므로 길게 묵힌다. 시계를 한 칸씩 넘길 때마다 받으면 토스가 429 를 준다.
HIST_TTL = 1800.0
_hist: dict[tuple[str, str], tuple[float, int, object]] = {}


async def _history(provider: str, symbol: str, origin: str) -> object:
    now = time.monotonic()
    back = (tm.today_kst() - tm.date.fromisoformat(origin)).days
    # 달력 일수만큼 받으면 주식은 넉넉하고(주말이 빠진다) 코인은 딱 맞다. 앞에 스파크 몫을 더한다.
    limit = min(back + SPARK * 2 + 10, 3000)
    hit = _hist.get((provider, symbol))
    # 더 옛날에서 출발한 판이 짧게 받아 둔 것을 쓰면 시작 무렵이 "데이터 없음" 으로 빈다.
    if hit and now - hit[0] < HIST_TTL and hit[1] >= limit:
        return hit[2]
    frame = await asyncio.wait_for(get_provider(provider).history(symbol, "1d", limit), TIMEOUT * 2)
    _hist[(provider, symbol)] = (now, limit, frame)
    return frame


async def _frames(pairs: list[tuple[str, str]], origin: str) -> dict:
    got = await asyncio.gather(*[_history(p, s, origin) for p, s in pairs], return_exceptions=True)
    return {pair: value for pair, value in zip(pairs, got) if not isinstance(value, BaseException)}


async def _tm_prices(session: tm.Session, extra: list[tuple[str, str]] = ()) -> tuple[dict, dict]:
    """보유·대기 주문·`extra` 종목의 시세 표와 **시계 날짜 종가**."""
    pairs = ([(h.provider, h.symbol) for h in session.wallet.holdings]
             + [(o["provider"], o["symbol"]) for o in session.pending] + list(extra))
    frames = await _frames(list(dict.fromkeys(pairs)), session.origin)
    prices = {}
    for pair, frame in frames.items():
        try:
            prices[pair] = tm.quote(frame, session.clock, SPARK)["price"]
        except tm.TimeError:
            pass
    return frames, prices


async def _tm_view(session: tm.Session | None) -> dict:
    lo, hi = tm.bounds()
    if session is None:
        return {"active": False, "minClock": lo, "maxClock": hi, "history": tm.history()}
    marks = [(b["provider"], b["symbol"]) for b in tm.BENCHMARKS.values()]
    frames, prices = await _tm_prices(session, marks)
    view = _view(session.wallet, game.standing(session.wallet, prices))
    view.update({"active": True, "origin": session.origin, "clock": session.clock,
                 "minClock": lo, "maxClock": hi, "shop": [], "builds": [],
                 "pending": [{**o, **_named(o["provider"], o["symbol"])} for o in session.pending],
                 # 기다리는 사기 주문이 묶은 현금 — 화면의 '쓸 수 있는 현금' 에서 뺀다.
                 "reserved": tm.reserved(session, prices),
                 # 성적표: 통화마다 "지수만 들고 있었으면". 못 받으면 growth 가 None — 0 으로 메우지 않는다.
                 "benchmark": {cur: {"name": b["name"], "growth": tm.benchmark_growth(
                     frames.get((b["provider"], b["symbol"])), session.origin, session.clock)}
                     for cur, b in tm.BENCHMARKS.items()}})
    return view


def _session() -> tm.Session:
    session = tm.load()
    if session is None:
        raise HTTPException(400, "타임머신을 먼저 출발시킬 것")
    return session


@router.get("/tm")
async def tm_state() -> dict:
    return await _tm_view(tm.load())


class StartBody(BaseModel):
    date: str


@router.post("/tm/start")
async def tm_start(body: StartBody) -> dict:
    try:
        session = tm.start(body.date)
    except tm.TimeError as exc:
        raise HTTPException(400, str(exc)) from exc
    tm.save(session)
    return await _tm_view(session)


@router.get("/tm/quotes")
async def tm_quotes(items: str = Query("")) -> dict:
    """`/quotes` 와 같은 모양, 단 **시계 날짜까지 자른 값**이다."""
    session = _session()
    pairs = [tuple(part.split(":", 1)) for part in items.split(",") if ":" in part]
    pairs = list(dict.fromkeys(pairs))[:MAX_ITEMS]
    frames = await _frames(pairs, session.origin)
    out = []
    for provider, symbol in pairs:
        row = _named(provider, symbol)
        try:
            frame = frames.get((provider, symbol))
            if frame is None:
                raise tm.TimeError("시세를 못 받았다")
            row.update(tm.quote(frame, session.clock, SPARK))
        except tm.TimeError as exc:
            row["error"] = str(exc)
        out.append(row)
    return {"quotes": out}


@router.post("/tm/order")
async def tm_order(body: TradeBody) -> dict:
    session = _session()
    _, prices = await _tm_prices(session, [(body.provider, body.symbol)])
    try:
        entry = tm.order(session, body.provider, body.symbol, body.side, body.shares, prices)
    except tm.TimeError as exc:
        raise HTTPException(400, str(exc)) from exc
    tm.save(session)
    return {"order": entry, "wallet": await _tm_view(session)}


@router.post("/tm/cancel")
async def tm_cancel() -> dict:
    session = _session()
    session.pending = []
    tm.save(session)
    return await _tm_view(session)


class StepBody(BaseModel):
    days: int = 1


@router.post("/tm/step")
async def tm_step(body: StepBody) -> dict:
    session = _session()
    pairs = list(dict.fromkeys((o["provider"], o["symbol"]) for o in session.pending))
    frames = await _frames(pairs, session.origin)
    try:
        done = tm.step(session, frames, body.days)
    except tm.TimeError as exc:
        raise HTTPException(400, str(exc)) from exc
    tm.save(session)
    return {"done": done, "wallet": await _tm_view(session)}


@router.post("/tm/stop")
async def tm_stop() -> dict:
    """끝내기. 그 판의 성적을 기록에 한 줄 남기고 나서 지운다(기록 자체는 안 지운다)."""
    session = tm.load()
    if session is not None:
        view = await _tm_view(session)
        line = tm.summary(session, view["standing"], view["benchmark"])
        if line:
            tm.record(line)
    tm.stop()
    return await _tm_view(None)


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


@router.get("/floor")
async def factory_floor(items: str = Query("", description="provider:symbol,… (토스 종목만)"),
                        book: bool = Query(True, description="호가 잔량도 받나 — 단면 공장은 안 그려서 끈다(토스 요청 절반)")) -> dict:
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
            return {**row, "error": "토스 종목만 바닥 시세를 받는다"}
        ph = phases[market]["phase"]
        try:
            return {**row, "phase": ph, **await floor.lane(symbol, ph, now_ms, book=book)}
        except Exception as exc:                                       # noqa: BLE001
            return {**row, "phase": ph, "error": str(exc)[:80] or type(exc).__name__}

    lanes = await asyncio.gather(*[one(p, s) for p, s in pairs])
    return {"lanes": lanes, "phases": phases, "now": now_ms}


@router.get("/board")
async def factory_board(items: str = Query("", description="provider:symbol,… (국내 토스 종목만 투자자 줄이 붙는다)"),
                        fx: bool = Query(False, description="달러/원 환율도")) -> dict:
    """사무동 게시판 — 레인마다 외국인·기관·개인 순매수(확정일 + 오늘 잠정) · 달러/원(`factory/board.py`)."""
    from ..factory import board

    pairs = [tuple(part.split(":", 1)) for part in items.split(",") if ":" in part]
    pairs = list(dict.fromkeys(pairs))[:MAX_ITEMS]

    async def one(provider: str, symbol: str) -> dict:
        row = {"provider": provider, "symbol": symbol}
        if provider != "toss_kr":
            return {**row, "error": "투자자별 매매는 국내 종목만 있다"}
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

    return await account.view()


@router.get("/logo/{symbol}")
async def factory_logo(symbol: str):
    """종목 도트 로고(25단계) — 손그림이 없는 종목도 같은 13×13 동그라미로. 토스에 로고가 없으면 404(화면은 글자 배지)."""
    from fastapi import Response
    from ..factory import logos
    got = await logos.logo_entry(symbol)
    if got is None:
        raise HTTPException(404, "로고 없음")
    png, info = got
    # 글자 로고(삼성·카카오…)는 판 색 동그라미만 — 화면이 이름 첫 글자를 `X-Logo-Ink` 색으로 얹는다(26단계 4차)
    return Response(png, media_type="image/png", headers={"Cache-Control": "public, max-age=604800",
                                                          "X-Logo-Kind": info.get("kind", "mark"), "X-Logo-Ink": info.get("ink", "#ffffff")})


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
        raise HTTPException(400, "토스 출입증(키)이 아직 없다")
    try:
        return await fn(order)
    except order.OrderProblem as exc:
        return {"ok": False, "problems": [str(exc)], "notes": [], "message": str(exc)}
    except LookupError:
        return {"ok": False, "problems": ["토스 종합매매 계좌를 찾지 못했다"], "notes": [], "message": "토스 종합매매 계좌를 찾지 못했다"}
    except Exception:  # noqa: BLE001 — 원문(계좌 정보가 섞일 수 있다)은 내보내지 않는다
        log.exception("주문 처리 실패")
        return {"ok": False, "problems": ["토스에 묻다가 막혔다 — 잠시 뒤 다시 된다"], "notes": [], "message": "토스에 묻다가 막혔다 — 잠시 뒤 다시 된다"}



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


@router.post("/order/confirm")
async def order_confirm(body: OrderConfirmBody, request: Request) -> dict:
    """확인표 그대로 토스에 보낸다 — 화면이 주문 내용을 다시 보내는 칸이 없다."""
    return await _order_call(request, lambda o: o.confirm(body.ticket, body.highValue))
