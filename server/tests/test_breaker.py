"""서킷브레이커 추정(31단계) — 기준선과 체결 멈춤을 같이 본다. 토스가 직접 주지 않으니 늘 추정이다."""
import pandas as pd

from marketlens.factory import breaker


def _ms(local: str, tz: str) -> int:
    return int(pd.Timestamp(local, tz=tz).tz_convert("UTC").timestamp() * 1000)


KR_NOON = _ms("2026-12-17 11:00", "Asia/Seoul")
US_NOON = _ms("2026-12-17 12:00", "America/New_York")


def test_levels_follow_each_market_table():
    kr, us = breaker.RULES["KOSPI"]["levels"], breaker.RULES["SP500"]["levels"]
    assert [breaker.level_of(c, kr) for c in (-7.9, -8.0, -15.0, -19.9, -20.0, None)] == [0, 1, 2, 2, 3, 0]
    assert [breaker.level_of(c, us) for c in (-6.9, -7.0, -13.0, -20.0)] == [0, 1, 2, 3]


def test_crossing_alone_is_not_a_halt():
    """기준선만 넘고 체결이 돌면 '정지' 라 하지 않는다 — 20분 정지가 풀린 뒤에도 정지라고 말하게 되니까."""
    moving = breaker.judge("KOSPI", -9.0, KR_NOON - 5_000, KR_NOON)
    assert moving["state"] == "crossed" and moving["level"] == 1 and moving["estimate"] is True
    still = breaker.judge("KOSPI", -9.0, KR_NOON - 180_000, KR_NOON)
    assert still["state"] == "halt" and still["haltMin"] == 20
    unknown = breaker.judge("KOSPI", -9.0, None, KR_NOON)        # 체결을 못 받았으면 정지를 지어내지 않는다
    assert unknown["state"] == "crossed"


def test_level_three_closes_the_day_and_late_levels_do_not_fire():
    assert breaker.judge("SP500", -21.0, US_NOON - 600_000, US_NOON)["state"] == "closed"
    late = breaker.judge("KOSPI", -9.0, _ms("2026-12-17 14:55", "Asia/Seoul") - 600_000, _ms("2026-12-17 14:55", "Asia/Seoul"))
    assert late["state"] == "crossed" and late["late"] is True     # 14:50 뒤엔 1·2단계가 걸리지 않는다
    assert breaker.judge("SP500", -8.0, US_NOON - 600_000, US_NOON)["haltMin"] == 15


def test_quiet_market_without_crossing_is_nothing():
    assert breaker.judge("KOSDAQ", -2.0, KR_NOON - 3_600_000, KR_NOON)["state"] == "none"
