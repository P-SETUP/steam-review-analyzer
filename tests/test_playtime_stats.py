"""플레이타임 구간(사분위)·중앙값 계산 (scripts/mock_lib.py) 단위 테스트. 명세 1-6, 3-5 (v0.2)."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))

from mock_lib import aspect_playtime_medians, bin_of, median_minutes, playtime_bins  # noqa: E402


def rows(*playtimes: int) -> list[dict]:
    return [{"author_playtime_at_review": p, "aspects": []} for p in playtimes]


def cuts(bins: list[dict]) -> list:
    return [b["min_minutes"] for b in bins] + [bins[-1]["max_minutes_exclusive"]]


# ---------- 중앙값 ----------

def test_median_odd_count_is_middle_value():
    assert median_minutes([30, 10, 20]) == 20


def test_median_even_count_is_average_rounded_half_up():
    assert median_minutes([10, 20]) == 15
    assert median_minutes([1, 2]) == 2        # 1.5 → 2 (0.5는 올림)
    assert median_minutes([2, 3]) == 3        # 2.5 → 3 (파이썬 round()라면 2가 된다)


def test_median_of_nothing_is_none():
    assert median_minutes([]) is None


# ---------- 사분위 구간 ----------

def test_bins_split_reviews_into_equal_quarters():
    data = rows(*range(10, 90, 10))  # 10, 20, …, 80 (8건)
    bins = playtime_bins(data)
    assert [b["bin_id"] for b in bins] == ["b1", "b2", "b3", "b4"]
    assert cuts(bins) == [0, 28, 45, 63, None]  # Q1 = 27.5 → 28, Q2 = 45, Q3 = 62.5 → 63
    per_bin = [sum(bin_of(r["author_playtime_at_review"], bins) == b["bin_id"] for r in data) for b in bins]
    assert per_bin == [2, 2, 2, 2]


def test_q2_boundary_equals_median():
    for data in (rows(5, 1, 9, 3, 7), rows(10, 20, 30, 41), rows(*range(0, 1000, 7))):
        bins = playtime_bins(data)
        assert bins[1]["max_minutes_exclusive"] == median_minutes([r["author_playtime_at_review"] for r in data])


def test_tied_values_stay_in_one_bin_even_if_bins_become_uneven():
    """같은 값은 한 구간에만 들어간다. 그래서 값이 겹치면 구간별 리뷰 수가 달라지고 빈 구간도 생길 수 있다."""
    data = rows(60, 60, 60, 60, 60, 60, 300, 900)
    bins = playtime_bins(data)
    assert cuts(bins) == [0, 60, 60, 120, None]  # b1 = [0, 60), b2 = [60, 60) 빈 구간
    per_bin = [sum(bin_of(r["author_playtime_at_review"], bins) == b["bin_id"] for r in data) for b in bins]
    assert per_bin == [0, 0, 6, 2]
    assert sum(per_bin) == len(data)  # 그래도 모든 리뷰가 어딘가에 들어간다


def test_very_long_playtime_lands_in_b4():
    bins = playtime_bins(rows(10, 20, 30, 40, 400_000))
    assert bin_of(400_000, bins) == "b4"
    assert bin_of(0, bins) == "b1"


# ---------- 속성별 평가자 중앙값 ----------

def review(playtime: int, *aspects: tuple[str, str]) -> dict:
    return {"author_playtime_at_review": playtime, "aspects": [{"code": c, "label": l, "evidence": []} for c, l in aspects]}


def test_aspect_median_counts_all_evaluators_but_not_info_or_other():
    data = [
        review(10, ("tech", "긍정")),
        review(20, ("tech", "보통")),
        review(30, ("tech", "부정")),
        review(1000, ("tech", "기타")),           # info만 → 평가자가 아님
        review(2000, ("other", "긍정")),          # other → 15개 속성 밖
        review(40, ("tech", "부정"), ("tech", "기타")),  # 감성 + info → 리뷰는 한 번만
    ]
    medians = aspect_playtime_medians(data)
    assert medians["tech"] == 25        # 10, 20, 30, 40
    assert medians["art"] is None       # 평가 0건
    assert "other" not in medians
