"""23단계 — 내 종목의 업종: 섹터 나무를 대분류 → 중분류로 좁혀 찾는다."""
import asyncio

from marketlens.factory import sectors

ROWS = [
    {"sectorId": "20", "name": "소재", "depth": 0, "parentSectorId": None},
    {"sectorId": "10", "name": "IT", "depth": 0, "parentSectorId": None},
    {"sectorId": "100", "name": "반도체", "depth": 1, "parentSectorId": "10"},
    {"sectorId": "101", "name": "통신", "depth": 1, "parentSectorId": "10"},
    {"sectorId": "1000", "name": "메모리", "depth": 2, "parentSectorId": "100"},
]
MEMBERS = {"10": ["005930", "030200", "000660"], "100": ["005930", "000660"], "101": ["030200"], "20": ["005380"]}


def test_tree_orders_by_number():
    tops, kids = sectors.tree(ROWS)
    assert [t["sectorId"] for t in tops] == ["10", "20"]
    assert [k["sectorId"] for k in kids["10"]] == ["100", "101"]


def test_find_narrows_top_then_mid(monkeypatch):
    calls = []

    async def fake(sid, country):
        calls.append(sid)
        return [{"symbol": s} for s in MEMBERS.get(sid, [])]
    monkeypatch.setattr(sectors.toss, "sector_stocks", fake)
    tops, kids = sectors.tree(ROWS)
    got = asyncio.run(sectors._find(["005930", "030200", "005380", "QQQ"], "KR", tops, kids))
    assert got == {"005930": {"id": "100", "name": "반도체"}, "030200": {"id": "101", "name": "통신"}, "005380": {"id": "20", "name": "소재"}}
    assert "QQQ" not in got                  # ETF 는 섹터에 없다
    assert calls == ["10", "100", "101", "20"]   # 내 종목이 없는 대분류의 중분류는 안 부른다


def test_changes_of():
    assert sectors.changes_of([{"sectorId": "100", "changeRate": "0.031"}, {"sectorId": "x"}]) == {"100": 0.031}


def test_book_of_sums_five_levels_and_tops():
    from marketlens.factory.floor import book_of
    b = book_of({"asks": [{"price": "72300", "volume": "1200"}, {"price": "72200", "volume": "3400"}],
                 "bids": [{"price": "71900", "volume": "4100"}, {"price": "72000", "volume": "5200"}]})
    assert b["askTop"] == {"price": 72200.0, "volume": 3400.0}
    assert b["bidTop"] == {"price": 72000.0, "volume": 5200.0}
    assert b["asks"] == [3400.0, 1200.0] and b["bids"] == [5200.0, 4100.0]
    assert b["askPx"] == [72200.0, 72300.0] and len(b["bidPx"]) == 2 and b["bidPx"][0] > b["bidPx"][1]   # 층마다 값 — 잔량과 같은 순서
    assert b["ask"] == 4600 and b["bid"] == 9300 and b["spread"] == 200
    assert book_of({"asks": [], "bids": []}) is None
