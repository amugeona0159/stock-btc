"""34단계 — 기업 행사 팻말: DART 공시 목록에서 증자·감자·분할·병합·합병만 고른다.

응답 모양은 DART list.json·corpCode.xml 원문 그대로(2026-12-17 실제 키로 받아 본 꼴). 공시 이름도 실제로 본 것.
"""
import asyncio
import io
import json
import zipfile

from marketlens.factory import corp_events as ce


def row(day, name, no="20261209000001"):
    return {"corp_code": "00126380", "corp_name": "예시", "stock_code": "100000", "corp_cls": "Y", "report_nm": name,
            "rcept_no": no, "flr_nm": "예시", "rcept_dt": day, "rm": ""}


def test_classify_picks_only_corporate_actions():
    assert ce.classify("주요사항보고서(유상증자결정)")["kind"] == "유상증자"
    assert ce.classify("주요사항보고서(무상증자결정)")["kind"] == "무상증자"
    assert ce.classify("주요사항보고서(회사분할합병결정)")["kind"] == "분할합병"     # 「회사분할」·「합병」보다 먼저
    assert ce.classify("[첨부정정]주요사항보고서(회사합병결정)") == {"kind": "합병", "fix": True, "withdrawn": False}
    assert ce.classify("주식분할결정")["kind"] == "액면분할"
    assert ce.classify("주요사항보고서(감자결정)")["kind"] == "감자"
    assert ce.classify("유상증자결정철회")["withdrawn"] is True
    # 자기주식은 행사가 아니다
    assert ce.classify("주요사항보고서(자기주식취득결정)") is None
    # 실제로 삼성전자에 걸린 것 — 자회사의 증자라 내 종목 주식 수와 상관없다
    assert ce.classify("유상증자결정(종속회사의주요경영사항)               ") is None
    assert ce.classify("회사합병결정(자회사의 주요경영사항)") is None
    assert ce.classify("분기보고서 (2026.09)") is None


def test_events_fold_corrections_and_sort_newest_first():
    evs = ce.events_of([
        row("20260930", "주요사항보고서(유상증자결정)", "1"),
        row("20261015", "[기재정정]주요사항보고서(유상증자결정)", "2"),
        row("20261207", "[기재정정]주요사항보고서(회사분할결정)", "3"),
        row("20261208", "주요사항보고서(자기주식처분결정)", "4"),
        row("bad", "주요사항보고서(감자결정)", "5"),
    ])
    assert [(e["kind"], e["date"], e["fix"]) for e in evs] == [("회사분할", "2026-12-07", True), ("유상증자", "2026-10-15", True)]
    assert evs[1]["url"].endswith("rcpNo=2")


def test_corp_table_keeps_listed_only():
    xml = ("<result><list><corp_code>00126380</corp_code><corp_name>가</corp_name><stock_code>005930</stock_code></list>"
           "<list><corp_code>00999999</corp_code><corp_name>비상장</corp_name><stock_code> </stock_code></list>"
           "<list><corp_code>01111111</corp_code><corp_name>새 코드</corp_name><stock_code>0009K0</stock_code></list></result>")
    assert ce.corp_table(xml) == {"005930": "00126380", "0009K0": "01111111"}


def test_no_key_means_empty_answer(monkeypatch):
    monkeypatch.delenv("DART_API_KEY", raising=False)
    assert asyncio.run(ce.of(["005930"])) == {"available": False, "ready": True, "events": {}}


def test_scan_reads_corp_table_then_lists(monkeypatch, tmp_path):
    monkeypatch.setattr(ce, "ROOT", tmp_path)
    monkeypatch.setattr(ce, "CORP", tmp_path / "dart_corp.json")
    monkeypatch.setenv("DART_API_KEY", "x" * 40)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("CORPCODE.xml", "<result><list><corp_code>00126380</corp_code><stock_code>100000</stock_code></list></result>")
    asked = []

    def fake(path, **q):
        asked.append((path, q.get("corp_code")))
        if path == "corpCode.xml":
            return buf.getvalue()
        if q["corp_code"] == "00126380":
            return json.dumps({"status": "000", "message": "정상", "page_no": 1, "page_count": 100, "total_count": 1, "total_page": 1,
                               "list": [row("20261209", "주요사항보고서(무상증자결정)")]}).encode()
        return json.dumps({"status": "013", "message": "조회된 데이타가 없습니다."}).encode()
    monkeypatch.setattr(ce, "_get", fake)
    out = ce._scan_sync(["100000", "100005", "QQQ000"])
    # 우선주(100005)는 보통주 회사로 찾는다, DART 회사가 아닌 것은 건너뛴다
    assert {s: [e["kind"] for e in v] for s, v in out["events"].items()} == {"100000": ["무상증자"], "100005": ["무상증자"]}
    assert asked[0] == ("corpCode.xml", None)
    # 코드표는 묵혀 둔다 — 두 번째 훑기는 다시 받지 않는다
    asked.clear()
    ce._scan_sync(["100000"])
    assert ("corpCode.xml", None) not in asked
