"""기준 업데이트 날짜와 표시 여부 (명세 3-2 reference_update, 결정 2026-12-12).

1. 고르기: Steam 공지 중 개발사가 '주요 업데이트'(event_type 14)로 분류한 것의 가장 최근 날짜.
   데이터 수집 시각(cutoff) 이후의 공지는 보지 않는다.
2. 표시 여부: 통계 표본(600건)에서 기준 날짜 이전·이후 리뷰를 센다.
   - 주요 업데이트가 없다                     → no_major_update
   - 이전 리뷰가 0건 (업데이트가 표본 기간보다 앞) → before_sample_period  (표본 전체가 '이후'가 되므로)
   - 이후 리뷰가 MIN_AFTER_UPDATE_COUNT건 미만   → too_few_after
   숨기는 경우에도 날짜와 공지 제목은 준다(화면 안내 문구용). 주요 업데이트가 없을 때만 null이다.

공지의 date와 리뷰의 timestamp_created는 둘 다 Unix 초(UTC)라 그대로 비교한다. 이후 = 기준 날짜와 같거나 뒤.
관리자가 날짜를 고치거나 끄는 기능은 v0.3에 없다(협의 중).
"""

from backend.constants import MIN_AFTER_UPDATE_COUNT

MAJOR_EVENT_TYPE = 14  # Steam 공지 분류: 14 = 주요 업데이트, 13 = 일반 업데이트, 12 = 소규모 패치


def pick_major_update(events: list[dict], cutoff: int | None = None) -> dict | None:
    """주요 업데이트 공지 중 cutoff 이하에서 가장 최근 것: {"date", "title"}. 없으면 None."""
    candidates = [e for e in events if e["type"] == MAJOR_EVENT_TYPE and (cutoff is None or e["date"] <= cutoff)]
    best = max(candidates, key=lambda e: e["date"], default=None)
    return None if best is None else {"date": best["date"], "title": best["title"]}


def evaluate(update: dict | None, review_times: list[int]) -> dict:
    """/games의 reference_update 값 (date는 Unix 초. 시각 변환은 publish가 한다).

    review_times = 통계 표본 리뷰의 timestamp_created 전부.
    """
    if update is None:
        return {"date": None, "title": None, "before_count": None, "after_count": None,
                "display": False, "hidden_reason": "no_major_update"}
    after = sum(t >= update["date"] for t in review_times)
    before = len(review_times) - after
    reason = None
    if before == 0:
        reason = "before_sample_period"
    elif after < MIN_AFTER_UPDATE_COUNT:
        reason = "too_few_after"
    return {**update, "before_count": before, "after_count": after,
            "display": reason is None, "hidden_reason": reason}
