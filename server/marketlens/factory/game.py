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

# 엔화는 원화 천만 원과 비슷한 무게로 둔다. 환율로 맞춘 값이 아니다 — 통화끼리 바꾸지 못한다.
START_CASH = {"KRW": 10_000_000.0, "USD": 7_000.0, "JPY": 1_000_000.0}
FEE = 0.0005
# 게임에서 살 수 있는 시장. 바이낸스는 USDT 라 원화로 사는 사람이 치를 값이 아니다.
TRADABLE = ("upbit", "toss_kr", "yahoo", "toss_us", "yahoo_jp")
# **새로 사는 건 토스 종목만**(2026-12-14, 사용자: "코인은 일단 빼" — 토스 기준을 먼저 완성, 일본 등은 보류).
# 미국 주식도 야후가 아니라 토스로 산다(창밖 날씨·장 운영·이름이 다 토스라 같은 숫자).
# 이미 들고 있는 코인·야후·야후 일본 종목은 `TRADABLE` 이라 **팔 수는 있다**(게임 돈이 묶이지 않게).
BUYABLE = ("toss_kr", "toss_us")
# 검사 모드(`Wallet.check`)에서만 코인도 산다. 화면 검사들은 24시간 열린 시장으로 사기→라인→팔기 흐름을
# 밤에도 재야 해서다. 검사 스크립트가 지갑을 백업한 뒤 켜고, 끝나면 백업으로 되돌린다 — 사용자 지갑엔 안 남는다.
CHECK_BUYABLE = BUYABLE + ("upbit",)


def buyable(wallet: "Wallet") -> tuple[str, ...]:
    return CHECK_BUYABLE if wallet.check else BUYABLE
LOG_LIMIT = 50

# 꾸미기 상점. **목록은 여기 한 벌** — 화면은 `/api/factory/wallet` 이 준 것을 그린다.
# 값은 원화 현금에서 나간다. `grade` 는 그 공장 등급부터 살 수 있다는 뜻이다.
# 장식은 돈을 벌어 주지 않는다 — 매매 성적에 영향을 주면 게임이 주식 연습이 아니게 된다.
SHOP: tuple[dict, ...] = (
    {"id": "plants", "name": "화분 세트", "price": 300_000, "grade": 1, "where": "공장 바닥 양쪽"},
    {"id": "poster", "name": "차트 포스터", "price": 500_000, "grade": 1, "where": "공장 벽"},
    {"id": "cat", "name": "공장 고양이", "price": 700_000, "grade": 1, "where": "바닥을 돌아다닌다"},
    {"id": "vending", "name": "자판기", "price": 800_000, "grade": 2, "where": "사무실"},
    {"id": "trophy", "name": "트로피", "price": 1_000_000, "grade": 2, "where": "사장 책상"},
    {"id": "sofa", "name": "소파", "price": 1_200_000, "grade": 3, "where": "사무실"},
    {"id": "neon", "name": "네온 간판", "price": 1_500_000, "grade": 3, "where": "사무실 벽"},
    {"id": "aquarium", "name": "수족관", "price": 2_000_000, "grade": 4, "where": "사무실"},
    {"id": "robot", "name": "로봇 팔", "price": 3_000_000, "grade": 5, "where": "모든 라인"},
    {"id": "goldbelt", "name": "황금 컨베이어", "price": 5_000_000, "grade": 6, "where": "모든 라인"},
)
SHOP_CURRENCY = "KRW"

# 부품 상점 — **보이는 것만 바뀐다.** 등급·현금·체결·부품 생산 어느 것에도 안 닿는다(설계 docs/PLAN-IDLE.md).
# 부품으로 돈을 벌게 만드는 순간 "더 크게 걸어라" 가 된다.
PERKS: tuple[dict, ...] = (
    {"id": "helmets", "name": "금빛 안전모", "cost": 60, "where": "작업자 모자"},
    {"id": "lamps", "name": "라인 등불", "cost": 200, "where": "벨트 위 갓등"},
    {"id": "paint", "name": "트럭 도색", "cost": 500, "where": "입고 트럭·출고 택배차"},
)


class TradeError(ValueError):
    """사람에게 그대로 보여 줄 문장을 담는다."""


@dataclass
class Holding:
    provider: str
    symbol: str
    shares: float
    avg: float
    # 방치형 정산(`idle.py`)이 어디까지 셌나(UTC ms). 없으면 다음 정산이 지금부터 센다.
    settled: int | None = None

    @property
    def currency(self) -> str:
        return currency_of(self.provider)


@dataclass
class Wallet:
    cash: dict[str, float] = field(default_factory=lambda: dict(START_CASH))
    holdings: list[Holding] = field(default_factory=list)
    log: list[dict] = field(default_factory=list)
    started: str = field(default_factory=lambda: _now())
    decor: list[str] = field(default_factory=list)
    builds: list[str] = field(default_factory=list)
    # 방치형: 라인이 들고 있는 동안 만든 부품과 창고 단계. **돈이 아니다** — 현금·등급과 안 섞인다.
    parts: float = 0.0
    store: int = 0
    perks: list[str] = field(default_factory=list)
    # 검사 모드 — 검사 스크립트만 켠다(`buyable`). 사용자 지갑에는 늘 False.
    check: bool = False

    def find(self, provider: str, symbol: str) -> Holding | None:
        return next((h for h in self.holdings
                     if h.provider == provider and h.symbol == symbol), None)


def _now_ms() -> int:
    return int(datetime.now(timezone.utc).timestamp() * 1000)


def upgrade_store(wallet: Wallet) -> dict:
    """창고 넓히기 — 부품으로. 넓히면 자리를 더 오래 비워도 그만큼 쌓인다."""
    from . import idle
    nxt = idle.next_store(wallet.store)
    if nxt is None:
        raise TradeError("창고가 이미 제일 넓다")
    if wallet.parts + 1e-9 < nxt["cost"]:
        raise TradeError(f"부품이 모자란다 — {nxt['cost']}개 필요")
    wallet.parts -= nxt["cost"]
    wallet.store += 1
    return {"level": wallet.store, "hours": idle.store_hours(wallet.store)}


def buy_perk(wallet: Wallet, perk_id: str) -> dict:
    """부품 상점 — 부품으로만 산다. 장부(log)에 안 적는다: 돈이 오간 게 아니다."""
    item = next((i for i in PERKS if i["id"] == perk_id), None)
    if item is None:
        raise TradeError("없는 물건이다")
    if perk_id in wallet.perks:
        raise TradeError("이미 있다")
    if wallet.parts + 1e-9 < item["cost"]:
        raise TradeError(f"부품이 모자란다 — {item['cost']}개 필요")
    wallet.parts -= item["cost"]
    wallet.perks.append(perk_id)
    return item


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
        decor=[d for d in raw.get("decor", []) if any(i["id"] == d for i in SHOP)],
        builds=[b for b in raw.get("builds", []) if any(i["id"] == b for i in BUILDS)],
        parts=float(raw.get("parts", 0.0)),
        store=int(raw.get("store", 0)),
        perks=[p for p in raw.get("perks", []) if any(i["id"] == p for i in PERKS)],
        check=bool(raw.get("check", False)),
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
            wallet.holdings.append(Holding(provider, symbol, shares, price, settled=_now_ms()))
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


def decor_value(wallet: Wallet) -> float:
    """꾸미기에 쓴 돈. 공장 등급은 이걸 자산에 **다시 더해** 잰다 — 안 그러면 꾸밀수록
    등급이 떨어져 아무도 안 꾸민다. 대신 판의 '총자산' 에는 안 넣는다(팔 수 없는 돈이다)."""
    return sum(i["price"] for i in SHOP if i["id"] in wallet.decor)


def buy_decor(wallet: Wallet, item_id: str, grade: int) -> dict:
    item = next((i for i in SHOP if i["id"] == item_id), None)
    if item is None:
        raise TradeError("없는 물건이다")
    if item_id in wallet.decor:
        raise TradeError("이미 있다")
    if grade < item["grade"]:
        raise TradeError(f"공장 Lv.{item['grade']} 부터 살 수 있다")
    if item["price"] > wallet.cash[SHOP_CURRENCY] + 1e-9:
        raise TradeError("현금이 모자란다")
    wallet.cash[SHOP_CURRENCY] -= item["price"]
    wallet.decor.append(item_id)
    entry = {"at": _now(), "side": "decor", "provider": "", "symbol": item["name"],
             "shares": 1, "price": item["price"], "fee": 0.0,
             "currency": SHOP_CURRENCY, "gain": None}
    wallet.log = [entry, *wallet.log][:LOG_LIMIT]
    return entry


GRADE_STEP = 5.0
GRADE_MAX = 10


def standing(wallet: Wallet, prices: dict[tuple[str, str], float]) -> dict:
    """통화별 성장률과 공장 등급. **등급 공식은 여기 한 곳** — 화면이 다시 계산하지 않는다.

    통화를 더하지 않는다. 원화·달러 각각 (현금 + 보유 평가 + 꾸미기) / 시작 − 1 을 재고,
    등급은 그 **비율**의 평균으로 낸다. 시세를 못 받은 종목은 평단으로 친다 — 0 으로 치면
    시세 하나 끊긴 순간 등급이 곤두박질친다.
    """
    by: dict[str, dict] = {}
    for cur, start in START_CASH.items():
        held = sum(h.shares * prices.get((h.provider, h.symbol), h.avg)
                   for h in wallet.holdings if h.currency == cur)
        decor = (decor_value(wallet) if cur == SHOP_CURRENCY else 0.0) + build_value(wallet, cur)
        total = wallet.cash[cur] + held + decor
        by[cur] = {"held": held, "decor": decor, "growth": (total / start - 1) * 100}
    # 등급은 **쓰고 있는 통화**의 평균이다. 손도 안 댄 통화(0%)까지 넣으면 통화를 하나 더
    # 열 때마다 모든 사람의 등급이 깎인다 — 엔화를 열었을 때 실제로 그렇게 될 뻔했다.
    used = [cur for cur in by if _in_use(wallet, cur)] or list(by)
    growth = sum(by[cur]["growth"] for cur in used) / len(used)
    grade = max(1, min(GRADE_MAX, 1 + int(growth // GRADE_STEP)))
    return {"byCurrency": by, "growth": growth, "grade": grade, "step": GRADE_STEP, "max": GRADE_MAX}


def _in_use(wallet: Wallet, cur: str) -> bool:
    return (abs(wallet.cash[cur] - START_CASH[cur]) > 1e-9
            or any(h.currency == cur for h in wallet.holdings))


# 세계 지도의 지역. **시장이 곧 지역이다** — `info.market` 으로 잇는다(프로바이더 이름으로
# 잇지 않는다. 새 증권사가 붙어도 이 표는 안 바뀌어야 한다). 표는 여기 한 벌.
# 모두 처음부터 열린다: 잠그면 시작 달러·엔을 못 쓰게 된다. 잠금은 데이터가 아직 없는
# 지역에만 쓴다(`market: None` — 화면이 '준비 중' 으로 그린다).
REGIONS: tuple[dict, ...] = (
    {"id": "seoul", "name": "서울 본사", "market": "kr", "building": "공장", "currency": "KRW"},
    {"id": "crypto", "name": "크립토 섬", "market": "crypto", "building": "채굴장", "currency": "KRW"},
    {"id": "newyork", "name": "뉴욕 지사", "market": "us", "building": "빌딩", "currency": "USD"},
    {"id": "tokyo", "name": "도쿄 지점", "market": "jp", "building": "타워", "currency": "JPY"},
)



# 지역 건물. 지역마다 세 단계, **그 지역 통화로** 짓는다 — 달러·엔화 현금에 쓸 곳이 생긴다.
# 꾸미기와 같은 규칙: 돈을 벌어 주지 않고, 쓴 돈은 공장 가치에 다시 더한다(짓는다고 등급이 안 깎인다).
# 열리는 조건은 **공장 등급**이다. 매매 횟수로 열지 않는다 — 많이 사고팔수록 보상하면 게임이
# 과매매를 가르친다(docs/ANALYSIS.md 의 로빈후드 사례). 값은 시작 현금의 10%·20%·40%.
BUILDS: tuple[dict, ...] = (
    {"id": "seoul-1", "region": "seoul", "level": 1, "name": "공장 2층", "price": 1_000_000, "grade": 2},
    {"id": "seoul-2", "region": "seoul", "level": 2, "name": "물류 창고", "price": 2_000_000, "grade": 3},
    {"id": "seoul-3", "region": "seoul", "level": 3, "name": "본사 빌딩", "price": 4_000_000, "grade": 5},
    {"id": "crypto-1", "region": "crypto", "level": 1, "name": "채굴기 증설", "price": 1_000_000, "grade": 2},
    {"id": "crypto-2", "region": "crypto", "level": 2, "name": "태양광 패널", "price": 2_000_000, "grade": 3},
    {"id": "crypto-3", "region": "crypto", "level": 3, "name": "등대", "price": 4_000_000, "grade": 5},
    {"id": "newyork-1", "region": "newyork", "level": 1, "name": "옥상 정원", "price": 700, "grade": 2},
    {"id": "newyork-2", "region": "newyork", "level": 2, "name": "전광판", "price": 1_400, "grade": 3},
    {"id": "newyork-3", "region": "newyork", "level": 3, "name": "마천루", "price": 2_800, "grade": 5},
    {"id": "tokyo-1", "region": "tokyo", "level": 1, "name": "골목 식당", "price": 100_000, "grade": 2},
    {"id": "tokyo-2", "region": "tokyo", "level": 2, "name": "벚꽃길", "price": 200_000, "grade": 3},
    {"id": "tokyo-3", "region": "tokyo", "level": 3, "name": "고속철 역", "price": 400_000, "grade": 5},
)


def build_currency(item: dict) -> str:
    return next(r["currency"] for r in REGIONS if r["id"] == item["region"])


def build_value(wallet: Wallet, cur: str) -> float:
    return sum(i["price"] for i in BUILDS if i["id"] in wallet.builds and build_currency(i) == cur)


def region_level(wallet: Wallet, region: str) -> int:
    return max((i["level"] for i in BUILDS if i["region"] == region and i["id"] in wallet.builds),
               default=0)


def buy_build(wallet: Wallet, build_id: str, grade: int) -> dict:
    item = next((i for i in BUILDS if i["id"] == build_id), None)
    if item is None:
        raise TradeError("없는 건물이다")
    if build_id in wallet.builds:
        raise TradeError("이미 지었다")
    if region_level(wallet, item["region"]) != item["level"] - 1:
        raise TradeError("앞 단계부터 지어야 한다")
    if grade < item["grade"]:
        raise TradeError(f"공장 Lv.{item['grade']} 부터 지을 수 있다")
    cur = build_currency(item)
    if item["price"] > wallet.cash[cur] + 1e-9:
        raise TradeError("현금이 모자란다")
    wallet.cash[cur] -= item["price"]
    wallet.builds.append(build_id)
    entry = {"at": _now(), "side": "decor", "provider": "", "symbol": item["name"],
             "shares": 1, "price": item["price"], "fee": 0.0, "currency": cur, "gain": None}
    wallet.log = [entry, *wallet.log][:LOG_LIMIT]
    return entry
