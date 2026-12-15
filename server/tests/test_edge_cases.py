"""다른 사람의 계좌에서 나오는 예외 경우(docs/EDGE-CASES.md) — 한 사람 계좌로는 안 보이던 것들."""
from marketlens.factory.account import income_of, overview_of, pick_account, relink
from marketlens.factory.stockinfo import is_kr_symbol


def test_kr_symbols_with_letters_are_domestic():
    for s in ("005930", "0126Z0", "0015G0", "00680K", "0130H0"):
        assert is_kr_symbol(s), s
    for s in ("AAPL", "TIOG", "BRK.B", "SELXF", "QQQM", ""):
        assert not is_kr_symbol(s), s


def test_pick_account_skips_non_brokerage_and_honours_choice():
    accs = [{"accountSeq": 7, "accountType": "PENSION_SAVINGS"}, {"accountSeq": 3, "accountType": "BROKERAGE"},
            {"accountSeq": 9, "accountType": "BROKERAGE"}]
    assert pick_account(accs)["accountSeq"] == 3
    assert pick_account(accs, "9")["accountSeq"] == 9
    assert pick_account(accs, "7")["accountSeq"] == 3          # 연금저축은 고를 수 없다
    assert pick_account([{"accountSeq": 1}])["accountSeq"] == 1  # 유형이 비면 종합매매로
    assert pick_account([{"accountSeq": 1, "accountType": "OVERSEAS_DERIVATIVES"}]) is None


def tx(kind, sym, qty, price, day, cur="USD", **kw):
    return {"transactionType": kind, "symbol": sym, "quantity": str(qty), "filledPrice": str(price), "currency": cur,
            "settlementDate": day, "transactionTime": f"{day}T10:00:00+09:00", "commission": "0", "tax": "0", **kw}


def test_options_are_left_out_of_realized_and_said_so():
    rows = [tx("BUY", "AAPL261218C00150000", 1, 2.0, "2026-03-01", assetClass="OPTION"),
            tx("SELL", "AAPL261218C00150000", 1, 3.0, "2026-04-01", assetClass="OPTION"),
            tx("BUY", "AAPL", 2, 100, "2026-03-01", assetClass="STOCK"), tx("SELL", "AAPL", 1, 110, "2026-04-01", assetClass="STOCK")]
    inc = income_of(rows, 2026, 12)
    assert inc["realized"] == {"USD": 10.0} and inc["skipped"] == ["option"]


def test_relink_joins_old_ticker_by_isin():
    rows = [tx("BUY", "SELX", 10, 1.0, "2026-01-05", isinCode="US123"), tx("SELL", "SELXF", 4, 0.2, "2026-07-01", isinCode="US123")]
    out = relink(rows)
    assert [r["symbol"] for r in out] == ["SELXF", "SELXF"] and out[0]["formerSymbol"] == "SELX"
    assert rows[0]["symbol"] == "SELX"                         # 원본은 그대로
    inc = income_of(out, 2026, 12)
    assert inc["realized"]["USD"] == round((0.2 - 1.0) * 4, 4) and not inc["partial"]


def test_unknown_market_country_is_left_out_not_drawn_as_korea():
    h = {"items": [{"symbol": "7203", "marketCountry": "JP", "currency": "JPY", "quantity": "1"},
                   {"symbol": "AAPL", "marketCountry": "US", "currency": "USD", "quantity": "1"}]}
    o = overview_of(h)
    assert [i["symbol"] for i in o["items"]] == ["AAPL"] and o["unknownMarkets"] == ["JP"]
