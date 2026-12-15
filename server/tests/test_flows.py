import datetime as dt

from marketlens.factory.account import flows_of

NOW = dt.datetime(2026, 12, 15, 9, 0, tzinfo=dt.timezone(dt.timedelta(hours=9)))


def tx(kind, amount, cur="KRW", settled=True, day="2026-12-10", **kw):
    return {"transactionType": kind, "netAmount": str(amount), "currency": cur, "settled": settled,
            "settlementDate": day, "transactionTime": f"{day}T10:00:00+09:00" if settled else None, **kw}


def test_unsettled_trades_come_first_and_alone():
    f = flows_of([tx("BUY", 300000, settled=False, day="2026-12-17", symbol="005380", quantity="10"),
                  tx("DEPOSIT", 500000)], NOW)
    assert f["unsettled"] == [{"side": "buy", "symbol": "005380", "quantity": 10.0, "amount": 300000.0,
                               "currency": "KRW", "date": "2026-12-17"}]
    assert f["recent"]["KRW"]["deposit"] == 500000
    assert [e["kind"] for e in f["last"]] == ["deposit"] and f["last"][0]["dir"] == 1


def test_directions_exchange_fee_and_cancellation():
    f = flows_of([tx("EXCHANGE_OUT", 140000), tx("EXCHANGE_IN", 100, cur="USD"), tx("FEE", 1, cur="USD"),
                  tx("DEPOSIT", 5000, isCancellation=True), tx("SECURITIES_TRANSFER_IN", 0, symbol="AAPL", quantity="1")], NOW)
    dirs = {e["kind"]: e["dir"] for e in f["last"]}
    assert dirs == {"exchange_out": -1, "exchange_in": 1, "fee": -1, "deposit": -1, "securities_transfer_in": 1}
    assert f["recent"]["KRW"]["deposit"] == -5000 and f["recent"]["USD"]["exchangeIn"] == 100


def test_old_rows_kept_in_last_but_not_recent():
    f = flows_of([tx("INTEREST", 120, day="2026-10-01")], NOW)
    assert f["recent"] == {} and f["last"][0]["kind"] == "interest"


def test_standing_of_listing_states():
    from marketlens.factory.stockinfo import standing_of
    assert standing_of({"status": "ACTIVE", "suspended": False, "liquidation": False}) is None
    assert standing_of({"status": "ACTIVE", "suspended": True})["kind"] == "suspended"
    assert standing_of({"status": "ACTIVE", "liquidation": True, "delistDate": "2026-12-20"}) == {"kind": "liquidation", "delistDate": "2026-12-20"}
    assert standing_of({"status": "DELISTED", "delistDate": "2026-11-01"})["kind"] == "delisted"
    assert standing_of(None) is None


def test_standing_of_otc_even_when_active():
    """상장폐지 뒤 장외로 옮겨 거래되는 종목은 토스에서 ACTIVE + US_ETC 로 온다(장외 종목)."""
    from marketlens.factory.stockinfo import standing_of
    assert standing_of({"market": "US_ETC", "status": "ACTIVE", "suspended": False})["kind"] == "otc"
    assert standing_of({"market": "NASDAQ", "status": "ACTIVE"}) is None
    assert standing_of({"market": "US_ETC", "status": "DELISTED"})["kind"] == "delisted"
