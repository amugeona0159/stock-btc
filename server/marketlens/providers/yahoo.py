"""야후 파이낸스 — 키 없이 받는 과거 캔들.

원래 여기 Stooq 를 썼는데, 2026년 들어 CSV 엔드포인트가 봇 차단(자바스크립트 검증 페이지)에
걸려 못 쓰게 됐다. 야후의 chart 엔드포인트는 키 없이 열려 있고 분봉까지 준다.

공식 API 가 아니다. 언젠가 막힐 수 있다는 뜻이고, 그때 이 파일만 갈아끼우면 되도록
프로바이더 계약 밖으로는 아무것도 새지 않게 해 뒀다.

접미사로 시장이 갈린다 — `AAPL`(미국) · `005930.KS`(코스피) · `035720.KQ`(코스닥) ·
`^GSPC`(지수) · `BTC-USD`. 그래서 국내주식도 증권계좌 없이 과거 차트는 볼 수 있다.
"""
from __future__ import annotations

import time

import httpx
import pandas as pd

from ..core.candle import to_frame
from ..core.timeframe import bar_closed, floor_ts, to_ms
from . import base
from .base import (net_fail, Provider, ProviderError, ProviderInfo, ProviderUnavailable,
                   SymbolNotFound,
                   register)

CHART = "https://query1.finance.yahoo.com/v8/finance/chart"
SEARCH = "https://query1.finance.yahoo.com/v1/finance/search"
# 야후는 브라우저가 아닌 요청을 자주 거절한다. 이 헤더가 없으면 429/403 이 온다.
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; market-lens/0.1)"}

INTERVALS = {"1m": "1m", "5m": "5m", "15m": "15m", "30m": "30m",
             "1h": "60m", "1d": "1d", "1w": "1wk"}

# 야후가 분봉을 주는 최대 기간. 넘겨 달라고 하면 빈 응답이 온다.
MAX_DAYS = {"1m": 7, "5m": 59, "15m": 59, "30m": 59, "1h": 729, "1d": 20000, "1w": 20000}


class YahooProvider(Provider):
    info = ProviderInfo(
        key="yahoo",
        name="야후 파이낸스 (전 세계)",
        market="us",
        timeframes=tuple(INTERVALS),
        requires_key=False,
        realtime=False,
        note="키 없이 과거 캔들만. 접미사로 시장 지정 — 005930.KS, ^GSPC, BTC-USD",
        default_symbols=("AAPL", "MSFT", "NVDA", "005930.KS", "^GSPC"),
    )

    def _interval(self, timeframe: str) -> str:
        try:
            return INTERVALS[timeframe]
        except KeyError:
            raise ProviderError(f"야후는 {timeframe} 봉을 주지 않아요") from None

    async def history(self, symbol: str, timeframe: str, limit: int = 500) -> pd.DataFrame:
        interval = self._interval(timeframe)
        step = to_ms(timeframe)
        now_ms = int(time.time() * 1000)

        # 요청 구간은 넉넉히 잡되 야후의 상한을 넘지 않는다. 장이 안 열리는 날이 있어
        # limit 봉을 받으려면 달력 기준으로는 그보다 길게 요청해야 한다.
        span_days = min(MAX_DAYS[timeframe], max(2, int(limit * step / 86_400_000 * 1.8) + 5))
        params = {
            "interval": interval,
            "period1": int((now_ms - span_days * 86_400_000) / 1000),
            "period2": int(now_ms / 1000),
            "includePrePost": "false",
            "events": "div,split",
        }
        async with httpx.AsyncClient(timeout=20.0, headers=HEADERS,
                                     follow_redirects=True) as client:
            try:
                res = await client.get(f"{CHART}/{symbol}", params=params)
                res.raise_for_status()
                body = res.json()
            except httpx.HTTPStatusError as exc:
                if exc.response.status_code in (400, 404):
                    raise SymbolNotFound(f"야후에 '{symbol}' 종목이 없어요 — 기호(예: AAPL, 005930.KS)를 확인해 주세요") from exc
                raise ProviderError(f"야후가 오류({exc.response.status_code})로 답했어요 — 잠시 뒤 다시 해 주세요") from exc
            except httpx.HTTPError as exc:
                raise ProviderError(net_fail("야후에 연결하지 못했어요", exc)) from exc
            except ValueError as exc:
                raise ProviderError("야후 응답을 읽지 못했어요 — 잠시 뒤 다시 해 주세요") from exc

        chart = body.get("chart") or {}
        if chart.get("error"):
            raise ProviderError("야후가 이 종목을 거절했어요 — 기호(예: AAPL, 005930.KS)를 확인해 주세요")
        results = chart.get("result") or []
        if not results:
            raise SymbolNotFound(f"야후에 '{symbol}' 캔들이 없어요")

        result = results[0]
        stamps = result.get("timestamp") or []
        quote = ((result.get("indicators") or {}).get("quote") or [{}])[0]
        if not stamps or not quote.get("close"):
            raise ProviderError(f"'{symbol}' 의 {timeframe} 캔들이 비어 있어요 "
                                "— 기간이 너무 길거나 상장 전일 수 있어요")

        rows = []
        for i, stamp in enumerate(stamps):
            values = [quote[k][i] for k in ("open", "high", "low", "close")]
            if any(v is None for v in values):
                continue  # 거래가 없던 구간. 앞뒤 값으로 메우면 없던 봉을 만들어낸다.
            # 야후의 일봉 시각은 장 시작 시각이다. 우리 계약은 봉 시각이 격자에 맞아야 하므로
            # 타임프레임 격자로 내린다.
            ts = floor_ts(int(stamp) * 1000, timeframe)
            rows.append({
                "ts": ts,
                "open": float(values[0]), "high": float(values[1]),
                "low": float(values[2]), "close": float(values[3]),
                "volume": float(quote.get("volume", [0])[i] or 0.0),
                "closed": bar_closed(ts, timeframe, now_ms, self.info.market),
            })
        if not rows:
            raise ProviderError(f"'{symbol}' 응답에 쓸 수 있는 봉이 없어요")
        return to_frame(rows[-limit:])

    async def search(self, query: str) -> list[dict]:
        # 야후는 한글 질의를 400 으로 거절한다(`Invalid Symbol`). 보내 봐야 오류
        # 문자열만 화면에 남으므로 여기서 걸러 **사유를 사람 말로** 돌려준다.
        if not query.isascii():
            raise ProviderUnavailable(
                "야후는 한글 검색을 받지 않아요 — 티커로 찾아 주세요(예: AAPL, 005930.KS)")
        async with httpx.AsyncClient(timeout=15.0, headers=HEADERS) as client:
            try:
                res = await client.get(SEARCH, params={"q": query, "quotesCount": 20,
                                                       "newsCount": 0})
                res.raise_for_status()
                body = res.json()
            except (httpx.HTTPError, ValueError) as exc:
                raise ProviderError(net_fail("야후 종목 검색을 못 했어요", exc)) from exc
        # 야후는 **전체 목록을 안 준다** — `catalog()` 는 비어 있고 검색만 된다.
        # 그건 오류가 아니라 상태다. 화면이 "검색만 되는 시장"으로 표시한다.
        return [
            base.item(row["symbol"],
                      str(row.get("shortname") or row.get("longname") or ""),
                      str(row.get("exchange", "")), str(row.get("quoteType", "")))
            for row in body.get("quotes", [])
            if row.get("symbol")
        ][:base.SEARCH_LIMIT]


register(YahooProvider())


class YahooJapanProvider(YahooProvider):
    """일본주식 — 야후의 `.T`(도쿄증권거래소) 종목만. 엔화로 거래된다.

    같은 야후지만 **등록을 따로 한다.** 한 프로바이더가 두 시장을 덮으면 `info.market` 이
    하나라 미국 사건과 일본 사건이 같은 이벤트 스터디에 섞이고, 장 마감 판정이 뉴욕 시각으로
    잡힌다(`toss_kr`/`toss_us` 를 나눈 것과 같은 이유). 통화도 여기서 갈린다 —
    `positions.store.currency_of` 가 이 키를 엔화로 읽는다.
    """
    info = ProviderInfo(
        key="yahoo_jp",
        name="일본주식 (야후)",
        market="jp",
        timeframes=tuple(INTERVALS),
        requires_key=False,
        realtime=False,
        note="키 없이 과거 캔들만. 도쿄증권거래소 종목(7203.T) — 엔화",
        default_symbols=("7203.T", "6758.T", "9984.T", "^N225"),
    )

    async def search(self, query: str) -> list[dict]:
        # 야후 검색은 전 세계를 준다. 도쿄 상장(.T)과 닛케이만 남긴다 — 'toyota' 에 뉴욕의
        # TM 이 섞이면 엔화 판에서 달러 종목을 사게 된다.
        rows = await super().search(query)
        return [r for r in rows if r["symbol"].endswith(".T") or r["symbol"] == "^N225"]


register(YahooJapanProvider())
