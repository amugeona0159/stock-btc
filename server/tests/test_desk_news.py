"""22단계 — 계좌 서류철(`factory/desk.py`)과 시장 소식(`factory/news.py`)의 해석. 토스 명세의 예시 모양 그대로 넣는다."""
from __future__ import annotations

import asyncio

from marketlens.factory import desk, news


def test_orders_keep_side_kind_and_what_is_left():
    rows = [
        {"orderId": "secret-1", "symbol": "AAPL", "side": "SELL", "orderType": "LIMIT", "timeInForce": "DAY", "status": "PARTIAL_FILLED",
         "price": "185.5", "quantity": "5", "orderAmount": None, "currency": "USD", "orderedAt": "2026-03-29T10:00:00+09:00",
         "execution": {"filledQuantity": "2"}},
        {"orderId": "secret-2", "symbol": "005930", "side": "BUY", "orderType": "LIMIT", "timeInForce": "CLS", "status": "PENDING",
         "price": "70000", "quantity": "10", "orderAmount": None, "currency": "KRW", "orderedAt": "2026-03-29T09:30:00+09:00",
         "execution": {"filledQuantity": "0"}},
    ]
    out = desk.orders_of(rows)
    assert [o["symbol"] for o in out] == ["005930", "AAPL"]          # 낸 순서
    assert out[0]["side"] == "buy" and out[0]["kind"] == "loc" and out[0]["quantity"] == 10 and out[0]["filled"] == 0
    assert out[1]["side"] == "sell" and out[1]["filled"] == 2 and out[1]["price"] == 185.5
    assert all("orderId" not in o and "secret" not in str(o) for o in out)   # 주문 번호는 화면에 안 간다


def test_conditional_legs_and_fees():
    rows = [{"conditionalOrderId": "c1", "type": "OCO", "status": "WATCHING", "symbol": "000660", "market": "KR", "quantity": "4",
             "orderType": "LIMIT", "expireDate": "2027-03-31",
             "first": {"type": "STOP", "status": "WATCHING", "orderSide": "SELL", "triggerPrice": "160000", "orderPrice": "159000"},
             "second": {"type": "PROFIT_RATE", "status": "WATCHING", "orderSide": "SELL", "triggerPrice": None, "targetProfitRate": "10.5"}}]
    c = desk.conditional_of(rows)[0]
    assert c["market"] == "kr" and c["type"] == "OCO" and len(c["legs"]) == 2 and "conditionalOrderId" not in c
    assert c["legs"][0] == {"kind": "price", "side": "sell", "trigger": 160000.0, "rate": None, "price": 159000.0, "status": "WATCHING"}
    assert c["legs"][1]["kind"] == "rate" and c["legs"][1]["rate"] == 10.5
    assert desk.fees_of([{"marketCountry": "KR", "commissionRate": "0.00015"}, {"marketCountry": "US", "commissionRate": "0.001"},
                         {"marketCountry": "KR", "commissionRate": "0.0009"}]) == {"kr": 0.00015, "us": 0.001, "period": {"kr": [None, None], "us": [None, None]}}


def test_desk_view_fails_one_box_at_a_time(monkeypatch):
    """한 칸이 실패해도 다른 칸은 나간다 — 원문 오류는 어디에도 안 실린다."""
    from marketlens.providers import toss

    async def boom(*a, **k):
        raise RuntimeError("401 accountNo=123-45 token=xyz")

    async def cash(seq, cur):
        return 5000000.0 if cur == "KRW" else 12.5

    async def none(*a, **k):
        return []
    monkeypatch.setattr(toss, "orders", boom)
    monkeypatch.setattr(toss, "conditional_orders", none)
    monkeypatch.setattr(toss, "buying_power", cash)
    monkeypatch.setattr(toss, "commissions", boom)
    desk._cached.__globals__["_cache"].clear()
    out = asyncio.run(desk.view(999))
    assert out["orders"] is None and out["fees"] is None
    assert out["conditional"] == [] and out["cash"] == {"KRW": 5000000.0, "USD": 12.5}
    assert "accountNo" not in str(out) and "token" not in str(out)


def test_market_news_shapes():
    assert news.ranks_of([{"rank": 1, "symbol": "005930"}, {"rank": 2, "symbol": "000660"}, {"rank": None, "symbol": "X"}]) == {"005930": 1, "000660": 2}
    assert news.sectors_of([{"name": f"s{k}", "changeRate": str(0.01 * (9 - k))} for k in range(8)]) == [
        {"name": f"s{k}", "change": 0.01 * (9 - k)} for k in range(5)]
    inv = news.investors_of([{"date": "2026-12-14", "updatedAt": "t", "foreigner": {"buyAmount": "100", "sellAmount": "250"},
                              "institution": {"buyAmount": "80", "sellAmount": "20"}, "individual": None}])
    assert inv == {"date": "2026-12-14", "at": "t", "foreigner": -150.0, "institution": 60.0, "individual": None, "otherCorporation": None, "breakdown": None}


def test_stock_trends_take_the_latest_filled_row():
    assert news.short_of([{"date": "d2", "shortSellingVolumeRate": None}, {"date": "d1", "shortSellingVolumeRate": "0.0123", "shortSellingVolume": "10"}]) == \
        {"date": "d1", "rate": 0.0123, "volume": 10.0}
    assert news.program_of([{"date": "d", "arbitrage": {"netBuyVolume": "-5"}, "nonArbitrage": {"netBuyVolume": "30"}}]) == {"date": "d", "net": 25.0}
    assert news.credit_of([{"date": "d", "marginLoan": None}, {"date": "e", "marginLoan": {"balanceRate": "0.0042", "balanceQuantity": "7"}}]) == \
        {"date": "e", "rate": 0.0042, "balance": 7.0}
    assert news.lending_of([{"date": "d", "balanceQuantity": "1000", "balanceAmount": "5"}]) == {"date": "d", "balance": 1000.0, "amount": 5.0}


def test_no_order_writing_calls_exist():
    """주문 생성·정정·취소를 부르는 코드가 없다(사용자: "읽기부터, 주문은 나중에")."""
    from pathlib import Path
    src = Path(desk.__file__).parents[1]
    for f in list(src.glob("providers/toss.py")) + list(src.glob("factory/*.py")):
        if f.name == "toss_map.py":   # 대응표 — 토스 기능 이름을 적은 표일 뿐 부르지 않는다(보류 표시)
            continue
        text = f.read_text(encoding="utf-8")
        assert "client.post" not in text and "/modify" not in text and "/cancel" not in text, f


def test_market_board_movers_and_net_buys():
    """23단계 오늘 시장 게시판 — 급등·급락은 price.changeRate(소수 비율), 외국인 순매수는 rankedAt 이 있어야."""
    rows = [{"rank": 1, "symbol": "A", "price": {"changeRate": "0.2998"}}, {"rank": 2, "symbol": "B", "price": {"changeRate": None}},
            {"rank": 3, "symbol": "C", "price": {"changeRate": "0.21"}}, {"rank": 4, "symbol": "D", "price": {"changeRate": "0.2"}},
            {"rank": 5, "symbol": "E", "price": {"changeRate": "0.1"}}]
    sc = lambda rows: [{k: r[k] for k in ("symbol", "change")} for r in rows]   # 거래량·거래대금·기준가(26단계 7차)는 따로 본다
    assert sc(news.movers_of(rows, n=3)) == [{"symbol": "A", "change": 0.2998}, {"symbol": "C", "change": 0.21}, {"symbol": "D", "change": 0.2}]
    # 방향이 틀린 줄(장 직후 섞여 오는 것)과 0 은 뺀다
    mixed = [{"symbol": "U", "price": {"changeRate": "-0.037"}}, {"symbol": "Z", "price": {"changeRate": "0"}}, {"symbol": "V", "price": {"changeRate": "0.05"}}]
    assert sc(news.movers_of(mixed)) == [{"symbol": "V", "change": 0.05}]
    assert sc(news.movers_of(mixed, sign=-1)) == [{"symbol": "U", "change": -0.037}]
    body = {"foreigner": {"rankedAt": "2026-12-15T10:00:00+09:00", "netBuyRankings": [{"rank": 1, "symbol": "005930", "netBuyAmount": "386487682000"}],
                          "netSellRankings": []},
            "individual": {"rankedAt": None, "netBuyRankings": [], "netSellRankings": []}}
    assert news.net_buys_of(body) == {"at": "2026-12-15T10:00:00+09:00", "top": [{"symbol": "005930", "amount": 386487682000.0}], "sell": []}
    assert news.net_buys_of(body, "individual") is None
    assert news.net_buys_of({}) is None


def test_hot_list_for_ticker():
    rows = [{"rank": 1, "symbol": "005930", "price": {"changeRate": "0.012"}}, {"rank": 2, "symbol": "000660", "price": {}}, {"rank": 3}]
    assert [{k: r[k] for k in ("symbol", "change")} for r in news.hot_of(rows)] == [{"symbol": "005930", "change": 0.012}, {"symbol": "000660", "change": None}]
    sized = news.hot_of([{"rank": 1, "symbol": "A", "tradingVolume": "10", "tradingAmount": "2000", "price": {"changeRate": "0.1", "basePrice": "90", "lastPrice": "99"}}])
    assert sized[0] == {"symbol": "A", "change": 0.1, "volume": 10.0, "amount": 2000.0, "base": 90.0, "last": 99.0}
