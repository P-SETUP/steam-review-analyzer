"""beginner-guide mock (명세 3-3): 리뷰 작성 당시 플레이타임 120분 미만 리뷰만 집계.

실행 순서: make_mock_game_*.py, make_mock_test_games.py 다음 (game.json의 상태와 시각을 가져온다)
"""

from mock_lib import count_aspects, game_ids, load_game_mock, load_rows, write_mock

MAX_PLAYTIME_EXCLUSIVE = 120

for app_id in game_ids():
    game = load_game_mock(app_id)
    status = game["analysis_status"]
    out = {
        "app_id": app_id,
        "analysis_status": status,
        "last_published_at": game["last_published_at"],
        "max_playtime_exclusive": MAX_PLAYTIME_EXCLUSIVE,
        "review_count": None,
        "aspects": None,
        "difficulty_tags": None,
    }
    if status == "ready":
        rows = [r for r in load_rows(app_id) if r["author_playtime_at_review"] < MAX_PLAYTIME_EXCLUSIVE]
        out["review_count"] = len(rows)
        out["aspects"] = count_aspects(rows)
    path = write_mock(app_id, "beginner-guide.json", out)
    summary = None if out["aspects"] is None else {a["aspect_id"]: a["evaluated_count"] for a in out["aspects"] if a["evaluated_count"]}
    print("wrote", path.relative_to(path.parents[3]), status, "review_count", out["review_count"], summary)
