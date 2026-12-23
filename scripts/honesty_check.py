"""화면 숫자 정직함 점검(지시 21-4) — 화면에 나오는 추천 성적을 지난 자료로 다시 돌려 같은지 본다.

    .venv/Scripts/python scripts/honesty_check.py

1. 화면이 읽는 채점 기록(learning-local → learning, 로컬 우선)의 줄마다, 얼린 추천 파일을 **같은 채점 함수**(`recommend.score_one`)에
   지금 받은 시세로 다시 넣어 buyPct·edgePct·bandHit 가 같은지.
2. 화면이 받는 성적(`api.recommend.record`)이 그 줄들의 평균과 같은지.
공개 시세(업비트·야후·바이낸스)만 쓴다 — 토스는 `--toss` 를 줄 때만. 야후는 배당 조정으로 옛 종가가 조금씩 바뀌어 아주 작은 차이는 날 수 있다 — 차이를 숫자로 적는다.
"""
from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "server"))
sys.path.insert(0, str(ROOT / "scripts"))
import recommend as rec  # noqa: E402
from marketlens.api import recommend as api  # noqa: E402
from marketlens.core.candle import closed_only  # noqa: E402
from marketlens.providers import get as get_provider  # noqa: E402

KEYS = ("buyPct", "edgePct", "bandHit")
TOL = {"buyPct": 0.05, "edgePct": 0.05, "bandHit": 0.0001}   # % 포인트 · 비율


async def closes_for(provider: str, symbols: set[str]) -> dict:
    out = {}
    for s in sorted(symbols):
        try:
            out[s] = closed_only(await get_provider(provider).history(s, "1d", 400)).reset_index(drop=True)
        except Exception as exc:  # noqa: BLE001 — 한 종목이 안 와도 나머지는 잰다
            print("  시세 못 받음", provider, s, type(exc).__name__)
    return out


async def main() -> int:
    # 화면(`api._scores`)과 같은 차례로 읽는다 — 로컬 먼저, 같은 (날짜·시장·일수)는 먼저 읽은 쪽.
    # 줄마다 그 줄이 나온 폴더의 얼린 추천으로 다시 잰다(두 곳이 같은 날 각자 추천을 얼린다).
    rows, seen, frozen = [], set(), {}
    for folder in api._dirs():
        path = folder / api.SCORES
        if not path.is_file():
            continue
        for line in path.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            r = json.loads(line)
            key = (r.get("date"), r.get("provider"), r.get("days"))
            if key in seen:
                continue
            seen.add(key)
            r["_from"] = str(folder)
            rows.append(r)
        frozen[str(folder)] = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in folder.glob("20*.json")}
    bad = 0
    # 토스 시세는 이 PC 의 토스 키로만 받는다 — 묻지 않고 부르지 않게 `--toss` 를 줄 때만.
    skip = set() if "--toss" in sys.argv else {"toss_kr", "toss_us"}
    if skip & {r["provider"] for r in rows}:
        print("토스 시장은 건너뜀(--toss 로 켬)")
    for provider in sorted({r["provider"] for r in rows} - skip):
        mine = [r for r in rows if r["provider"] == provider]
        symbols = {c["symbol"] for r in mine for c in (frozen[r["_from"]].get(r["date"], {}).get("providers", {}).get(provider, {}).get("candidates") or [])}
        closes = await closes_for(provider, symbols)
        diffs = {k: [] for k in KEYS}
        missing = 0
        for r in mine:
            f = frozen[r["_from"]].get(r["date"])
            body = (f or {}).get("providers", {}).get(provider)
            again = await rec.score_one(f, provider, body, r["days"], closes=closes) if body else None
            if again is None:
                missing += 1
                continue
            for k in KEYS:
                diffs[k].append(abs((again[k] or 0) - (r[k] or 0)))
            if any(abs((again[k] or 0) - (r[k] or 0)) > TOL[k] for k in KEYS):
                print(f"  다름 {r['date']} {r['days']}일 · 후보 수 그때 {r.get('n')} 지금 {again.get('n')} · "
                      + " · ".join(f"{k} {r[k]}→{again[k]}" for k in KEYS))
        over = {k: sum(d > TOL[k] for d in v) for k, v in diffs.items()}
        bad += sum(over.values())
        n = len(diffs["bandHit"])
        print(f"{provider}: 다시 잰 줄 {n}/{len(mine)} (못 잰 {missing})")
        for k in KEYS:
            v = diffs[k]
            print(f"  {k:8} 차이 최대 {max(v) if v else 0:.4f} · 중앙 {float(np.median(v)) if v else 0:.4f} · 허용({TOL[k]}) 넘은 줄 {over[k]}")
        for days in rec.DAYS:
            part = api._once([r for r in mine if r["days"] == days])
            screen = api.record(provider, days)
            for k in KEYS:
                mean = round(float(np.mean([r.get(k) or 0 for r in part])), 3) if part else None
                if part and screen.get(k) != mean:
                    bad += 1
                    print(f"  ✗ 화면 {provider} {days}일 {k} = {screen.get(k)} · 줄 평균 {mean}")
    print("✓ 화면 성적 = 다시 잰 값" if bad == 0 else f"✗ 어긋난 것 {bad}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
