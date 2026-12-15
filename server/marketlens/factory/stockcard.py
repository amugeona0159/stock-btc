"""라인 하나의 토스 정보 카드(26단계 7차) — 반장 말 「종목」·「동향」·「업종」 칸.

토스 ↔ 공장 대응표(`toss_map.py`)에서 '아직' 이던 종목 낱말을 채운다: 기본 정보(영문명·유형·보통주·상장일·발행주식수·
레버리지·NXT), 유의사항 기간, 하루 단위 동향 세부(투자자 매수·매도·기타법인·기관 세부·외국인 보유·CFD, 프로그램 차익·비차익,
공매도 거래량·대금, 신용 융자·대주, 대차 체결·상환), 업종 상세(한 줄 요약·기간별 등락률·관련 ETF·이 종목 시가총액).
전부 GET 이고 칸마다 실패해도 그 칸만 비운다. 계좌 정보는 없다.
"""
from __future__ import annotations

import asyncio
from typing import Any

from ..providers import toss
from . import sectors as sector_map
from .floor import _cached

INFO_TTL = 6 * 3600.0
TREND_TTL = 600.0
SECTOR_TTL = 3600.0

TYPE_WORD = {"STOCK": "주식", "FOREIGN_STOCK": "해외 주식", "DEPOSITARY_RECEIPT": "예탁증서(DR)", "INFRASTRUCTURE_FUND": "인프라펀드",
             "REIT": "리츠", "ETF": "ETF", "FOREIGN_ETF": "해외 ETF", "ETN": "ETN", "STOCK_WARRANTS": "신주인수권"}
WHO = ("individual", "foreigner", "institution", "otherCorporation")
INST = ("financialInvestment", "insurance", "trust", "privateEquityFund", "bank", "otherFinancialInstitution", "pensionFund")


def _f(v: Any) -> float | None:
    try:
        return None if v is None else float(v)
    except (TypeError, ValueError):
        return None


async def _try(coro) -> Any:
    try:
        return await coro
    except Exception:  # noqa: BLE001 — 원문은 내보내지 않는다
        return None


def info_of(row: dict | None) -> dict | None:
    if not row:
        return None
    kr = row.get("koreanMarketDetail") or {}
    return {"english": row.get("englishName") or None, "type": TYPE_WORD.get(str(row.get("securityType") or ""), row.get("securityType")),
            "common": row.get("isCommonShare"), "listed": row.get("listDate"), "shares": _f(row.get("sharesOutstanding")),
            "leverage": _f(row.get("leverageFactor")), "nxt": kr.get("nxtSupported") if kr else None,
            "nxtSuspended": bool(kr.get("nxtTradingSuspended")) if kr else False}


def warnings_of(rows: list[dict] | None) -> list[dict]:
    return [{"code": w.get("warningType"), "exchange": w.get("exchange"), "from": w.get("startDate"), "to": w.get("endDate")} for w in rows or []]


def _vol(v: Any) -> dict | None:
    if not isinstance(v, dict):
        return None
    return {"buy": _f(v.get("buyVolume") if "buyVolume" in v else v.get("buyAmount")),
            "sell": _f(v.get("sellVolume") if "sellVolume" in v else v.get("sellAmount")),
            "net": _f(v.get("netBuyVolume"))}


def investors_of(rows: list[dict] | None) -> dict | None:
    """가장 최근 줄(잠정 포함)의 투자자별 매수·매도·순매수 + 기관 세부 + 외국인 보유 + CFD 잔고."""
    for r in rows or []:
        who = {w: _vol(r.get(w)) for w in WHO}
        if not any(who.values()):
            continue
        inst = r.get("institution") or {}
        br = inst.get("breakdown") or {}
        fh, cfd = r.get("foreignerHolding") or {}, r.get("cfd") or {}
        return {"date": r.get("date"), "who": who,
                "breakdown": {k: _vol(br.get(k)) for k in INST if br.get(k)} or None,
                "foreignHold": {"qty": _f(fh.get("holdingQuantity")), "limit": _f(fh.get("limitQuantity")), "rate": _f(fh.get("holdingRate"))} if fh else None,
                "cfd": {"buy": _f(cfd.get("buyBalanceQuantity")), "buyRate": _f(cfd.get("buyBalanceRate")),
                        "sell": _f(cfd.get("sellBalanceQuantity")), "sellRate": _f(cfd.get("sellBalanceRate"))} if cfd else None}
    return None


def program_of(rows: list[dict] | None) -> dict | None:
    for r in rows or []:
        a, n = _vol(r.get("arbitrage")), _vol(r.get("nonArbitrage"))
        if a or n:
            return {"date": r.get("date"), "arbitrage": a, "nonArbitrage": n}
    return None


def short_of(rows: list[dict] | None) -> dict | None:
    for r in rows or []:
        if r.get("shortSellingVolume") is not None or r.get("shortSellingAmount") is not None:
            return {"date": r.get("date"), "volume": _f(r.get("shortSellingVolume")), "amount": _f(r.get("shortSellingAmount")),
                    "volumeRate": _f(r.get("shortSellingVolumeRate")), "amountRate": _f(r.get("shortSellingAmountRate"))}
    return None


def _credit(d: Any) -> dict | None:
    if not isinstance(d, dict):
        return None
    return {"new": _f(d.get("newQuantity")), "repaid": _f(d.get("returnQuantity")), "balance": _f(d.get("balanceQuantity")),
            "rate": _f(d.get("balanceRate")), "supply": _f(d.get("tradingRate"))}


def credit_of(rows: list[dict] | None) -> dict | None:
    for r in rows or []:
        m, s = _credit(r.get("marginLoan")), _credit(r.get("stockLoan"))
        if m or s:
            return {"date": r.get("date"), "margin": m, "stock": s}
    return None


def lending_of(rows: list[dict] | None) -> dict | None:
    for r in rows or []:
        if r.get("balanceQuantity") is not None:
            return {"date": r.get("date"), "executed": _f(r.get("executionQuantity")), "repaid": _f(r.get("repaymentQuantity")),
                    "balance": _f(r.get("balanceQuantity")), "amount": _f(r.get("balanceAmount"))}
    return None


DURATIONS = ("1d", "1w", "1mo", "3mo", "6mo", "1y")


def sector_of(detail: dict | None, etfs: list[dict] | None, stocks: list[dict] | None, symbol: str) -> dict | None:
    if not detail and not etfs and not stocks:
        return None
    rates = {str(c.get("duration")): _f(c.get("changeRate")) for c in ((detail or {}).get("performance") or {}).get("changeRates") or []}
    me = next((s for s in stocks or [] if str(s.get("symbol")) == symbol), None)
    return {"name": (detail or {}).get("name"), "summary": (detail or {}).get("summary"),
            "rates": [{"d": d, "rate": rates[d]} for d in DURATIONS if rates.get(d) is not None],
            "etfs": [{"symbol": e.get("symbol"), "name": e.get("name")} for e in (etfs or [])[:5]],
            "me": {"volume": _f(me.get("volume")), "amount": _f(me.get("tradingAmount")), "cap": _f(me.get("marketCapitalization"))} if me else None,
            "rank": (sorted(stocks or [], key=lambda s: -(_f(s.get("marketCapitalization")) or 0)).index(me) + 1) if me else None,
            "count": len(stocks or [])}


async def card(provider: str, symbol: str) -> dict:
    """{info, warnings, investors, program, short, credit, lending, sector} — 동향은 국내만."""
    kr = provider == "toss_kr"
    country = "KR" if kr else "US"
    sector_map._load()
    sec = ((sector_map._map.get("kr" if kr else "us") or {}).get(symbol) or {}).get("id")
    jobs = [
        _try(_cached("stock-row", symbol, INFO_TTL, lambda: toss.stock_row(symbol))),
        _try(_cached("warn-dates", symbol, TREND_TTL, lambda: toss.warnings(symbol))),
        _try(_cached("investor", symbol, TREND_TTL, lambda: toss.investor_trading(symbol))) if kr else asyncio.sleep(0),
        _try(_cached("program", symbol, TREND_TTL, lambda: toss.program_trades(symbol))) if kr else asyncio.sleep(0),
        _try(_cached("short", symbol, TREND_TTL, lambda: toss.short_selling(symbol))) if kr else asyncio.sleep(0),
        _try(_cached("credit", symbol, TREND_TTL, lambda: toss.credit_trades(symbol))) if kr else asyncio.sleep(0),
        _try(_cached("lending", symbol, TREND_TTL, lambda: toss.securities_lending(symbol))) if kr else asyncio.sleep(0),
        _try(_cached("sector-detail", f"{sec}:{country}", SECTOR_TTL, lambda: toss.sector_detail(sec, country))) if sec else asyncio.sleep(0),
        _try(_cached("sector-etfs", f"{sec}:{country}", SECTOR_TTL, lambda: toss.sector_etfs(sec, country))) if sec else asyncio.sleep(0),
        _try(_cached("sector-stocks", f"{sec}:{country}", SECTOR_TTL, lambda: toss.sector_stocks(sec, country))) if sec else asyncio.sleep(0),
    ]
    row, warns, inv, prog, short, credit, lend, sdet, setf, sstk = await asyncio.gather(*jobs)
    return {"info": info_of(row), "warnings": warnings_of(warns), "investors": investors_of(inv), "program": program_of(prog),
            "short": short_of(short), "credit": credit_of(credit), "lending": lending_of(lend),
            "sector": sector_of(sdet, setf, sstk, symbol)}
