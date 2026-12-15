"""시장 소식 — 토스 시세 쪽에서 공장이 아직 안 쓰던 것(docs/FACTORY.md 22단계).

- **종목 동향**(국내만, 라인을 누르면): 투자자별 순매수(`board.flows`) · 공매도 비중 · 프로그램 순매수 · 신용 잔고율 · 대차 잔고.
  전부 **하루 단위 기록**이고 날짜를 같이 준다 — 장중 값처럼 읽히면 안 된다. 미국 종목은 토스가 안 준다(빈 칸이 아니라 '국내만').
- **거래대금 순위**(시장 전체, 실시간): 내 종목이 100위 안에 있으면 그 순위. 명판 딱지 — 많이 거래되는 라인.
- **오늘 시장 게시판**(23단계): 오늘 많이 오른·내린 종목(투자 유의 종목 뺌) · 외국인 순매수 1위(국내) — 토스 앱 '실시간 순위' 자리.
  사무실 위 벽 코르크 게시판 쪽지. 내 종목이 아니어도 시장 소식으로만 — 이름·숫자뿐, "사라" 는 말 없음.
- **업종 등락**(오늘 오른 업종 위 다섯) · **코스피·코스닥 투자자별 매매대금**(오늘 잠정 또는 마지막 날) → 전광판이 돌려 보인다.

숫자는 그대로 넘긴다. 점수를 매기거나 "따라 사라" 는 말을 만들지 않는다. 실패는 그 칸만 None.
묵힘: 순위 60초 · 업종 5분 · 시장 투자자 5분 · 종목 동향 10분(하루 한 번 확정).
"""
from __future__ import annotations

import asyncio
from typing import Any

from ..providers import toss
from . import board, stockinfo
from .floor import _cached

RANK_TTL = 60.0
SECTOR_TTL = 300.0
INVEST_TTL = 300.0
TREND_TTL = 600.0
SECTORS = 5
MOVERS = 10   # 게시판 쪽지는 1위만, 누르면 뜨는 순위 창이 10위까지


def _f(v: Any) -> float | None:
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


async def _try(coro) -> Any:
    try:
        return await coro
    except Exception:          # noqa: BLE001
        return None


def _size(r: dict) -> dict:
    """순위 한 줄의 거래량·거래대금·기준가(토스 RankingItem·RankingPrice, 26단계 7차 — 순위 창에 같이 적는다)."""
    return {"volume": _f(r.get("tradingVolume")), "amount": _f(r.get("tradingAmount")), "base": _f((r.get("price") or {}).get("basePrice")),
            "last": _f((r.get("price") or {}).get("lastPrice"))}


def ranks_of(rows: list[dict]) -> dict[str, int]:
    """랭킹 → {심볼: 순위}."""
    return {str(r["symbol"]): int(r["rank"]) for r in rows if r.get("symbol") and isinstance(r.get("rank"), int)}


def hot_of(rows: list[dict], n: int = 10) -> list[dict]:
    """거래대금 실시간 순위 → 위 n 개 [{symbol, change}] — 전광판 시세 띠(23단계)가 흘려 보낸다."""
    out = []
    for r in rows:
        if r.get("symbol"):
            out.append({"symbol": str(r["symbol"]), "change": _f((r.get("price") or {}).get("changeRate")), **_size(r)})
        if len(out) >= n:
            break
    return out


def sectors_of(rows: list[dict], n: int = SECTORS) -> list[dict]:
    """업종 랭킹 → 위 n 개 [{name, change(소수 비율)}]."""
    out = []
    for r in rows:
        ch = _f(r.get("changeRate"))
        if r.get("name") and ch is not None:
            out.append({"name": str(r["name"]), "change": ch})
        if len(out) >= n:
            break
    return out


def investors_of(rows: list[dict]) -> dict | None:
    """시장 투자자별 매매대금(최신부터) → 맨 앞 줄의 순매수 대금(원) {date, at, foreigner, institution, individual}.
    당일 줄은 장중 잠정 — `at`(마지막 갱신)을 같이 넘겨 화면이 '잠정' 을 밝힌다."""
    for r in rows:
        def net(k: str) -> float | None:
            p = r.get(k)
            if not isinstance(p, dict):
                return None
            b, s = _f(p.get("buyAmount")), _f(p.get("sellAmount"))
            return None if b is None or s is None else b - s
        nets = {k: net(k) for k in ("foreigner", "institution", "individual", "otherCorporation")}
        if any(v is not None for v in nets.values()):
            br = (r.get("institution") or {}).get("breakdown") or {}
            parts = {k: net2(v) for k, v in br.items() if isinstance(v, dict)}
            return {"date": r.get("date"), "at": r.get("updatedAt"), **nets, "breakdown": {k: v for k, v in parts.items() if v is not None} or None}
    return None


def net2(p: dict) -> float | None:
    b, s = _f(p.get("buyAmount")), _f(p.get("sellAmount"))
    return None if b is None or s is None else b - s


def movers_of(rows: list[dict], n: int = MOVERS, sign: int = 1) -> list[dict]:
    """급등(sign=1)·급락(sign=-1) 랭킹 → 위 n 개 [{symbol, change(소수 비율)}].
    방향이 맞는 줄만 — 장 전·직후 1d 랭킹은 0 이나 반대 부호가 섞여 온다(2026-12-15 06시 미장 '급등' 에 −3.7%)."""
    out = []
    for r in rows:
        ch = _f((r.get("price") or {}).get("changeRate"))
        if r.get("symbol") and ch and ch * sign > 0:
            out.append({"symbol": str(r["symbol"]), "change": ch, **_size(r)})
        if len(out) >= n:
            break
    return out


def net_buys_of(body: dict, who: str = "foreigner", n: int = MOVERS) -> dict | None:
    """투자자별 순매수 랭킹 → {at, top: [{symbol, amount(원)}]}. 갱신 시각이 없으면(못 주는 때) None."""
    r = body.get(who) if isinstance(body, dict) else None
    if not isinstance(r, dict) or not r.get("rankedAt"):
        return None
    top = [{"symbol": str(x["symbol"]), "amount": _f(x.get("netBuyAmount"))} for x in (r.get("netBuyRankings") or []) if x.get("symbol")][:n]
    sell = [{"symbol": str(x["symbol"]), "amount": _f(x.get("netSellAmount"))} for x in (r.get("netSellRankings") or []) if x.get("symbol")][:n]
    return {"at": r["rankedAt"], "top": top, "sell": sell} if top else None


async def _named(rows: list[dict], provider: str) -> list[dict]:
    await stockinfo.learn([(provider, x["symbol"]) for x in rows])
    return [{**x, "name": stockinfo.name(x["symbol"]) or x["symbol"]} for x in rows]


async def market() -> dict:
    """{ranks: {kr: {심볼: 순위}, us: …}, sectors: {kr: [...], us: [...]}, investors: {KOSPI: …, KOSDAQ: …}, fx}."""
    jobs = {
        "rank_kr": _cached("rank", "KR", RANK_TTL, lambda: toss.rankings("MARKET_TRADING_AMOUNT", "KR")),
        "rank_us": _cached("rank", "US", RANK_TTL, lambda: toss.rankings("MARKET_TRADING_AMOUNT", "US")),
        "sec_kr": _cached("sector", "KR", SECTOR_TTL, lambda: toss.sector_rankings("TOP_GAINERS", "KR")),
        "sec_us": _cached("sector", "US", SECTOR_TTL, lambda: toss.sector_rankings("TOP_GAINERS", "US")),
        "inv_kospi": _cached("mkt-invest", "KOSPI", INVEST_TTL, lambda: toss.indicator_investors("KOSPI")),
        "inv_kosdaq": _cached("mkt-invest", "KOSDAQ", INVEST_TTL, lambda: toss.indicator_investors("KOSDAQ")),
        "up_kr": _cached("movers", "KR+", RANK_TTL, lambda: toss.rankings_at("TOP_GAINERS", "KR")),
        "down_kr": _cached("movers", "KR-", RANK_TTL, lambda: toss.rankings_at("TOP_LOSERS", "KR")),
        "up_us": _cached("movers", "US+", RANK_TTL, lambda: toss.rankings_at("TOP_GAINERS", "US")),
        "down_us": _cached("movers", "US-", RANK_TTL, lambda: toss.rankings_at("TOP_LOSERS", "US")),
        "net_kr": _cached("net-buy", "KR", INVEST_TTL, lambda: toss.investor_rankings(MOVERS)),
        "fx": board.fx(),
    }
    got = dict(zip(jobs, await asyncio.gather(*(_try(c) for c in jobs.values()))))
    movers: dict = {}
    for m, prov in (("kr", "toss_kr"), ("us", "toss_us")):
        side: dict = {}
        for k, sign in (("up", 1), ("down", -1)):
            r = got[f"{k}_{m}"]
            if isinstance(r, dict):
                rows = movers_of(r.get("rankings") or [], sign=sign)
                if rows:
                    side[k] = await _named(rows, prov)
                    side["at"] = side.get("at") or r.get("rankedAt")
        if side:
            movers[m] = side
    hot = {}
    for m, prov in (("kr", "toss_kr"), ("us", "toss_us")):
        if got[f"rank_{m}"]:
            hot[m] = await _named(hot_of(got[f"rank_{m}"]), prov)
    fb = net_buys_of(got["net_kr"]) if got["net_kr"] is not None else None
    if fb:
        fb["top"] = await _named(fb["top"], "toss_kr")
        fb["sell"] = await _named(fb.get("sell") or [], "toss_kr")
    return {
        "ranks": {m: ranks_of(got[f"rank_{m}"]) for m in ("kr", "us") if got[f"rank_{m}"] is not None},
        "sectors": {m: sectors_of(got[f"sec_{m}"]) for m in ("kr", "us") if got[f"sec_{m}"] is not None},
        "investors": {k: investors_of(got[f"inv_{k.lower()}"]) for k in ("KOSPI", "KOSDAQ") if got[f"inv_{k.lower()}"] is not None},
        "fx": got["fx"],
        "movers": movers,
        "hot": hot,
        "foreign": fb,
    }


def short_of(rows: list[dict]) -> dict | None:
    for r in rows:
        rate = _f(r.get("shortSellingVolumeRate"))
        if rate is not None:
            return {"date": r.get("date"), "rate": rate, "volume": _f(r.get("shortSellingVolume"))}
    return None


def program_of(rows: list[dict]) -> dict | None:
    for r in rows:
        nets = [_f((r.get(k) or {}).get("netBuyVolume")) for k in ("arbitrage", "nonArbitrage")]
        if any(v is not None for v in nets):
            return {"date": r.get("date"), "net": sum(v or 0.0 for v in nets)}
    return None


def credit_of(rows: list[dict]) -> dict | None:
    for r in rows:
        m = r.get("marginLoan")
        if isinstance(m, dict) and _f(m.get("balanceRate")) is not None:
            return {"date": r.get("date"), "rate": _f(m.get("balanceRate")), "balance": _f(m.get("balanceQuantity"))}
    return None


def lending_of(rows: list[dict]) -> dict | None:
    for r in rows:
        q = _f(r.get("balanceQuantity"))
        if q is not None:
            return {"date": r.get("date"), "balance": q, "amount": _f(r.get("balanceAmount"))}
    return None


async def trends(symbol: str) -> dict:
    """국내 종목 하나의 하루 단위 동향 — {flows, short, program, credit, lending}. 못 읽은 칸은 None."""
    flows, short, prog, credit, lend = await asyncio.gather(
        _try(board.flows(symbol)),
        _try(_cached("short", symbol, TREND_TTL, lambda: toss.short_selling(symbol))),
        _try(_cached("program", symbol, TREND_TTL, lambda: toss.program_trades(symbol))),
        _try(_cached("credit", symbol, TREND_TTL, lambda: toss.credit_trades(symbol))),
        _try(_cached("lending", symbol, TREND_TTL, lambda: toss.securities_lending(symbol))),
    )
    return {"flows": flows, "short": short_of(short) if short is not None else None,
            "program": program_of(prog) if prog is not None else None,
            "credit": credit_of(credit) if credit is not None else None,
            "lending": lending_of(lend) if lend is not None else None}
