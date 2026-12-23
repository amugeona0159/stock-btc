"""화면 숫자 다시 재기(docs/NUMBERS.md) — 저장된 추천의 오를 확률·80% 밴드를 n일 뒤 실제 종가와 맞춘다.

    .venv/Scripts/python scripts/numbers_check.py

추천 파일(learning/recommend/20*.json)의 `lastTs`·`last` 에서 n일 뒤 일봉 종가를 받아 온다(업비트·야후 — 공개 시세).
"""
import asyncio
import glob
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "server"))
from marketlens.api.routes import load_candles  # noqa: E402

BINS = ((0, .47, "≤47%"), (.47, .53, "47~53%"), (.53, .58, "53~58%"), (.58, 1.01, "≥58%"))


def rows() -> list[tuple]:
    # 같은 봉(lastTs)에 선 같은 예측은 한 번만 — 주말·휴일 파일이 금요일 종가로 같은 예측을 다시 낸다(2026-12-24 지시 21-4).
    out, seen = [], set()
    for f in sorted(glob.glob(str(ROOT / "learning/recommend/20*.json"))):
        d = json.loads(Path(f).read_text(encoding="utf-8"))
        for prov in ("upbit", "yahoo"):
            for c in d["providers"].get(prov, {}).get("candidates", []):
                for day, v in c["byDay"].items():
                    key = (prov, c["symbol"], int(day), v.get("lastTs"))
                    if v.get("probUp") is not None and v.get("band") and key not in seen:
                        seen.add(key)
                        out.append((prov, c["symbol"], int(day), v["lastTs"], v["last"], v["probUp"], v["band"]))
    return out


async def main() -> None:
    todo = rows()
    closes = {}
    for prov, sym in sorted({(r[0], r[1]) for r in todo}):
        try:
            df = await load_candles(prov, sym, "1d", 400)
            closes[(prov, sym)] = list(zip(df["ts"].astype("int64"), df["close"].astype(float)))
        except Exception as exc:  # 한 종목이 안 와도 나머지는 잰다
            print("건너뜀", prov, sym, exc)
    got = []
    for prov, sym, day, ts, last, p, band in todo:
        seq = closes.get((prov, sym)) or []
        i = next((k for k, (t, _) in enumerate(seq) if t == ts), None)
        if i is None or i + day >= len(seq):
            continue
        got.append((p, (seq[i + day][1] / last - 1) * 100, band))
    print(f"맞춘 것 {len(got)} / {len(todo)}")
    for lo, hi, name in BINS:
        s = [(p, r) for p, r, _ in got if lo <= p < hi]
        if s:
            print(f"오를 확률 {name}: {len(s)}건 · 평균 {sum(p for p, _ in s) / len(s):.3f} · 실제 오른 비율 {sum(r > 0 for _, r in s) / len(s):.3f}")
    up = sum(r > 0 for _, r, _ in got) / len(got)
    print(f"전체 평균 {sum(p for p, _, _ in got) / len(got):.3f} · 실제 {up:.3f}")
    print(f"브라이어 {sum((p - (r > 0)) ** 2 for p, r, _ in got) / len(got):.4f} · 늘 같은 값 {sum((up - (r > 0)) ** 2 for _, r, _ in got) / len(got):.4f}")
    print(f"80% 밴드 안 {sum(b[0] <= r <= b[1] for _, r, b in got) / len(got):.3f}")


asyncio.run(main())
