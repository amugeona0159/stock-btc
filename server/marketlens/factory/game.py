"""게임 지갑 — 공장 화면의 가상 매매.

**실제 장부(`positions/`)와 절대 섞지 않는다.** 장부는 실제로 산 것을 적는 곳이라
게임 체결이 들어가면 손익이 아무 뜻도 없는 숫자가 된다. 파일도 따로 쓴다.

- 체결가는 부르는 쪽이 넘긴다(API 가 서버에서 시세를 받아 넘긴다). 화면이 보낸 값을
  쓰지 않는다 — 그러면 화면에서 숫자를 바꿔 이기는 게임이 된다.
- 통화를 더하지 않는다. 원화 현금·달러 현금이 따로다.
"""
from __future__ import annotations

import json
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path

from ..alerts import store as alerts
from ..positions.store import currency_of

START_CASH = {"KRW": 10_000_000.0, "USD": 7_000.0}
FEE = 0.0005
# 게임에서 살 수 있는 시장. 바이낸스는 USDT 라 원화로 사는 사람이 치를 값이 아니다.
TRADABLE = ("upbit", "toss_kr", "yahoo", "toss_us")
LOG_LIMIT = 50


class TradeError(ValueError):
    """사람에게 그대로 보여 줄 문장을 담는다."""


@dataclass
class Holding:
    provider: str
    symbol: str
    shares: float
    avg: float

    @property
    def currency(self) -> str:
        return currency_of(self.provider)


@dataclass
class Wallet:
    cash: dict[str, float] = field(default_factory=lambda: dict(START_CASH))
    holdings: list[Holding] = field(default_factory=list)
    log: list[dict] = field(default_factory=list)
    started: str = field(default_factory=lambda: _now())

    def find(self, provider: str, symbol: str) -> Holding | None:
        return next((h for h in self.holdings
                     if h.provider == provider and h.symbol == symbol), None)


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def path() -> Path:
    """읽을 때마다 계산한다 — 테스트가 폴더를 옮길 수 있게."""
    return alerts.FOLDER / "game.json"


def load() -> Wallet:
    file = path()
    if not file.exists():
        return Wallet()
    raw = json.loads(file.read_text(encoding="utf-8"))
    return Wallet(
        cash={**START_CASH, **raw.get("cash", {})},
        holdings=[Holding(**h) for h in raw.get("holdings", [])],
        log=raw.get("log", []),
        started=raw.get("started") or _now(),
    )


def save(wallet: Wallet) -> None:
    file = path()
    file.parent.mkdir(parents=True, exist_ok=True)
    body = asdict(wallet)
    file.write_text(json.dumps(body, ensure_ascii=False, indent=1), encoding="utf-8")


def trade(wallet: Wallet, provider: str, symbol: str, side: str,
          shares: float, price: float) -> dict:
    """체결 한 번. 지갑을 고치고 기록 한 줄을 돌려준다. 저장은 부르는 쪽이 한다."""
    if provider not in TRADABLE:
        raise TradeError(f"게임에서는 {provider} 시장을 쓰지 않는다")
    if side not in ("buy", "sell"):
        raise TradeError("사기·팔기 중 하나여야 한다")
    if not shares or shares <= 0:
        raise TradeError("수량은 0보다 커야 한다")
    if not price or price <= 0:
        raise TradeError("지금 시세를 못 받았다 — 잠시 뒤 다시")

    currency = currency_of(provider)
    gross = shares * price
    fee = gross * FEE
    held = wallet.find(provider, symbol)

    if side == "buy":
        if gross + fee > wallet.cash[currency] + 1e-9:
            raise TradeError("현금이 모자란다")
        wallet.cash[currency] -= gross + fee
        if held:
            total = held.shares + shares
            held.avg = (held.avg * held.shares + gross) / total
            held.shares = total
        else:
            wallet.holdings.append(Holding(provider, symbol, shares, price))
        gain = None
    else:
        if not held or held.shares + 1e-12 < shares:
            raise TradeError("가진 것보다 많이 팔 수 없다")
        wallet.cash[currency] += gross - fee
        gain = (price - held.avg) * shares - fee
        held.shares -= shares
        if held.shares <= 1e-12:
            wallet.holdings.remove(held)

    entry = {"at": _now(), "side": side, "provider": provider, "symbol": symbol,
             "shares": shares, "price": price, "fee": fee, "currency": currency,
             "gain": gain}
    wallet.log = [entry, *wallet.log][:LOG_LIMIT]
    return entry
