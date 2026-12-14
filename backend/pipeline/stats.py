"""통계 표본(reviews_stats.json)으로 하는 계산. 명세 1-5, 1-6, 3-2, 3-3.

입력 rows는 AI 서비스 레코드(recommendationid, review, author_playtime_at_review, aspects …)다.
- 15개 속성 밖의 코드(옛 더미 데이터의 other)는 모든 계산에서 무시한다.
- 작성 당시 플레이타임이 null인 리뷰는 구간·중앙값 계산에서 빠진다. 건수(evaluated_count 등)에는 들어간다.
"""

import collections
import math
import statistics

from backend.constants import ASPECTS, LABEL_TO_SENTIMENT, STRENGTHS_MIN_FLOOR, STRENGTHS_MIN_RATIO

BIN_COUNT = 3  # 리뷰 수 3등분 (결정 2026-12-12, 최종 화면 기준)
BIN_IDS = tuple(f"b{i + 1}" for i in range(BIN_COUNT))


def aspect_labels(row: dict) -> list[dict]:
    """15개 속성의 라벨만. 코드표 밖(other)은 뺀다."""
    return [a for a in row["aspects"] if a["code"] in ASPECTS]


def sentiment_of(label: str) -> str:
    return LABEL_TO_SENTIMENT[label]


def count_aspects(rows: list[dict]) -> list[dict]:
    """속성 15개의 감성별 건수 (0건 포함, 코드표 순서)."""
    cnt = collections.defaultdict(collections.Counter)
    for r in rows:
        for a in aspect_labels(r):
            cnt[a["code"]][sentiment_of(a["label"])] += 1
    return [
        {
            "aspect_id": code,
            "positive_count": cnt[code]["positive"],
            "neutral_count": cnt[code]["neutral"],
            "negative_count": cnt[code]["negative"],
            "evaluated_count": cnt[code]["positive"] + cnt[code]["neutral"] + cnt[code]["negative"],
            "info_count": cnt[code]["info"],
        }
        for code in ASPECTS
    ]


# ---------- 플레이타임 ----------

def round_minutes(value: float) -> int:
    """분 단위 정수로 반올림 (0.5는 올림). 파이썬 round()는 0.5를 짝수 쪽으로 보내서(round(2.5) == 2) 쓰지 않는다."""
    return math.floor(value + 0.5)


def median_minutes(playtimes: list[int | None]) -> int | None:
    """플레이타임 중앙값(분, 반올림). null은 뺀다. 대상이 0건이면 None (명세 1-6)."""
    values = [p for p in playtimes if p is not None]
    if not values:
        return None
    return round_minutes(statistics.median(values))


def playtime_bins(rows: list[dict]) -> list[dict]:
    """플레이타임 3구간: 리뷰 수 3등분 (명세 3-3).

    1. 플레이타임이 있는 리뷰로 1/3·2/3 분위수 T1·T2를 구한다.
       statistics.quantiles(method="inclusive") = Excel PERCENTILE.INC = numpy 기본값.
    2. 분 단위로 반올림한다.
    3. b1 = [0, T1), b2 = [T1, T2), b3 = [T2, 상한 없음)

    구간은 [min, max) 이므로 같은 플레이타임 값은 항상 한 구간에만 들어간다.
    같은 값이 경계에 몰리면 구간별 리뷰 수가 조금 달라지고, 경계가 같아지면 빈 구간이 생길 수 있다.
    """
    pts = sorted(r["author_playtime_at_review"] for r in rows if r["author_playtime_at_review"] is not None)
    if len(pts) < 2:  # quantiles는 2개 이상 필요. 리뷰가 아주 적은 게임 방어
        q = [pts[0] if pts else 0] * (BIN_COUNT - 1)
    else:
        q = statistics.quantiles(pts, n=BIN_COUNT, method="inclusive")
    cuts = [0] + [round_minutes(x) for x in q] + [None]
    return [
        {"bin_id": BIN_IDS[i], "min_minutes": cuts[i], "max_minutes_exclusive": cuts[i + 1]}
        for i in range(BIN_COUNT)
    ]


def bin_of(playtime: int | None, bins: list[dict]) -> str | None:
    """플레이타임이 들어가는 구간. 플레이타임이 없으면 None."""
    if playtime is None:
        return None
    for b in bins:
        if playtime >= b["min_minutes"] and (b["max_minutes_exclusive"] is None or playtime < b["max_minutes_exclusive"]):
            return b["bin_id"]
    raise ValueError(playtime)


def aspect_playtime_medians(rows: list[dict]) -> dict[str, int | None]:
    """속성 15개 → 그 속성을 평가한 리뷰 전체(긍정·보통·부정)의 플레이타임 중앙값.

    - info(기타)만 붙은 리뷰는 평가자가 아니므로 넣지 않는다 (평가 건수 분모와 같은 기준)
    - 플레이타임이 null인 리뷰는 뺀다. 평가 0건이면 None
    """
    playtimes: dict[str, list[int | None]] = {code: [] for code in ASPECTS}
    for r in rows:
        for a in aspect_labels(r):
            if sentiment_of(a["label"]) != "info":
                playtimes[a["code"]].append(r["author_playtime_at_review"])
    return {code: median_minutes(values) for code, values in playtimes.items()}


# ---------- 장점·주의 (명세 3-2) ----------

def _rate(a: dict, key: str) -> float:
    return a[key] / a["evaluated_count"]


def strengths_min_count(sample_count: int) -> int:
    """장점·주의 후보가 되는 최소 평가 건수 = 표본의 5% (올림), 단 10건 미만이면 10건.

    600건 → 30, 300건 → 15, 200건 이하 → 10. 비율 계산은 정수로 해서 부동소수 오차(600×0.05=30.000…04)를 피한다.
    """
    percent = round(STRENGTHS_MIN_RATIO * 100)
    return max(STRENGTHS_MIN_FLOOR, -(-sample_count * percent // 100))


def pick_strengths_cautions(counts: list[dict], sample_count: int, limit: int = 3) -> tuple[list[dict], list[dict]]:
    """counts(count_aspects 결과)에서 장점·주의 속성을 고른다. (장점 목록, 주의 목록)

    - 대상: 평가 건수가 strengths_min_count(통계 표본 리뷰 수) 이상 (결정 2026-12-14: 표본의 5%, 최소 10건)
    - 방향 조건 (FE 제안 반영, 2026-12-12): 긍정 > 부정이면 장점 후보, 부정 > 긍정이면 주의 후보. 같으면 어디에도 안 넣는다
    - 주의는 부정률, 장점은 긍정률 높은 순. 동점은 평가 건수 많은 순 → aspect_id 순
    """
    min_count = strengths_min_count(sample_count)
    enough = [a for a in counts if a["evaluated_count"] >= min_count]
    cautions = [a for a in enough if a["negative_count"] > a["positive_count"]]
    strengths = [a for a in enough if a["positive_count"] > a["negative_count"]]
    cautions.sort(key=lambda a: (-_rate(a, "negative_count"), -a["evaluated_count"], a["aspect_id"]))
    strengths.sort(key=lambda a: (-_rate(a, "positive_count"), -a["evaluated_count"], a["aspect_id"]))
    return strengths[:limit], cautions[:limit]
