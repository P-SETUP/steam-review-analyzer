"""complaints mock (명세 3-4).

- 순위 규칙은 mock_lib.complaint_ranking (game.json의 cautions도 같은 순위의 앞 3개를 쓴다)
- overall_only / not_analyzed면 top = null

실행 순서: make_mock_game_*.py, make_mock_test_games.py 다음
"""

from mock_lib import complaint_ranking, game_ids, load_game_mock, load_rows, write_mock

for app_id in game_ids():
    game = load_game_mock(app_id)
    status = game["analysis_status"]
    top = None
    if status == "ready":
        items = complaint_ranking(load_rows(app_id))
        top = [
            {"rank": i + 1, "aspect_id": a["aspect_id"], "negative_count": a["negative_count"],
             "evaluated_count": a["evaluated_count"], "topics": None}
            for i, a in enumerate(items[:5])
        ]
    out = {"app_id": app_id, "analysis_status": status, "last_published_at": game["last_published_at"], "top": top}
    path = write_mock(app_id, "complaints.json", out)
    print("wrote", path.relative_to(path.parents[3]), status,
          None if top is None else [(t["rank"], t["aspect_id"], t["negative_count"], t["evaluated_count"]) for t in top])
