"""실시간 지표는 바뀐 끝부분만 간다 — 이어 붙인 것이 통째로 계산한 것과 같아야 한다(남은것 34)."""
import copy
import json

import numpy as np
import pandas as pd

from marketlens.core.series import IndicatorRequest, compute_requests, tail_patch
from marketlens.indicators import catalog


def _df(n):
    rng = np.random.default_rng(7)
    close = 100 + rng.normal(0, 1, n).cumsum()
    ts = 1_700_000_000_000 + np.arange(n) * 3_600_000
    return pd.DataFrame({"ts": ts, "open": close, "high": close + 1, "low": close - 1,
                         "close": close, "volume": 10.0, "closed": True})


def _apply(before, patch):
    """`web/src/useLive.ts` 의 applyPatch 와 같은 규칙."""
    out = copy.deepcopy(before)
    for ind, outputs in zip(out, patch):
        for o, p in zip(ind["outputs"], outputs):
            o["data"] = o["data"][:p["from"]] + p["data"]
    return out


def _move_last(df):
    df = df.copy()
    df.loc[df.index[-1], ["high", "close"]] += 3.0
    return df


def test_patched_equals_full_for_every_indicator():
    requests = [IndicatorRequest(s["key"], {}, s["key"]) for s in catalog.catalog()]
    full = _df(300)
    screen = compute_requests(full.iloc[:299], requests, "1h")
    # 봉 하나 늘기 → 형성 중인 봉이 움직이기
    for df in (full, _move_last(full)):
        after = compute_requests(df, requests, "1h")
        patch = tail_patch(screen, after)
        assert patch is not None
        screen = _apply(screen, patch)
        assert screen == after


def test_default_set_patch_is_small():
    requests = [IndicatorRequest.parse(dict(d), i) for i, d in enumerate(catalog.DEFAULT_SET)]
    df = _df(600)
    before = compute_requests(df, requests, "1h")
    after = compute_requests(_move_last(df), requests, "1h")
    patch = tail_patch(before, after)
    assert len(json.dumps(patch)) < len(json.dumps(after)) / 20


def test_changed_selection_is_sent_whole():
    df = _df(100)
    a = compute_requests(df, [IndicatorRequest("rsi", {}, "r")], "1h")
    b = compute_requests(df, [IndicatorRequest("rsi", {"period": 21}, "r")], "1h")
    assert a[0]["params"] != b[0]["params"]
    assert tail_patch(a, b) is None
    assert tail_patch(a, []) is None
    assert tail_patch(None, a) is None
