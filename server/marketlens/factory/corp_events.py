"""기업 행사(34단계) — 증자·감자·액면분할·병합·회사분할·합병 공시를 그 라인 명판 위 팻말로.

토스는 기업 행사 예정을 안 준다. 그래서 **금융감독원 DART 공시 API**(무료 키, 이 PC `.env` 의 `DART_API_KEY`)에서
내 국내 종목의 최근 공시 목록을 읽고, 이름이 아래 `KINDS` 에 걸리는 것만 남긴다. 미국 종목은 DART 밖이라 팻말이 없다.

- 회사 코드표(종목코드 → DART 고유번호)는 30일 묵혀 `store_data/dart_corp.json`(상장사만). 원본 zip 은 남기지 않는다.
- 공시 목록은 **하루 묵혀** `store_data/corp_events.json` — 업종 딱지(`sectors.py`)와 같은 꼴로, 훑기는 뒤에서 하고 다 되기 전엔 있는 만큼.
- 보는 기간은 최근 `DAYS` 일. 공시가 났다는 **사실과 날짜만** 낸다 — 권리락·신주 상장 같은 뒷일정은 공시 본문에 있고 여기선 지어내지 않는다.
- 키가 없으면 `available: False` 로 빈 답 — 공장은 그대로 뜬다(키가 없어도 앱은 뜬다).
"""
from __future__ import annotations

import asyncio
import datetime as dt
import io
import json
import os
import re
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[3] / "store_data"
CORP = ROOT / "dart_corp.json"
STORE = ROOT / "corp_events.json"
API = "https://opendart.fss.or.kr/api/"
VIEW = "https://dart.fss.or.kr/dsaf001/main.do?rcpNo="
DAYS = 90
CORP_DAYS = 30
KST = dt.timezone(dt.timedelta(hours=9))

# 공시 이름에 든 말 → 팻말 이름. 긴 것부터 본다(「회사분할합병결정」이 「회사분할결정」·「합병」보다 먼저).
KINDS: list[tuple[str, str]] = [
    ("유무상증자결정", "유무상증자"),
    ("유상증자결정", "유상증자"),
    ("무상증자결정", "무상증자"),
    ("감자결정", "감자"),
    ("주식분할결정", "액면분할"),
    ("주식병합결정", "액면병합"),
    ("회사분할합병결정", "분할합병"),
    ("회사분할결정", "회사분할"),
    ("회사합병결정", "합병"),
    ("주식교환ㆍ이전결정", "주식교환·이전"),
    ("주식교환·이전결정", "주식교환·이전"),
]

_events: dict[str, Any] = {}       # {"date": "YYYY-MM-DD", "asked": [...], "events": {sym: [ev, ...]}}
_task: asyncio.Task | None = None


def key() -> str:
    return os.environ.get("DART_API_KEY", "").strip()


def _today() -> dt.date:
    return dt.datetime.now(KST).date()


def classify(report_nm: str) -> dict | None:
    """공시 이름 → {kind, fix, withdrawn} — 기업 행사가 아니면 None. 「[기재정정]」은 정정, 「철회」는 철회로 밝힌다."""
    name = re.sub(r"\s+", "", report_nm or "")
    # 자기주식은 행사가 아니고, 「(종속회사의주요경영사항)」「자회사의 주요경영사항」은 **자회사의** 증자·합병이다(삼성전자 실제 공시에서 봄) — 내 종목 주식은 그대로다.
    if "자기주식" in name or "종속회사" in name or "자회사" in name:
        return None
    for word, kind in KINDS:
        if word in name:
            return {"kind": kind, "fix": "정정" in name.split(word)[0], "withdrawn": "철회" in name}
    return None


def events_of(rows: list[dict]) -> list[dict]:
    """DART 공시 목록(list.json 의 list) → 기업 행사만, 최근 것 먼저. 같은 행사의 정정은 하나로 접는다(가장 늦은 것)."""
    out: dict[tuple[str, bool], dict] = {}
    for r in rows:
        c = classify(str(r.get("report_nm", "")))
        if not c:
            continue
        d = str(r.get("rcept_dt", ""))
        if not re.fullmatch(r"\d{8}", d):
            continue
        ev = {"kind": c["kind"], "date": f"{d[:4]}-{d[4:6]}-{d[6:]}", "title": re.sub(r"\s+", " ", str(r["report_nm"])).strip(),
              "fix": c["fix"], "withdrawn": c["withdrawn"], "url": VIEW + str(r.get("rcept_no", ""))}
        k = (c["kind"], c["withdrawn"])
        if k not in out or ev["date"] >= out[k]["date"]:
            out[k] = ev
    return sorted(out.values(), key=lambda e: e["date"], reverse=True)


def corp_table(xml: str) -> dict[str, str]:
    """corpCode.xml → {종목코드 6자리: DART 고유번호} — 상장사만."""
    out = {}
    for block in re.findall(r"<list>(.*?)</list>", xml, re.S):
        code = re.search(r"<corp_code>(\d+)</corp_code>", block)
        stock = re.search(r"<stock_code>\s*([0-9A-Z]{6})\s*</stock_code>", block)
        if code and stock:
            out[stock.group(1)] = code.group(1)
    return out


def _get(path: str, **q) -> bytes:
    q["crtfc_key"] = key()
    with urllib.request.urlopen(API + path + "?" + urllib.parse.urlencode(q), timeout=30) as r:
        return r.read()


def _corps() -> dict[str, str]:
    """회사 코드표 — 30일 안이면 파일, 아니면 새로 받는다(받기 실패하면 묵은 표라도)."""
    try:
        have = json.loads(CORP.read_text(encoding="utf-8"))
    except Exception:  # noqa: BLE001
        have = {}
    if have.get("date") and (_today() - dt.date.fromisoformat(have["date"])).days < CORP_DAYS:
        return have.get("codes", {})
    try:
        z = zipfile.ZipFile(io.BytesIO(_get("corpCode.xml")))
        codes = corp_table(z.read(z.namelist()[0]).decode("utf-8"))
        if codes:
            ROOT.mkdir(parents=True, exist_ok=True)
            CORP.write_text(json.dumps({"date": _today().isoformat(), "codes": codes}), encoding="utf-8")
            return codes
    except Exception:  # noqa: BLE001
        pass
    return have.get("codes", {})


def _list(corp: str) -> list[dict]:
    """한 회사의 최근 DAYS 일 공시 — 많으면 세 쪽(300건)까지."""
    end = _today()
    rows: list[dict] = []
    for page in (1, 2, 3):
        r = json.loads(_get("list.json", corp_code=corp, bgn_de=(end - dt.timedelta(days=DAYS)).strftime("%Y%m%d"),
                            end_de=end.strftime("%Y%m%d"), page_no=page, page_count=100))
        if r.get("status") != "000":       # 013 = 조회된 데이터 없음
            break
        rows += r.get("list", [])
        if page >= int(r.get("total_page", 1)):
            break
    return rows


def _scan_sync(symbols: list[str]) -> dict[str, Any]:
    codes = _corps()
    found: dict[str, list[dict]] = {}
    for s in symbols:
        corp = codes.get(s) or codes.get(s[:5] + "0")   # 우선주(005935)는 DART 에 보통주(005930) 회사로만 있다
        if not corp:
            continue           # ETF·ETN 등 DART 회사가 아닌 것
        try:
            evs = events_of(_list(corp))
        except Exception:  # noqa: BLE001 — 그 종목만 비운다
            continue
        if evs:
            found[s] = evs
    return {"date": _today().isoformat(), "asked": symbols, "events": found}


def _load() -> None:
    global _events
    if _events:
        return
    try:
        _events = json.loads(STORE.read_text(encoding="utf-8"))
    except Exception:  # noqa: BLE001
        _events = {}


async def _scan(symbols: list[str]) -> None:
    global _events
    try:
        out = await asyncio.to_thread(_scan_sync, symbols)
        _events = out
        ROOT.mkdir(parents=True, exist_ok=True)
        STORE.write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")
    except Exception:  # noqa: BLE001 — 다음 요청에 다시
        pass


def _need(symbols: list[str]) -> bool:
    return _events.get("date") != _today().isoformat() or not set(symbols) <= set(_events.get("asked") or [])


async def of(symbols: list[str]) -> dict:
    """{available, ready, events: {종목코드: [{kind, date, title, fix, withdrawn, url}]}} — 국내 종목만."""
    global _task
    if not key():
        return {"available": False, "ready": True, "events": {}}
    _load()
    symbols = sorted({s for s in symbols if re.fullmatch(r"[0-9A-Z]{6}", s)})
    if _need(symbols) and (_task is None or _task.done()):
        merged = sorted(set(symbols) | set(_events.get("asked") or [])) if _events.get("date") == _today().isoformat() else symbols
        _task = asyncio.create_task(_scan(merged))
    got = {s: v for s, v in (_events.get("events") or {}).items() if s in symbols}
    return {"available": True, "ready": not _need(symbols), "events": got}
