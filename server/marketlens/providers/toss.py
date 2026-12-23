"""토스증권 Open API — 국내(KRX)와 미국 주식을 한 곳에서.

프로바이더 계약이 `history` / `stream` 둘뿐이라 여기 파일 하나로 끝난다. 지표·유사구간·
이벤트·학습·화면은 하나도 안 고쳤다 — 그러라고 만든 계약이다.

KIS 와 견주면 이쪽이 훨씬 단순하다:
- 인증이 **표준 OAuth2 client_credentials** 하나뿐이다. KIS 처럼 REST 토큰과 웹소켓
  승인키를 따로 받지 않는다.
- 국내와 미국이 **같은 엔드포인트**다. 심볼만 다르다(005930 / AAPL).
- 실시간 체결이 JSON 텍스트 프레임으로 온다. KIS 의 `^` 구분 고정폭 문자열이 아니다.

한계도 분명하다:
- **캔들 단위가 `1m` 과 `1d` 뿐이다.** 주봉은 일봉에서 접어 만든다. 5분~1시간봉은
  1분봉을 수백 번 받아야 해서 열지 않았다 — 그건 야후 쪽이 낫다.
- 한 번에 200봉. 깊은 이력은 `nextBefore` 로 페이지를 넘긴다.

스펙: https://openapi.tossinvest.com/openapi-docs/latest/openapi.json
"""
from __future__ import annotations

import asyncio
import json
import os
import time
from pathlib import Path
from typing import AsyncIterator

import httpx
import pandas as pd

from . import base
from ..core.candle import Candle, resample, to_frame
from ..core.timeframe import bar_closed, to_ms
from .base import (net_fail, CandleAggregator, Provider, ProviderError, ProviderInfo,
                   ProviderUnavailable, SymbolCatalog, SymbolNotFound, register)

REST = "https://openapi.tossinvest.com"


# ── 가상 토스(29단계, 사용자 2026-12-15: "일단 가상으로 해야지") ──
# `TOSS_VIRTUAL=http://127.0.0.1:8100` 이면 이 PC 안의 가상 토스(`sandbox/vtoss.py`)로만 간다 —
# 주소·키·토큰 파일이 전부 바뀌어 실제 토스에는 한 글자도 안 나간다. 실제 키를 가상 토스로 보내지도 않는다.
# 토큰 파일을 나누는 건 `forget()` 이 실제 토큰 파일을 지우면 07:30 추천이 새 토큰을 받아야 해서다.
def virtual() -> str:
    return os.environ.get("TOSS_VIRTUAL", "").strip().rstrip("/")


def _rest() -> str:
    return virtual() or REST
SLOW_WORDS = "토스 응답이 늦어요 — 조금 뒤 저절로 다시 읽어요. 계속 이러면 토스 앱이 열리는지 확인해 주세요"
# 401(토큰 무효)·429(한도)에 물러설 횟수와 대기.
MAX_RETRIES = 2
RETRY_WAIT = 2.0
CONCURRENCY = 4          # 토스에 동시에 나가는 호출 수 — 한꺼번에 쏟으면 429 물러서기가 더 느리다
WS = "wss://openapi-ws.tossinvest.com/ws/v1"

# 토스가 직접 주는 봉. 나머지는 여기서 접어 만든다.
NATIVE = {"1m": "1m", "1d": "1d"}
DERIVED = {"1w": "1d"}          # 주봉은 일봉을 접는다
# 일봉의 시각을 어느 지역의 하루로 읽을지. 토스는 일봉을 **현지 자정**으로 준다 —
# KST 자정은 UTC 로 전날 15:00 이라, 그냥 UTC 격자로 내리면 한국 일봉이 하루씩 밀린다.
MARKET_TZ = {"kr": "Asia/Seoul", "us": "America/New_York"}
MAX_PER_CALL = 200
# 페이지 사이에 두는 간격. 한도가 문서에 있으니 몰아치지 않는다.
PAGE_PAUSE = 0.12
MAX_PAGES = 40


class TossClient:
    """토큰과 HTTP 를 맡는다. 국내·미국 프로바이더가 이 하나를 나눠 쓴다."""

    def __init__(self) -> None:
        self._token: tuple[str, float] | None = None
        self._lock = asyncio.Lock()
        self._http: httpx.AsyncClient | None = None
        self._gate: asyncio.Semaphore | None = None
        self._loop: asyncio.AbstractEventLoop | None = None

    # --- 연결은 하나를 계속 쓴다(2026-12-15 "게임 켜지는 게 너무 느려") ---
    # 부를 때마다 새 연결을 열면 TLS 핸드셰이크가 호출마다 수백 ms 씩 붙었다(거래내역 40쪽이면 그만큼).
    # 처음 열 때 수십 개가 한꺼번에 나가면 429 → 2·4초 물러서기가 겹쳐 첫 화면이 24초 걸렸다 — 동시 호출을 4개로 묶는다.
    # 스크립트는 asyncio.run 을 여러 번 부를 수 있어 이벤트 루프가 바뀌면 새로 만든다.
    def _conn(self) -> tuple[httpx.AsyncClient, asyncio.Semaphore]:
        loop = asyncio.get_running_loop()
        if self._http is None or self._loop is not loop:
            self._http = httpx.AsyncClient(timeout=20.0, limits=httpx.Limits(max_keepalive_connections=8))
            self._gate = asyncio.Semaphore(CONCURRENCY)
            self._loop = loop
        assert self._gate is not None
        return self._http, self._gate

    # --- 토큰을 프로세스끼리 나눠 쓴다 ---
    #
    # 토스는 **클라이언트당 토큰이 하나**다. 새로 발급하면 앞 토큰이 죽는다. 그래서
    # 서버와 학습 스크립트를 같이 돌리면 서로의 토큰을 무효로 만들며 401 을 주고받는다
    # (실제로 국내주식 차트가 통째로 비었다). 파일 한 곳에 두고 나눠 쓰면 그 싸움이
    # 사라진다. `store_data/` 는 gitignore 라 저장소에 안 올라간다.
    @staticmethod
    def _cache_path() -> Path:
        # 저장소 뿌리 기준 절대경로. 상대경로면 서버와 스크립트가 서로 다른 파일을
        # 보게 되어 나눠 쓰는 의미가 없어진다.
        name = "toss_token.virtual.json" if virtual() else "toss_token.json"
        return Path(__file__).resolve().parents[3] / "store_data" / name

    def _read_cache(self) -> tuple[str, float] | None:
        try:
            body = json.loads(self._cache_path().read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return None
        access, expires = body.get("access"), body.get("expires")
        if not access or not isinstance(expires, (int, float)):
            return None
        return str(access), float(expires)

    def _write_cache(self, access: str, expires: float) -> None:
        path = self._cache_path()
        try:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps({"access": access, "expires": expires}),
                            encoding="utf-8")
        except OSError:
            pass                      # 못 써도 동작은 해야 한다. 느려질 뿐이다.

    def forget(self) -> None:
        """죽은 토큰을 버린다. 파일까지 지워야 다음 프로세스도 새로 받는다."""
        self._token = None
        try:
            self._cache_path().unlink(missing_ok=True)
        except OSError:
            pass

    @property
    def client_id(self) -> str:
        return "virtual" if virtual() else os.environ.get("TOSS_CLIENT_ID", "").strip()

    @property
    def client_secret(self) -> str:
        return "virtual" if virtual() else os.environ.get("TOSS_CLIENT_SECRET", "").strip()

    @property
    def configured(self) -> bool:
        return bool(self.client_id and self.client_secret)

    async def token(self) -> str:
        if not self.configured:
            raise ProviderUnavailable(
                "TOSS_CLIENT_ID / TOSS_CLIENT_SECRET 이 비어 있어요 — "
                "토스증권 WTS 설정 > Open API 에서 발급해요 (.env 참고)"
            )
        async with self._lock:
            if self._token and self._token[1] > time.time() + 60:
                return self._token[0]
            # 다른 프로세스가 이미 받아 뒀으면 그걸 쓴다. 새로 받으면 그 토큰이 죽는다.
            shared = self._read_cache()
            if shared and shared[1] > time.time() + 60:
                self._token = shared
                return shared[0]
            async with httpx.AsyncClient(timeout=15.0) as http:
                try:
                    res = await http.post(
                        f"{_rest()}/oauth2/token",
                        data={
                            "grant_type": "client_credentials",
                            "client_id": self.client_id,
                            "client_secret": self.client_secret,
                        },
                        headers={"Content-Type": "application/x-www-form-urlencoded"},
                    )
                    res.raise_for_status()
                except httpx.HTTPStatusError as exc:
                    if exc.response.status_code in (400, 401, 403):
                        raise ProviderUnavailable(
                            "토스 인증에 실패했어요 — API 키와, 토스에 등록한 이 PC 의 IP 를 공장 화면의 「토스 연결」에서 확인해 주세요"
                        ) from exc
                    raise ProviderError(f"토스가 토큰을 주지 않았어요({exc.response.status_code}) — 잠시 뒤 다시 해 주세요") from exc
                except httpx.TimeoutException as exc:
                    net_fail("토스 응답이 늦어요", exc)
                    raise ProviderError(SLOW_WORDS) from exc
                except httpx.HTTPError as exc:
                    raise ProviderError(net_fail("토스에 연결하지 못했어요", exc)) from exc

            body = res.json()
            access = body.get("access_token")
            if not access:
                # 응답 원문은 화면에 내지 않는다 — 토큰 응답이라 비밀값이 섞일 수 있다(지시 10-3).
                raise ProviderError("토스가 보낸 토큰 응답을 읽지 못했어요 — 잠시 뒤 다시 해 주세요")
            expires = time.time() + float(body.get("expires_in", 3600))
            self._token = (access, expires)
            self._write_cache(access, expires)
            return access

    async def get(self, path: str, params: dict, extra: dict | None = None) -> dict:
        """토스 REST 한 번. 401 과 429 는 **고장이 아니라 상태**라 물러섰다 다시 친다.

        401 이 왜 나는가: 토스는 새 토큰을 내주면 앞 토큰을 무효로 만든다. 서버가
        떠 있는 동안 `scripts/screen.py` 나 작업 스케줄러가 토큰을 새로 받으면,
        서버가 들고 있던 토큰이 그 순간 죽는다. 그때 **버리고 다시 받지 않으면
        서버를 다시 띄울 때까지 국내주식이 통째로 막힌다.**
        """
        for attempt in range(MAX_RETRIES + 1):
            headers = {"Authorization": f"Bearer {await self.token()}", **(extra or {})}
            http, gate = self._conn()
            try:
                async with gate:
                    res = await http.get(f"{_rest()}{path}", params=params, headers=headers)
                res.raise_for_status()
                return res.json()
            except httpx.HTTPStatusError as exc:
                code = exc.response.status_code
                if code == 404:
                    raise SymbolNotFound(
                        f"토스에 그 종목이 없어요: {params.get('symbol')}") from exc
                if code == 401 and attempt < MAX_RETRIES:
                    self.forget()               # 죽은 토큰을 버리고 다시 받는다
                    continue
                if code == 429 and attempt < MAX_RETRIES:
                    await asyncio.sleep(RETRY_WAIT * (attempt + 1))
                    continue
                if code == 429:
                    raise ProviderError("토스 호출 한도를 넘었어요 — 1분쯤 뒤 다시 해 주세요") from exc
                raise ProviderError(f"토스가 조회에 오류({code})로 답했어요 — 잠시 뒤 다시 해 주세요") from exc
            except httpx.TimeoutException as exc:
                # 「인터넷을 확인하라」가 아니다 — 토스가 늦은 것이다(지시 17-5)
                net_fail("토스 응답이 늦어요", exc)
                raise ProviderError(SLOW_WORDS) from exc
            except httpx.HTTPError as exc:
                raise ProviderError(net_fail("토스에 연결하지 못했어요", exc)) from exc
        raise ProviderError("토스 조회 실패 — 재시도를 다 썼어요")

    async def send(self, path: str, body: dict | None, extra: dict, retry_safe: bool, method: str = "POST") -> dict:
        """토스 쓰기(주문·조건주문 생성·정정·취소) 한 번 — `factory/order.py` 의 확인만 부른다. 조건주문 취소만 DELETE(본문 없음, 204).

        다시 보내도 되는 때만 다시 보낸다:
        - 401(토큰 죽음)은 토스가 **처리하지 않은** 요청이라 토큰을 새로 받아 한 번 더.
        - 429·연결 끊김·5xx 는 `retry_safe`(같은 `clientOrderId` 를 실은 새 주문 — 토스가 10분 동안
          같은 키에 같은 결과를 돌려준다)일 때만 다시. 정정·취소는 그런 키가 없어 다시 보내지 않는다 —
          두 번 나가면 두 번째가 무슨 일을 할지 모른다. 그때는 '확인이 안 됐다' 를 그대로 올린다.
        실패는 `TossOrderError`(토스 오류 코드·사람 말·힌트). 원문은 위에서 사람 말로 바꾼다.
        """
        last: Exception | None = None
        for attempt in range(MAX_RETRIES + 1):
            headers = {"Authorization": f"Bearer {await self.token()}", "Content-Type": "application/json", **extra}
            http, gate = self._conn()
            try:
                async with gate:
                    if method == "DELETE":
                        res = await http.request("DELETE", f"{_rest()}{path}", headers=headers)
                    else:
                        res = await http.post(f"{_rest()}{path}", json=body, headers=headers)
            except httpx.HTTPError as exc:
                last = TossOrderError(0, "unreachable", "", None)
                if retry_safe and attempt < MAX_RETRIES:
                    await asyncio.sleep(RETRY_WAIT * (attempt + 1))
                    continue
                raise last from exc
            if res.status_code == 204:
                return {}
            if res.status_code == 200:
                try:
                    return res.json()
                except ValueError:
                    return {}      # 토스는 받았다(200) — 본문을 못 읽어도 '실패' 로 올리면 사람이 같은 주문을 또 넣는다
            try:
                err = (res.json() or {}).get("error") or {}
            except ValueError:
                err = {}
            code = str(err.get("code") or "") if isinstance(err, dict) else ""
            fail = TossOrderError(res.status_code, code or str(res.status_code), str(err.get("message") or "") if isinstance(err, dict) else "",
                                  err.get("data") if isinstance(err, dict) else None, str(err.get("requestId") or "") if isinstance(err, dict) else "")
            if res.status_code == 401 and attempt < MAX_RETRIES:
                self.forget()
                continue
            if retry_safe and attempt < MAX_RETRIES and (res.status_code == 429 or code in ("request-in-progress", "internal-error")):
                await asyncio.sleep(RETRY_WAIT * (attempt + 1))
                last = fail
                continue
            raise fail
        raise last or TossOrderError(0, "unreachable", "", None)


class TossOrderError(Exception):
    """토스 쓰기 실패 — `status`(HTTP)·`code`(토스 오류 코드)·`message`(토스가 사람에게 보여도 된다고 한 말)·`data`(힌트)·`request_id`(토스 문의용)."""

    def __init__(self, status: int, code: str, message: str, data: dict | None, request_id: str = "") -> None:
        super().__init__(code)
        self.status, self.code, self.message, self.data, self.request_id = status, code, message, data, request_id


client = TossClient()

# 토스 시장 지표(Market Indicators) 중 지수는 이 둘뿐이다 — 나머지 여섯은 국채 금리.
# 개별 종목과 경로만 다르고 캔들 모양은 같다. 프로바이더로 등록하지 않는 건 화면이 이걸
# 종목처럼 고르게 할 일이 없어서다(쓰는 곳은 공장 창밖 `factory/outside.py` 하나).
INDICATORS = ("KOSPI", "KOSDAQ")


async def indicator_daily(symbol: str, count: int = 3) -> list[tuple[str, float]]:
    """시장 지표 일봉 (현지 날짜, 종가), 오래된 것부터. 장중이면 마지막이 오늘(진행 중) 값이다."""
    if symbol not in INDICATORS:
        raise SymbolNotFound(f"토스 시장 지표에 '{symbol}' 이 없어요 (KOSPI·KOSDAQ 만)")
    body = await client.get(f"/api/v1/market-indicators/{symbol}/candles", {"interval": "1d", "count": count})
    page = (body.get("result") or {}).get("candles") or []
    # 타임스탬프가 KST 오프셋을 달고 온다 — 그 날짜가 곧 한국 달력의 그날이다.
    return [(pd.Timestamp(c["timestamp"]).tz_convert(MARKET_TZ["kr"]).date().isoformat(), float(c["closePrice"]))
            for c in reversed(page)]                          # 응답은 최신부터 온다


async def market_calendar(market: str, date: str) -> dict:
    """장 운영 정보(전일·당일·익일 3영업일, 시각은 KST). market = KR | US. 해석은 `factory/sessions.py`."""
    return await client.get(f"/api/v1/market-calendar/{market}", {"date": date})


# ── 물류센터 바닥(`factory/floor.py`)이 쓰는 시세 넷 — 해석은 그쪽. 전부 MARKET_DATA 한도 묶음이라 floor 가 묵혀 쓴다.
# ── 내 계좌 — 공장이 실제 보유·손익·배당을 그린다(docs/FACTORY.md 21단계). 주문 쓰기는 아래 `create_order` 셋뿐(27단계). ──
async def accounts() -> list[dict]:
    """계좌 목록 [{accountNo, accountSeq, accountType}]. 계좌번호는 서버 밖으로 내보내지 않는다."""
    body = await client.get("/api/v1/accounts", {})
    res = body.get("result")
    return res if isinstance(res, list) else (res or {}).get("accounts", [])


async def holdings(seq: int) -> dict:
    """보유 주식 요약 + 종목들(HoldingsOverview). 금액은 문자열, 통화별로 krw·usd 가 갈린다."""
    body = await client.get("/api/v1/holdings", {}, {"X-Tossinvest-Account": str(seq)})
    return body.get("result") or {}


async def transactions(seq: int, types: str = "", frm: str | None = None, cursor: str | None = None) -> dict:
    """거래내역 한 쪽(최대 100). {items, nextCursor, hasNext}. 미결제가 먼저, 그다음 결제 완료(최신부터)."""
    params: dict = {"limit": 100}
    if types:
        params["transactionTypes"] = types
    if frm:
        params["from"] = frm
    if cursor:
        params["cursor"] = cursor
    body = await client.get("/api/v1/transactions", params, {"X-Tossinvest-Account": str(seq)})
    return body.get("result") or {}


async def trades(symbol: str, count: int = 50) -> list[dict]:
    """당일 최근 체결(최신부터, 최대 50). {price, volume, timestamp}. 사는/파는 쪽 표시는 없다 — 추정은 floor 가 한다."""
    body = await client.get("/api/v1/trades", {"symbol": symbol, "count": count})
    return body.get("result") or []


async def orderbook(symbol: str) -> dict:
    """호가 — {asks:[{price,volume}] 낮은 값부터, bids:[…] 높은 값부터, timestamp}."""
    body = await client.get("/api/v1/orderbook", {"symbol": symbol})
    return body.get("result") or {}


async def price_limits(symbol: str) -> dict:
    """당일 상·하한가. 미국처럼 제한이 없으면 둘 다 null."""
    body = await client.get("/api/v1/price-limits", {"symbol": symbol})
    return body.get("result") or {}


async def warnings(symbol: str) -> list[dict]:
    """매수 유의사항(투자경고·단기과열·정리매매…). 모르는 코드도 올 수 있다 — 받는 쪽이 그대로 둔다."""
    body = await client.get(f"/api/v1/stocks/{symbol}/warnings", {})
    return body.get("result") or []


# ── 사무동 게시판(`factory/board.py`) ──
async def investor_trading(symbol: str) -> list[dict]:
    """투자자별 매매(국내만, 최신 날짜부터). 오늘 줄은 장중 잠정이라 개인이 null 일 수 있다. 미국 종목은 400."""
    body = await client.get(f"/api/v1/stocks/{symbol}/investor-trading", {})
    return (body.get("result") or {}).get("records") or []


async def exchange_rate(base: str = "USD", quote: str = "KRW") -> dict:
    """환율 — {rate, midRate, rateChangeType(UP·DOWN·…), validFrom}. 두 통화를 다 줘야 한다(하나면 400)."""
    body = await client.get("/api/v1/exchange-rate", {"baseCurrency": base, "quoteCurrency": quote})
    return body.get("result") or {}


# ── 공장이 더 읽는 것(docs/FACTORY.md 22단계 — 사용자: "토스에 있는 기능을 다 들고 와서") — 여기는 전부 GET. 주문 생성·정정·취소는 아래 세 함수뿐이고 `factory/order.py` 만 부른다(27단계). ──
def _acct(seq: int) -> dict:
    return {"X-Tossinvest-Account": str(seq)}


async def orders(seq: int, status: str = "OPEN", frm: str | None = None, limit: int | None = None) -> list[dict]:
    """주문 목록. OPEN 은 대기 중 전부(PENDING·PARTIAL_FILLED·취소/정정 대기). 토스 앱에서 낸 지정가·시장가·장마감지정가만 보인다.
    CLOSED 는 끝난 주문(체결 완료·취소·거부·정정됨) — `frm`(주문일 KST) 부터 `limit` 건."""
    params: dict = {"status": status}
    if frm:
        params["from"] = frm
    if limit:
        params["limit"] = limit
    body = await client.get("/api/v1/orders", params, _acct(seq))
    return (body.get("result") or {}).get("orders") or []


async def conditional_orders(seq: int, status: str = "OPEN") -> list[dict]:
    """조건주문(감시 중·일시중지·주문 중). 토스 앱에서 건 것도 같이 온다. 100건까지(그 이상은 쪽을 넘겨야 한다)."""
    body = await client.get("/api/v1/conditional-orders", {"status": status, "limit": 100}, _acct(seq))
    return (body.get("result") or {}).get("conditionalOrders") or []


async def buying_power(seq: int, currency: str) -> float | None:
    """현금으로 살 수 있는 금액(미수 없이). KRW·USD 따로."""
    body = await client.get("/api/v1/buying-power", {"currency": currency}, _acct(seq))
    try:
        return float((body.get("result") or {}).get("cashBuyingPower"))
    except (TypeError, ValueError):
        return None


async def commissions(seq: int) -> list[dict]:
    """시장별 매매 수수료율 [{marketCountry, commissionRate(소수 비율), startDate, endDate}]."""
    body = await client.get("/api/v1/commissions", {}, _acct(seq))
    res = body.get("result")
    return res if isinstance(res, list) else []


async def sellable_quantity(seq: int, symbol: str) -> float | None:
    """그 종목을 지금 팔 수 있는 수량(매도 주문이 걸린 몫은 빠진다)."""
    body = await client.get("/api/v1/sellable-quantity", {"symbol": symbol}, _acct(seq))
    try:
        return float((body.get("result") or {}).get("sellableQuantity"))
    except (TypeError, ValueError):
        return None


# ── 주문 쓰기(27단계, 사용자 2026-12-15: "실제 주문 기능도 넣긴 해야") — `factory/order.py` 의 확인표를 거친 것만 여기로 온다. ──
async def create_order(seq: int, body: dict) -> dict:
    """주문 생성. `body` 에 `clientOrderId` 가 늘 실린다(멱등 키) — 그래서 끊겼을 때 다시 보내도 주문이 둘이 되지 않는다."""
    res = await client.send("/api/v1/orders", body, _acct(seq), retry_safe=bool(body.get("clientOrderId")))
    return res.get("result") or {}


async def modify_order(seq: int, order_id: str, body: dict) -> dict:
    res = await client.send(f"/api/v1/orders/{order_id}/modify", body, _acct(seq), retry_safe=False)
    return res.get("result") or {}


async def cancel_order(seq: int, order_id: str) -> dict:
    res = await client.send(f"/api/v1/orders/{order_id}/cancel", {}, _acct(seq), retry_safe=False)
    return res.get("result") or {}


# 조건주문(28단계) — 감시가에 닿으면 토스가 주문을 낸다. 수정은 토스가 취소 + 새로 만들기로 하므로 새 번호가 온다.
async def create_conditional(seq: int, body: dict) -> dict:
    res = await client.send("/api/v1/conditional-orders", body, _acct(seq), retry_safe=bool(body.get("clientOrderId")))
    return res.get("result") or {}


async def modify_conditional(seq: int, cond_id: str, body: dict) -> dict:
    res = await client.send(f"/api/v1/conditional-orders/{cond_id}/modify", body, _acct(seq), retry_safe=False)
    return res.get("result") or {}


async def cancel_conditional(seq: int, cond_id: str) -> dict:
    await client.send(f"/api/v1/conditional-orders/{cond_id}", None, _acct(seq), retry_safe=False, method="DELETE")
    return {"conditionalOrderId": cond_id}



async def _records(path: str, count: int) -> list[dict]:
    body = await client.get(path, {"count": count})
    return (body.get("result") or {}).get("records") or []


async def short_selling(symbol: str, count: int = 3) -> list[dict]:
    """공매도 일별(국내만, 최신부터) — 거래량·대금과 그날 전체 대비 비중. 확정치는 그날 저녁."""
    return await _records(f"/api/v1/stocks/{symbol}/short-selling", count)


async def program_trades(symbol: str, count: int = 3) -> list[dict]:
    """프로그램매매 일별(국내만, KRX만) — 차익·비차익 매수·매도·순매수 수량. 당일 줄은 장중 갱신."""
    return await _records(f"/api/v1/stocks/{symbol}/program-trades", count)


async def credit_trades(symbol: str, count: int = 3) -> list[dict]:
    """신용거래 일별(국내만, T+1) — 융자(빌려 산 것)·대주(빌려 판 것)의 신규·상환·잔고·잔고율."""
    return await _records(f"/api/v1/stocks/{symbol}/credit-trades", count)


async def securities_lending(symbol: str, count: int = 3) -> list[dict]:
    """대차거래 일별(국내만) — 기관끼리 주식을 빌려준 잔고. 확정치는 그날 저녁."""
    return await _records(f"/api/v1/stocks/{symbol}/securities-lending", count)


async def rankings(kind: str, country: str, duration: str = "realtime", count: int = 100, safe: bool = False) -> list[dict]:
    """주식 랭킹(100위까지) — kind: MARKET_TRADING_AMOUNT·MARKET_TRADING_VOLUME·TOP_GAINERS·TOP_LOSERS·TOSS_SECURITIES_*.
    TOP_GAINERS·TOP_LOSERS 는 realtime 을 안 받는다(1d 부터). `safe` = 투자 유의 종목 빼기."""
    params: dict = {"type": kind, "marketCountry": country, "duration": duration, "count": count}
    if safe:
        params["excludeInvestmentCaution"] = "true"
    body = await client.get("/api/v1/rankings", params)
    return (body.get("result") or {}).get("rankings") or []


async def rankings_at(kind: str, country: str, duration: str = "1d", count: int = 10, safe: bool = True) -> dict:
    """`rankings` 와 같되 {rankedAt, rankings} 를 그대로 — 게시판이 '오늘' 인지 날짜를 밝힌다."""
    params: dict = {"type": kind, "marketCountry": country, "duration": duration, "count": count}
    if safe:
        params["excludeInvestmentCaution"] = "true"
    body = await client.get("/api/v1/rankings", params)
    return body.get("result") or {}


async def investor_rankings(count: int = 5) -> dict:
    """국내 외국인·기관·개인 순매수·순매도 상위(거래액, 원). 외국인·기관은 장중 잠정, 개인은 장 끝난 뒤."""
    body = await client.get("/api/v1/rankings/investor-trading", {"count": count})
    return body.get("result") or {}


async def sector_rankings(kind: str, country: str, duration: str = "1d") -> list[dict]:
    """섹터 랭킹(대·중분류, 100위까지) — kind: TOP_GAINERS·MARKET_TRADING_AMOUNT. 등락률은 소수 비율."""
    body = await client.get("/api/v1/sectors/rankings", {"type": kind, "marketCountry": country, "duration": duration})
    return (body.get("result") or {}).get("rankings") or []


async def sectors() -> list[dict]:
    """토스 섹터 분류 전체 [{sectorId, name, depth(0 대·1 중·2 소), parentSectorId}] — 하루 한 번이면 된다(명세 권장)."""
    body = await client.get("/api/v1/sectors", {})
    return (body.get("result") or {}).get("sectors") or []


async def sector_stocks(sector_id: str, country: str) -> list[dict]:
    """섹터(하위 포함)에 속한 보통주 [{symbol, name, …}] — 시가총액 순. ETF 는 없다."""
    body = await client.get(f"/api/v1/sectors/{sector_id}/stocks", {"marketCountry": country})
    return (body.get("result") or {}).get("stocks") or []


async def indicator_investors(symbol: str, interval: str = "1d", count: int = 2) -> list[dict]:
    """코스피·코스닥 투자자별 매매대금(원) — 개인·외국인·기관·기타법인 매수·매도. 당일 줄은 장중 잠정."""
    body = await client.get(f"/api/v1/market-indicators/{symbol}/investor-trading", {"interval": interval, "count": count})
    return (body.get("result") or {}).get("records") or []


async def stock_row(symbol: str) -> dict | None:
    """종목 기본 정보 한 줄 원문(26단계 7차) — 영문명·유형·보통주·상장일·발행주식수·레버리지·NXT 등 반장 말 「종목」 칸."""
    body = await client.get("/api/v1/stocks", {"symbols": symbol})
    rows = body.get("result") or []
    return rows[0] if rows else None


async def sector_detail(sector_id: str, country: str) -> dict:
    """섹터 상세 — 한 줄 요약·기간별 등락률(1d·1w·1mo·3mo·6mo·1y)."""
    body = await client.get(f"/api/v1/sectors/{sector_id}", {"marketCountry": country})
    return body.get("result") or {}


async def sector_etfs(sector_id: str, country: str) -> list[dict]:
    """섹터 관련 ETF [{symbol, name}]."""
    body = await client.get(f"/api/v1/sectors/{sector_id}/etfs", {"marketCountry": country})
    return (body.get("result") or {}).get("etfs") or []


async def stock_info(symbols: list[str]) -> dict[str, dict]:
    """종목 → {market, name, securityType, 상장 상태}. 종목 기본 정보 API(`/api/v1/stocks`) 200건씩.
    market 은 상장 시장(KOSPI·KOSDAQ·NASDAQ·NYSE·AMEX…), name 은 토스가 쓰는 한글 이름 그대로."""
    out: dict[str, dict] = {}
    for i in range(0, len(symbols), 200):
        body = await client.get("/api/v1/stocks", {"symbols": ",".join(symbols[i:i + 200])})
        for row in body.get("result") or []:
            if row.get("symbol"):
                kr = row.get("koreanMarketDetail") or {}
                out[str(row["symbol"])] = {"market": str(row.get("market") or ""), "name": row.get("name") or None,
                                           # 종목 유형(주식·ETF·ETN·리츠…) — 국내 호가 단위가 이걸로 갈린다(`factory/order.tick_of`)
                                           "securityType": row.get("securityType") or None,
                                           # 상장 상태(24단계) — ACTIVE·SCHEDULED·DELISTED, 국내는 거래정지·정리매매까지
                                           "status": row.get("status") or None, "delistDate": row.get("delistDate"),
                                           "suspended": bool(kr.get("krxTradingSuspended")), "liquidation": bool(kr.get("liquidationTrading"))}
    return out


def _to_ms(stamp: str) -> int:
    """ISO 8601(오프셋 포함) → UTC epoch ms."""
    return int(pd.Timestamp(stamp).tz_convert("UTC").timestamp() * 1000)


def _local_day_ms(ts_ms: int, tz: str) -> int:
    """그 시각이 속한 **현지 달력 날짜**를 UTC 자정으로. 일봉 라벨을 여기서 정한다."""
    local = pd.Timestamp(ts_ms, unit="ms", tz="UTC").tz_convert(tz)
    return int(pd.Timestamp(local.date(), tz="UTC").timestamp() * 1000)


class TossProvider(Provider):
    """국내·미국을 각각 하나씩 등록한다.

    사건의 범위(`market:kr` / `market:us`)가 갈려야 이벤트 스터디가 섞이지 않는다.
    """

    def __init__(self, info: ProviderInfo, stream_type: str) -> None:
        self.info = info
        self._stream_type = stream_type      # trade:kr | trade:us
        self._tz = MARKET_TZ[info.market]
        # 토큰은 모듈 전역 `client` 가 공유하지만 목록은 시장마다 다르다 —
        # 국내와 미국을 같은 캐시에 넣으면 서로를 덮는다.
        self._catalog = SymbolCatalog()

    @property
    def available(self) -> bool:
        return client.configured

    @property
    def unavailable_reason(self) -> str:
        return "" if self.available else "TOSS_CLIENT_ID / TOSS_CLIENT_SECRET 이 비어 있어요 (.env 참고)"

    def _native(self, timeframe: str) -> str:
        if timeframe in NATIVE:
            return NATIVE[timeframe]
        if timeframe in DERIVED:
            return NATIVE[DERIVED[timeframe]]
        raise ProviderError(
            f"토스는 {timeframe} 봉을 주지 않아요 (1m·1d·1w 만) — "
            "그 사이 봉은 야후 쪽이 나아요"
        )

    async def history(self, symbol: str, timeframe: str, limit: int = 500) -> pd.DataFrame:
        interval = self._native(timeframe)
        # 주봉은 일봉을 접어 만든다. 접을 만큼 넉넉히 받는다.
        native_limit = limit * 7 if timeframe in DERIVED else limit
        step = to_ms("1d" if interval == "1d" else "1m")
        now = int(time.time() * 1000)

        rows: list[dict] = []
        before: str | None = None
        for _ in range(MAX_PAGES):
            params = {
                "symbol": symbol,
                "interval": interval,
                "count": min(MAX_PER_CALL, native_limit - len(rows)),
                "adjusted": "true",
            }
            if before:
                params["before"] = before
            body = await client.get("/api/v1/candles", params)
            result = body.get("result") or {}
            page = result.get("candles") or []
            if not page:
                break
            # 응답은 최신부터 온다. 앞에 붙여 시간순으로 쌓는다.
            daily = interval == "1d"
            rows = [self._row(c, timeframe, now, self._tz if daily else None,
                              self.info.market) for c in page] + rows
            before = result.get("nextBefore")
            if not before or len(rows) >= native_limit:
                break
            await asyncio.sleep(PAGE_PAUSE)

        if not rows:
            raise SymbolNotFound(f"토스에 '{symbol}' 캔들이 없어요 — 종목 코드를 확인해 주세요")
        frame = to_frame(rows)
        if timeframe in DERIVED:
            frame = resample(frame, timeframe)
        return frame.tail(limit).reset_index(drop=True)

    @staticmethod
    def _row(candle: dict, timeframe: str, now: int, tz: str | None = None,
             market: str = "") -> dict:
        # 가격이 문자열로 온다(소수 손실을 막으려는 것). float 로 바꾸는 건 여기 한 번뿐이다.
        ts = _to_ms(candle["timestamp"])
        if tz is not None:
            # 일봉은 **현지 달력의 그날**을 UTC 자정으로 표시한다. 야후도 결과적으로
            # 그렇게 들어오고, 화면에 찍히는 날짜가 사람이 읽는 그 날짜가 된다.
            ts = _local_day_ms(ts, tz)
        return {
            "ts": ts,
            "open": float(candle["openPrice"]),
            "high": float(candle["highPrice"]),
            "low": float(candle["lowPrice"]),
            "close": float(candle["closePrice"]),
            "volume": float(candle.get("volume") or 0.0),
            "closed": bar_closed(ts, timeframe, now, market),
        }

    async def stream(self, symbol: str, timeframe: str) -> AsyncIterator[Candle]:
        import websockets

        self._native(timeframe)                 # 지원 여부를 먼저 거절한다
        if virtual():
            raise ProviderUnavailable("가상 토스는 실시간 시세를 주지 않아요 — 시세는 가상 토스의 손잡이로만 움직여요")
        access = await client.token()
        aggregator = CandleAggregator(timeframe)
        # 구독은 **선언형 전체 교체**다. 배열 하나가 곧 지금의 구독 전부고,
        # subscribe/unsubscribe 액션이 따로 없다.
        declare = json.dumps([{"type": self._stream_type, "codes": [symbol]}])

        async with websockets.connect(
            WS, additional_headers={"Authorization": f"Bearer {access}"},
            ping_interval=20, close_timeout=5,
        ) as socket:
            await socket.send(declare)
            async for raw in socket:
                text = raw.decode() if isinstance(raw, bytes) else raw
                try:
                    payload = json.loads(text)
                except ValueError:
                    continue
                if payload.get("type") != "message":
                    continue                     # ack·에러·pong 프레임
                data = payload.get("data") or {}
                if not data.get("timestamp"):
                    continue
                for candle in aggregator.add(
                    _to_ms(data["timestamp"]),
                    float(data["price"]),
                    float(data.get("volume") or 0.0),
                ):
                    yield candle

    async def catalog(self) -> list[dict]:
        """이 시장의 상장 종목 전부. 코스피만 2,479건이다.

        **응답 모양에 주의.** 실제 토스는 `{"result": [ ... ]}` 로 리스트를 준다.
        예전 코드가 `result["stocks"]` 를 찾아서 `list.get` 으로 늘 터졌다 —
        그래서 토스 종목 검색이 지금까지 한 번도 동작한 적이 없다.
        두 모양을 다 받는다. 스펙이 바뀌어도 조용히 죽지 않게.
        """
        async def build() -> list[dict]:
            found: list[dict] = []
            failures: list[str] = []
            for market in self._markets():
                try:
                    body = await client.get("/api/v1/stocks/all",
                                            {"market": market, "status": "ACTIVE"})
                except ProviderError as exc:
                    failures.append(f"{market}: {exc}")
                    continue
                result = body.get("result")
                rows = result if isinstance(result, list) else (result or {}).get("stocks") or []
                for row in rows:
                    symbol = str(row.get("symbol", ""))
                    if not symbol:
                        continue
                    name = str(row.get("name") or row.get("koreanName") or symbol)
                    found.append(base.item(symbol, name, market,
                                           str(row.get("securityType", ""))))
                    found[-1]["common"] = row.get("isCommonShare") is not False   # 보통주 여부(토스) — 우선주는 보통주 뒤로
            if not found:
                raise ProviderError("토스 종목 목록을 못 받았어요: " + " / ".join(failures))
            # 보통주를 ETF·리츠 앞에 둔다. "삼성"을 치면 삼성전자보다
            # `RISE 삼성전자SK하이닉스채권혼합50` 같은 상품이 먼저 나온다.
            found.sort(key=lambda x: (x["kind"] != "STOCK", not x.get("common", True)))
            out = base.prefer(found, self.info.default_symbols)
            return base.Partial(out) if failures else out

        items, _ = await self._catalog.get(build)
        return items

    def _markets(self) -> tuple[str, ...]:
        return (("KOSPI", "KOSDAQ") if self.info.market == "kr"
                else ("NASDAQ", "NYSE", "AMEX"))


register(TossProvider(
    ProviderInfo(
        key="toss_kr",
        name="국내주식 (토스증권)",
        market="kr",
        timeframes=("1m", "1d", "1w"),
        requires_key=True,
        note="토스증권 계좌 + Open API 키. 실시간 체결과 과거 캔들을 모두 줘요",
        default_symbols=("005930", "000660", "035720", "005380"),
        lists_symbols=True,
    ),
    stream_type="trade:kr",
))

register(TossProvider(
    ProviderInfo(
        key="toss_us",
        name="미국주식 (토스증권)",
        market="us",
        timeframes=("1m", "1d", "1w"),
        requires_key=True,
        note="같은 키로 미국주식까지. Finnhub 처럼 과거 캔들이 막혀 있지 않아요",
        default_symbols=("AAPL", "MSFT", "NVDA", "TSLA"),
        lists_symbols=True,
    ),
    stream_type="trade:us",
))
