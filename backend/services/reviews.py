"""리뷰 목록 검색: 필터 → 건수 → 정렬 → 페이지 자르기 (명세 3-4, 1-8).

mock이든 실데이터든 repository가 주는 "항목 전체"에 같은 규칙을 적용한다.
"""

from datetime import datetime

from backend import repository

# 정렬 기준 (모두 큰 값이 먼저, reverse=True)
SORT_KEYS = {
    # 도움됨 수 많은 순 → 최신 순 → review_id 큰 순. 대표 리뷰 선정 규칙(review_selection)과 같은 순서다.
    "helpful": lambda item: (item["helpful_votes"], datetime.fromisoformat(item["created_at"]), int(item["review_id"])),
    # 최신 순 → review_id 큰 순
    "latest": lambda item: (datetime.fromisoformat(item["created_at"]), int(item["review_id"])),
}

EMPTY_COUNTS = {
    "sentiment": {"positive": 0, "neutral": 0, "negative": 0, "info": 0},
    "recommended": {"recommended": 0, "not_recommended": 0},
}


def _match_sentiment(item: dict, sentiment: str | None) -> bool:
    # 생략하면 긍정·보통·부정 전체. 기타(info)는 sentiment=info로 요청할 때만 나온다 (명세 1-4)
    return item["sentiment"] != "info" if sentiment is None else item["sentiment"] == sentiment


def _match_recommended(item: dict, recommended: bool | None) -> bool:
    return recommended is None or item["steam_recommended"] == recommended


def search_reviews(
    app_id: int,
    aspect_id: str,
    sentiment: str | None,
    recommended: bool | None,
    bin_ids: list[str] | None,
    page: int,
    page_size: int,
    sort: str = "helpful",
) -> dict:
    game = repository.get_game(app_id)  # 없는 게임이면 여기서 404
    result = {
        "page": page,
        "page_size": page_size,
        "analysis_status": game["analysis_status"],
        "last_published_at": game["last_published_at"],
    }

    # 상세 분석이 없는 게임은 빈 목록 (명세 1-7)
    if game["analysis_status"] != "ready":
        return {**result, "total": 0, "counts": EMPTY_COUNTS, "items": []}

    # 속성·구간은 모든 건수에 공통인 조건
    base = [
        item for item in repository.get_review_items(app_id)
        if item["aspect_id"] == aspect_id and (bin_ids is None or item["bin_id"] in bin_ids)
    ]

    # 필터 칩 옆 숫자: 자기 필터만 빼고 나머지 조건을 적용한 건수 (명세 3-4 counts)
    by_sentiment = [i for i in base if _match_recommended(i, recommended)]
    by_recommended = [i for i in base if _match_sentiment(i, sentiment)]
    counts = {
        "sentiment": {s: sum(i["sentiment"] == s for i in by_sentiment) for s in ("positive", "neutral", "negative", "info")},
        "recommended": {
            "recommended": sum(i["steam_recommended"] for i in by_recommended),
            "not_recommended": sum(not i["steam_recommended"] for i in by_recommended),
        },
    }

    items = [i for i in by_recommended if _match_recommended(i, recommended)]
    # 동점 순서를 끝까지 고정해야 페이지를 넘길 때 중복·누락이 없다.
    items.sort(key=SORT_KEYS[sort], reverse=True)

    start = (page - 1) * page_size
    return {**result, "total": len(items), "counts": counts, "items": items[start:start + page_size]}
