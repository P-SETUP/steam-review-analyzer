"""reviews mock (명세 3-6).

reviews는 쿼리(aspect_id, sentiment, bin_ids, page …)에 따라 응답이 달라서, 응답 한 개가 아니라
"검색 대상 항목 전체"(리뷰 1개 × 속성 1개 목록)를 저장한다. 필터·정렬·페이지는 서버(services/reviews.py)가 한다.

- 감성 평가 항목만 넣는다. info(기타)와 other는 목록에 나오지 않는다.
- overall_only / not_analyzed 게임은 상세 데이터가 없으므로 [].

실행 순서: make_mock_game_*.py, make_mock_test_games.py 다음
"""

from mock_lib import LABEL_TO_SENTIMENT, bin_of, game_ids, load_game_mock, load_rows, playtime_bins, to_kst, write_mock

for app_id in game_ids():
    items = []
    if load_game_mock(app_id)["analysis_status"] == "ready":
        rows = load_rows(app_id)
        bins = playtime_bins(rows)
        for r in rows:
            for a in r["aspects"]:
                sentiment = LABEL_TO_SENTIMENT[a["label"]]
                if sentiment == "info" or a["code"] == "other":
                    continue
                items.append({
                    "review_id": r["recommendationid"],
                    "aspect_id": a["code"],
                    "sentiment": sentiment,
                    "topic_id": None,
                    "bin_id": bin_of(r["author_playtime_at_review"], bins),
                    "text": r["review"],
                    "evidence": a["evidence"],
                    "playtime_at_review_minutes": r["author_playtime_at_review"],
                    "created_at": to_kst(r["timestamp_created"]),
                    "helpful_votes": r["votes_up"],
                    "steam_recommended": r["voted_up"],
                })
        print(app_id, "bins", [(b["bin_id"], b["min_minutes"], b["max_minutes_exclusive"]) for b in bins])
    path = write_mock(app_id, "reviews.json", items)
    print("wrote", path.relative_to(path.parents[3]), len(items), "items")
