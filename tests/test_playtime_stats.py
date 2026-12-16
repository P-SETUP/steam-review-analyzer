"""통계 계산 (backend/pipeline/stats.py) 단위 테스트. 명세 1-6, 3-2, 3-3 (v0.3)."""

import pytest

from backend.pipeline.stats import (aspect_playtime_medians, bin_of, count_aspects, median_minutes,
                                    pick_strengths_cautions, playtime_bins, strengths_min_count)


def rows(*playtimes: int | None) -> list[dict]:
    return [{"author_playtime_at_review": p, "aspects": []} for p in playtimes]


def cuts(bins: list[dict]) -> list:
    return [b["min_minutes"] for b in bins] + [bins[-1]["max_minutes_exclusive"]]


def per_bin(data: list[dict], bins: list[dict]) -> list[int]:
    return [sum(bin_of(r["author_playtime_at_review"], bins) == b["bin_id"] for r in data) for b in bins]


# ---------- 중앙값 ----------

def test_median_odd_count_is_middle_value():
    assert median_minutes([30, 10, 20]) == 20


def test_median_even_count_is_average_rounded_half_up():
    assert median_minutes([10, 20]) == 15
    assert median_minutes([1, 2]) == 2        # 1.5 → 2 (0.5는 올림)
    assert median_minutes([2, 3]) == 3        # 2.5 → 3 (파이썬 round()라면 2가 된다)


def test_median_of_nothing_is_none():
    assert median_minutes([]) is None
    assert median_minutes([None, None]) is None


def test_median_skips_missing_playtime():
    assert median_minutes([10, None, 30]) == 20


# ---------- 3구간 ----------

def test_bins_split_reviews_into_equal_thirds():
    data = rows(*range(10, 100, 10))  # 10, 20, …, 90 (9건)
    bins = playtime_bins(data)
    assert [b["bin_id"] for b in bins] == ["b1", "b2", "b3"]
    assert cuts(bins) == [0, 37, 63, None]  # T1 = 36.67 → 37, T2 = 63.33 → 63
    assert per_bin(data, bins) == [3, 3, 3]


def test_missing_playtime_is_in_no_bin_and_not_used_for_cuts():
    data = rows(*range(10, 100, 10), None, None)
    bins = playtime_bins(data)
    assert cuts(bins) == [0, 37, 63, None]  # null이 없을 때와 같은 경계
    assert bin_of(None, bins) is None
    assert sum(per_bin(data, bins)) == 9


def test_tied_values_stay_in_one_bin_even_if_bins_become_uneven():
    """같은 값은 한 구간에만 들어간다. 그래서 값이 겹치면 구간별 리뷰 수가 달라지고 빈 구간도 생길 수 있다."""
    data = rows(60, 60, 60, 60, 60, 60, 300, 900)
    bins = playtime_bins(data)
    assert cuts(bins) == [0, 60, 60, None]  # b1 = [0, 60), b2 = [60, 60) 빈 구간
    assert per_bin(data, bins) == [0, 0, 8]


def test_very_long_playtime_lands_in_b3():
    bins = playtime_bins(rows(10, 20, 30, 40, 400_000))
    assert bin_of(400_000, bins) == "b3"
    assert bin_of(0, bins) == "b1"


# ---------- 속성별 평가자 중앙값 ----------

def review(playtime: int | None, *aspects: tuple[str, str]) -> dict:
    return {"author_playtime_at_review": playtime, "aspects": [{"code": c, "label": l, "evidence": []} for c, l in aspects]}


def test_aspect_median_counts_all_evaluators_but_not_info_or_other():
    data = [
        review(10, ("tech", "긍정")),
        review(20, ("tech", "보통")),
        review(30, ("tech", "부정")),
        review(1000, ("tech", "기타")),           # info만 → 평가자가 아님
        review(2000, ("other", "긍정")),          # other → 15개 속성 밖 (옛 더미 데이터)
        review(40, ("tech", "부정"), ("tech", "기타")),  # 감성 + info → 리뷰는 한 번만
        review(None, ("tech", "긍정")),           # 플레이타임 없음 → 중앙값에서 빠짐
    ]
    medians = aspect_playtime_medians(data)
    assert medians["tech"] == 25        # 10, 20, 30, 40
    assert medians["art"] is None       # 평가 0건
    assert "other" not in medians
    tech = next(c for c in count_aspects(data) if c["aspect_id"] == "tech")
    assert (tech["evaluated_count"], tech["info_count"]) == (5, 2)  # 플레이타임이 없어도 건수에는 들어감


# ---------- 장점·주의 (명세 3-2 v0.3) ----------

def counts(aspect_id: str, pos: int, neu: int, neg: int) -> dict:
    return {"aspect_id": aspect_id, "positive_count": pos, "neutral_count": neu, "negative_count": neg,
            "evaluated_count": pos + neu + neg, "info_count": 0}


def test_strengths_and_cautions_need_min_count_and_direction():
    """표본 600건 → 기준 30건."""
    data = [
        counts("art", 40, 5, 5),        # 긍정 > 부정 → 장점
        counts("story", 20, 0, 15),     # 긍정 > 부정 (긍정률 57%) → 장점
        counts("tech", 10, 5, 30),      # 부정 > 긍정 → 주의
        counts("price", 15, 0, 15),     # 같음 → 어디에도 없음
        counts("sound", 25, 0, 4),      # 29건 → 대상 아님
        counts("ui", 12, 10, 13),       # 부정이 1건 많음 → 주의
    ]
    strengths, cautions = pick_strengths_cautions(data, 600)
    assert [a["aspect_id"] for a in strengths] == ["art", "story"]
    assert [a["aspect_id"] for a in cautions] == ["tech", "ui"]


def test_mostly_positive_aspect_never_becomes_caution():
    """FE 지적 사례: 30건 이상 속성이 4개뿐이어도 긍정이 많은 속성은 주의에 들어가지 않는다."""
    data = [counts("art", 50, 0, 5), counts("story", 45, 0, 10), counts("world", 40, 0, 12), counts("tech", 10, 0, 25)]
    strengths, cautions = pick_strengths_cautions(data, 600)
    assert [a["aspect_id"] for a in cautions] == ["tech"]
    assert [a["aspect_id"] for a in strengths] == ["art", "story", "world"]


def test_ties_broken_by_evaluated_count_then_aspect_id():
    data = [counts("story", 30, 0, 10), counts("art", 60, 0, 20), counts("sound", 30, 0, 10)]
    strengths, _ = pick_strengths_cautions(data, 600)
    assert [a["aspect_id"] for a in strengths] == ["art", "sound", "story"]


@pytest.mark.parametrize("sample_count, expected", [
    (600, 30), (590, 30), (300, 15), (201, 11), (200, 10), (176, 10), (79, 10), (0, 10),
])
def test_strengths_min_count_is_5_percent_with_floor_10(sample_count: int, expected: int):
    """결정 2026-12-14: 통계 표본의 5%(올림), 최소 10건."""
    assert strengths_min_count(sample_count) == expected


def test_small_sample_uses_floor_10():
    """표본 79건이면 기준 10건: 12건 속성은 후보, 9건 속성은 아니다."""
    data = [counts("art", 10, 1, 1), counts("tech", 2, 0, 7)]
    strengths, cautions = pick_strengths_cautions(data, 79)
    assert [a["aspect_id"] for a in strengths] == ["art"]
    assert cautions == []
