"""analysis mock (명세 3-5): 플레이타임 4구간(사분위)별 속성 건수 + 플레이타임 중앙값.

구간은 mock_lib.playtime_bins로 정한다. reviews mock과 같은 함수를 쓰므로 두 API의 구간이 항상 같다.
속성별 중앙값은 mock_lib.aspect_playtime_medians로 정한다. game.json의 장점·주의도 같은 함수를 쓴다.
실행 순서: make_mock_game_*.py, make_mock_test_games.py 다음
"""

from mock_lib import (aspect_playtime_medians, bin_of, count_aspects, game_ids, load_game_mock, load_rows,
                      median_minutes, playtime_bins, write_mock)

for app_id in game_ids():
    game = load_game_mock(app_id)
    status = game["analysis_status"]
    out = {
        "app_id": app_id,
        "analysis_status": status,
        "last_published_at": game["last_published_at"],
        "playtime_median_minutes": None,
        "bins": None,
        "aspects": None,
    }
    if status == "ready":
        rows = load_rows(app_id)
        out["playtime_median_minutes"] = median_minutes([r["author_playtime_at_review"] for r in rows])
        medians = aspect_playtime_medians(rows)
        bins = playtime_bins(rows)
        rows_by_bin = {b["bin_id"]: [] for b in bins}
        for r in rows:
            rows_by_bin[bin_of(r["author_playtime_at_review"], bins)].append(r)

        out["bins"] = [{**b, "review_count": len(rows_by_bin[b["bin_id"]])} for b in bins]

        overall = count_aspects(rows)  # 15개, 코드표 순서
        per_bin = {bin_id: count_aspects(bin_rows) for bin_id, bin_rows in rows_by_bin.items()}
        aspects = []
        for i, total in enumerate(overall):
            aspect_id = total.pop("aspect_id")
            bin_counts = []
            for bin_id, counts in per_bin.items():
                c = dict(counts[i])
                c.pop("aspect_id")
                bin_counts.append({"bin_id": bin_id, **c})
            aspects.append({"aspect_id": aspect_id, "playtime_median_minutes": medians[aspect_id],
                            "overall": total, "bins": bin_counts})
        out["aspects"] = aspects

    path = write_mock(app_id, "analysis.json", out)
    print("wrote", path.relative_to(path.parents[3]), status, "median", out["playtime_median_minutes"],
          None if out["bins"] is None else [(b["bin_id"], b["min_minutes"], b["max_minutes_exclusive"], b["review_count"]) for b in out["bins"]])
