"""내 실제 계좌 → 공장(`factory/account.py`). 픽스처는 토스 스펙(HoldingsOverview·Transaction) 모양 그대로."""
from __future__ import annotations

import asyncio

from marketlens.factory import account
from marketlens.providers import toss

HOLD = {
    "totalPurchaseAmount": {"krw": "551000", "usd": "6061.42"},
    "marketValue": {"amount": {"krw": "451600", "usd": "133.51"}, "amountAfterCost": {"krw": "450000", "usd": "133.0"}},
    "profitLoss": {"amount": {"krw": "-99400", "usd": "-5927.91"}, "amountAfterCost": {"krw": "-1", "usd": "-1"},
                   "rate": "-0.9277", "rateAfterCost": "-0.928"},
    "dailyProfitLoss": {"amount": {"krw": "1200", "usd": "-3.5"}, "rate": "0.0012"},
    "items": [
        {"symbol": "AAPL", "name": "애플", "marketCountry": "US", "currency": "USD", "quantity": "0.5", "lastPrice": "200",
         "averagePurchasePrice": "180", "marketValue": {"purchaseAmount": "90", "amount": "100", "amountAfterCost": "99"},
         "profitLoss": {"amount": "10", "amountAfterCost": "9", "rate": "0.1111", "rateAfterCost": "0.1"},
         "dailyProfitLoss": {"amount": "1", "rate": "0.01"}, "cost": {"commission": "0.1", "tax": None}},
        {"symbol": "005930", "name": "삼성전자", "marketCountry": "KR", "currency": "KRW", "quantity": "3", "lastPrice": "150000",
         "averagePurchasePrice": "183666", "marketValue": {"purchaseAmount": "551000", "amount": "451600", "amountAfterCost": "450000"},
         "profitLoss": {"amount": "-99400", "amountAfterCost": "-100450", "rate": "-0.1804", "rateAfterCost": "-0.18"},
         "dailyProfitLoss": {"amount": "1200", "rate": "0.0027"}, "cost": {"commission": "50", "tax": "1000"}},
    ],
}


def tx(kind, day, sym=None, qty=None, price=None, cur="KRW", net=None, amount=None, tax="0", fee="0", cancel=False):
    return {"transactionType": kind, "marketCountry": "KR" if cur == "KRW" else "US", "currency": cur, "symbol": sym,
            "quantity": None if qty is None else str(qty), "filledPrice": None if price is None else str(price),
            "amount": amount, "commission": fee, "tax": tax, "netAmount": net, "settlementDate": day, "settled": True,
            "transactionTime": f"{day}T10:00:00+09:00", "isCancellation": cancel}


def test_overview_splits_markets_and_keeps_toss_rates():
    v = account.overview_of(HOLD)
    kr = {k: v["markets"]["kr"][k] for k in ("currency", "invested", "value", "pnl", "pnlRate", "daily")}
    assert kr == {"currency": "KRW", "invested": 551000.0, "value": 451600.0, "pnl": -99400.0, "pnlRate": -99400 / 551000, "daily": 1200.0}
    assert {"valueAfter", "pnlAfter", "pnlRateAfter"} <= set(v["markets"]["kr"])   # 세금·수수료 공제 후(토스 amountAfterCost)
    assert v["markets"]["us"]["currency"] == "USD" and v["markets"]["us"]["pnl"] == -5927.91
    assert v["all"]["pnlRate"] == -0.9277 and v["all"]["dailyRate"] == 0.0012
    # 국내 먼저, 그 안에서는 평가액 큰 순
    assert [i["symbol"] for i in v["items"]] == ["005930", "AAPL"]
    s = v["items"][0]
    assert s["provider"] == "toss_kr" and s["quantity"] == 3 and s["pnlRate"] == -0.1804 and s["market"] == "kr"
    assert v["items"][1]["provider"] == "toss_us"


def test_overview_without_us_holdings_has_no_us_board():
    h = {**HOLD, "totalPurchaseAmount": {"krw": "1", "usd": None},
         "marketValue": {"amount": {"krw": "1", "usd": None}}, "items": []}
    assert set(account.overview_of(h)["markets"]) == {"kr"}


def test_income_moving_average_dividends_and_cancellations():
    txs = [
        tx("BUY", "2025-11-03", "005930", 2, 100),
        tx("BUY", "2026-02-03", "005930", 2, 200),          # 평균 150
        tx("SELL", "2026-03-03", "005930", 1, 210, fee="1", tax="2"),   # (210−150)×1 − 3 = 57
        tx("SELL", "2026-03-04", "005930", 1, 999, cancel=True),        # 취소 — 건너뛴다
        tx("SELL", "2025-12-30", "AAPL", 1, 5, cur="USD"),             # 작년 + 산 기록 없음 → 어림 표시만
        tx("DIVIDEND", "2026-12-05", "AAPL", cur="USD", net="0.85"),
        tx("DIVIDEND", "2026-04-05", "005930", amount="1000", tax="154"),
        tx("DIVIDEND", "2025-12-05", "005930", net="500"),            # 작년
    ]
    inc = account.income_of(list(reversed(txs)), 2026, 12)
    assert inc["realized"] == {"KRW": 57.0}
    assert inc["dividends"] == {"USD": 0.85, "KRW": 846.0}
    assert inc["monthDividends"] == {"USD": 0.85}
    assert inc["partial"] == ["USD"]


def test_transfer_in_marks_partial():
    txs = [tx("SECURITIES_TRANSFER_IN", "2026-01-02", "005930", 5), tx("SELL", "2026-02-02", "005930", 1, 100)]
    inc = account.income_of(txs, 2026, 2)
    assert inc["partial"] == ["KRW"]


def test_unknown_cost_is_never_counted_as_zero():
    """산 값을 모르는 몫(옮겨 온 주식·내역 밖에서 산 것)을 단가 0 으로 치면 판 돈 전체가 수익이 된다(29단계, 가상 토스로 잡음)."""
    only_sell = account.income_of([tx("SELL", "2026-03-03", "AAPL", 10, 178.5, cur="USD")], 2026, 12)
    assert only_sell["realized"] == {} and only_sell["partial"] == ["USD"]          # 판 돈 $1,785 를 수익이라 하지 않는다
    mixed = [tx("SECURITIES_TRANSFER_IN", "2026-01-02", "005930", 5), tx("BUY", "2026-01-03", "005930", 5, 100),
             tx("SELL", "2026-02-02", "005930", 2, 150)]
    inc = account.income_of(mixed, 2026, 2)
    assert inc["realized"] == {"KRW": 50.0} and inc["partial"] == ["KRW"]           # 아는 몫(절반 = 1주)만 (150 − 100) × 1


def test_view_hides_raw_errors_and_account_numbers(monkeypatch):
    monkeypatch.setenv("TOSS_CLIENT_ID", "x")
    monkeypatch.setenv("TOSS_CLIENT_SECRET", "y")
    from marketlens.factory import floor
    floor._cache.clear()

    async def boom():
        raise RuntimeError("토스 조회 실패 (500) token=SECRET accountNo=123-45")
    monkeypatch.setattr(toss, "accounts", boom)
    out = asyncio.run(account.view())
    assert out["available"] is False and "SECRET" not in out["reason"] and "123" not in out["reason"]

    async def accs():
        return [{"accountNo": "123-45-678", "accountSeq": 7, "accountType": "BROKERAGE"}]

    async def hold(seq):
        assert seq == 7
        return HOLD

    async def txs(seq, types="", frm=None, cursor=None):
        return {"transactions": [tx("DIVIDEND", "2026-12-01", "005930", net="10")], "nextCursor": None, "hasNext": False}
    floor._cache.clear()
    monkeypatch.setattr(toss, "accounts", accs)
    monkeypatch.setattr(toss, "holdings", hold)
    monkeypatch.setattr(toss, "transactions", txs)
    out = asyncio.run(account.view())
    assert out["available"] and len(out["items"]) == 2 and out["income"]["truncated"] is False
    assert "123-45-678" not in str(out) and "accountSeq" not in str(out)


def test_view_says_what_went_wrong_and_what_to_do(monkeypatch):
    """지시 17-5: 열쇠가 틀리면 출입증에서 키·IP 를, 토스가 늦으면 늦다고 — 「잠시 뒤 다시」 한마디로 뭉개지 않는다."""
    monkeypatch.setenv("TOSS_CLIENT_ID", "x")
    monkeypatch.setenv("TOSS_CLIENT_SECRET", "y")
    from marketlens.factory import floor
    from marketlens.providers.base import ProviderUnavailable

    async def bad_key():
        raise ProviderUnavailable("토스 인증에 실패했어요 — API 키와, 토스에 등록한 이 PC 의 IP 를 공장 화면의 「토스 연결」에서 확인해 주세요")

    async def slow():
        raise TimeoutError()
    for fake, want in ((bad_key, "「토스 연결」"), (slow, "토스 응답이 늦어요")):
        floor._cache.clear()
        monkeypatch.setattr(toss, "accounts", fake)
        out = asyncio.run(account.view())
        assert out["available"] is False and want in out["reason"], out


def test_view_without_keys(monkeypatch):
    monkeypatch.delenv("TOSS_CLIENT_ID", raising=False)
    monkeypatch.delenv("TOSS_CLIENT_SECRET", raising=False)
    out = asyncio.run(account.view())
    assert out == {"available": False, "reason": "토스 API 키가 없어 계좌를 연결하지 못했어요 — 공장 화면의 「토스 연결」에서 넣어 주세요.", "setup": "keys"}   # 화면이 첫 연결 안내를 띄우는 신호


def test_activity_counts_recent_trades_and_this_years_dividends_per_symbol():
    import datetime as dt
    from marketlens.factory.account import activity_of
    now = dt.datetime(2026, 12, 14, 12)
    txs = [
        {"transactionType": "BUY", "symbol": "AAPL", "quantity": "3", "transactionTime": "2026-12-01T10:00:00"},
        {"transactionType": "BUY", "symbol": "AAPL", "quantity": "5", "transactionTime": "2026-10-01T10:00:00"},   # 30일 밖
        {"transactionType": "SELL", "symbol": "AAPL", "quantity": "1", "transactionTime": "2026-12-10T10:00:00"},
        {"transactionType": "SELL", "symbol": "AAPL", "quantity": "9", "transactionTime": "2026-12-11T10:00:00", "isCancellation": True},
        {"transactionType": "DIVIDEND", "symbol": "030200", "currency": "KRW", "netAmount": "1660", "settlementDate": "2026-05-20"},
        {"transactionType": "DIVIDEND", "symbol": "030200", "currency": "KRW", "netAmount": "999", "settlementDate": "2025-11-20"},  # 작년
        {"transactionType": "DEPOSIT", "amount": "100000", "transactionTime": "2026-12-12T10:00:00"},
    ]
    a = activity_of(txs, now)
    assert a["AAPL"] == {"bought": 3.0, "sold": 1.0, "lastTrade": "2026-12-10", "dividends": {}}
    assert a["030200"]["dividends"] == {"KRW": 1660.0} and a["030200"]["bought"] == 0
    assert set(a) == {"AAPL", "030200"}


def test_view_keeps_last_history_while_rereading(monkeypatch):
    """거래내역 묵힘이 끝나 다시 읽는 동안에도 지난 배당·실현을 낸다 — 버리면 10분마다 「읽는 중」으로 사라진다. 처음만 incomeLoading."""
    monkeypatch.setenv("TOSS_CLIENT_ID", "x")
    monkeypatch.setenv("TOSS_CLIENT_SECRET", "y")
    from marketlens.factory import desk, floor
    floor._cache.clear()
    monkeypatch.setattr(account, "FIRST_WAIT", 0.05)

    async def accs():
        return [{"accountNo": "1", "accountSeq": 7, "accountType": "BROKERAGE"}]

    async def hold(seq):
        return HOLD

    async def slow(seq, types="", frm=None, cursor=None):
        await asyncio.sleep(1.0)
        return {"transactions": [], "nextCursor": None, "hasNext": False}

    async def papers(seq):
        return {}
    monkeypatch.setattr(toss, "accounts", accs)
    monkeypatch.setattr(toss, "holdings", hold)
    monkeypatch.setattr(toss, "transactions", slow)
    monkeypatch.setattr(desk, "view", papers)
    first = asyncio.run(account.view())
    assert first["income"] is None and first["incomeLoading"] is True
    # 지난 내역이 묵혀 있지만 낡았다(시각 0) — 다시 읽는 중에도 그걸 낸다
    floor._cache[("account-tx", "7")] = (0.0, ([tx("DIVIDEND", "2026-12-01", "005930", net="10")], False))
    again = asyncio.run(account.view())
    assert again["income"] is not None and "incomeLoading" not in again
