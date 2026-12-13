"""공장 화면 — 라인마다 필요한 시세와 게임 지갑. 설계는 `docs/FACTORY.md`."""
from __future__ import annotations

import asyncio
import logging
import time

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from ..factory import game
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


def _named(provider: str, symbol: str) -> dict:
    return {"provider": provider, "symbol": symbol, "currency": currency_of(provider),
            "market": _market(provider),
            "name": names.of(symbol), "ticker": names.ticker(symbol)}


@router.get("/quotes")
async def factory_quotes(items: str = Query("", description="provider:symbol,…")) -> dict:
    """종목마다 지금 값·전일 종가·최근 30일. **못 받은 것은 `error` 로 남긴다** —
    빠지면 라인이 조용히 사라져 '그 종목을 판 것'으로 읽힌다."""
    pairs = [tuple(part.split(":", 1)) for part in items.split(",") if ":" in part]
    pairs = list(dict.fromkeys(pairs))[:MAX_ITEMS]
    got = await asyncio.gather(*[_quote(p, s) for p, s in pairs], return_exceptions=True)
    out = []
    for (provider, symbol), value in zip(pairs, got):
        row = _named(provider, symbol)
        if isinstance(value, BaseException):
            log.warning("공장 시세 실패 %s:%s — %s", provider, symbol, str(value)[:60])
            row["error"] = str(value)[:80] or type(value).__name__
        else:
            row.update(value)
        out.append(row)
    return {"quotes": out}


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


def _view(wallet: game.Wallet, standing: dict) -> dict:
    return {
        "standing": standing,
        "shop": [{**item, "owned": item["id"] in wallet.decor} for item in game.SHOP],
        "shopCurrency": game.SHOP_CURRENCY,
        "regions": list(game.REGIONS),
        "decor": wallet.decor,
        "cash": wallet.cash,
        "startCash": game.START_CASH,
        "fee": game.FEE,
        "tradable": list(game.TRADABLE),
        "started": wallet.started,
        "holdings": [{**_named(h.provider, h.symbol), "shares": h.shares, "avg": h.avg}
                     for h in wallet.holdings],
        "log": wallet.log,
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
    wallet = game.Wallet()
    game.save(wallet)
    return _view(wallet, game.standing(wallet, {}))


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
