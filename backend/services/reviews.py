"""리뷰 목록 검색: 필터 → 정렬 → 페이지 자르기 (명세 3-6, 1-8).

mock이든 실데이터든 repository가 주는 "항목 전체"에 같은 규칙을 적용한다.
"""

from datetime import datetime

from backend import repository

# 정렬 기준 (모두 큰 값이 먼저, reverse=True)
SORT_KEYS = {
    # 도움됨 수 많은 순 → 최신 순 → review_id 큰 순. 대표 리뷰 선정 규칙(review_selection)과 같은 순서다.
    "helpful": lambda item: (item["helpful_votes"], datetime.fromisoformat(item["created_at"]), int(item["review_id"])),
    # 최신 순 → review_id 큰 순. 게임 홈 리뷰 패널의 기본 정렬 (명세 3-6, v0.2)
    "latest": lambda item: (datetime.fromisoformat(item["created_at"]), int(item["review_id"])),
}


def search_reviews(
    app_id: int,
    aspect_id: str,
    sentiment: str | None,
    bin_ids: list[str] | None,
    max_playtime_exclusive: int | None,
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
        return {**result, "total": 0, "items": []}

    items = [
        item for item in repository.get_review_items(app_id)
        if item["aspect_id"] == aspect_id
        and (sentiment is None or item["sentiment"] == sentiment)
        and (bin_ids is None or item["bin_id"] in bin_ids)
        and (max_playtime_exclusive is None or item["playtime_at_review_minutes"] < max_playtime_exclusive)
    ]

    # 동점 순서를 끝까지 고정해야 페이지를 넘길 때 중복·누락이 없다.
    items.sort(key=SORT_KEYS[sort], reverse=True)

    start = (page - 1) * page_size
    return {**result, "total": len(items), "items": items[start:start + page_size]}
