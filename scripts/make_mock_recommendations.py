"""recommendations mock (명세 3-1).

추천 응답은 선호도(positive·negative)에 따라 달라서, 응답 한 개가 아니라 "추천 후보 게임 + 속성 15개 전체 집계"를 저장한다.
점수·순위는 서버(services/recommendations.py)가 계산한다. reviews.json과 같은 방식이다.

- 기본 정보는 game.json에서 그대로 가져온다 (추천 카드와 게임 홈 값이 항상 같도록).
- ready 게임의 속성 집계는 analysis.json의 overall에서 가져온다 (게임 전체 범위, v21 1-3).
- overall_only 테스트 게임은 analysis.json이 null이라 아래 OVERALL_ONLY_COUNTS를 쓴다.
- not_analyzed 게임도 목록에 넣되 aspects는 null. 추천에서 뺄지는 서버가 정한다 (검색 포함 여부가 협의 중이라).

실행 순서: make_mock_game_*.py, make_mock_test_games.py, make_mock_analysis.py 다음
"""

import json

from mock_lib import ASPECTS, MOCKS_GAMES, game_ids, load_game_mock

OUT = MOCKS_GAMES.parent / "recommendations.json"
BASIC_KEYS = ("app_id", "analysis_status", "last_published_at", "name_ko", "name_en",
              "image_url", "price", "genres", "play_modes")

# 9999001(overall_only)의 게임 전체 집계: (긍정, 보통, 부정). game.json의 장점(art)·주의(tech) 건수와 맞춘다.
# 여기 없는 속성은 0건 → 그 속성을 고르면 이 게임은 순위가 null이 된다 (FE 확인용).
OVERALL_ONLY_COUNTS = {
    "art": (40, 5, 5),
    "sound": (6, 1, 1),
    "tech": (10, 5, 30),
    "price": (2, 1, 3),
}


def counts(aspect_id: str, pos: int, neu: int, neg: int) -> dict:
    return {"aspect_id": aspect_id, "positive_count": pos, "neutral_count": neu,
            "negative_count": neg, "evaluated_count": pos + neu + neg}


def overall_aspects(app_id: int, status: str) -> list[dict] | None:
    if status == "ready":
        analysis = json.loads((MOCKS_GAMES / str(app_id) / "analysis.json").read_text(encoding="utf-8"))
        return [counts(a["aspect_id"], a["overall"]["positive_count"], a["overall"]["neutral_count"],
                       a["overall"]["negative_count"]) for a in analysis["aspects"]]
    if status == "overall_only":
        return [counts(code, *OVERALL_ONLY_COUNTS.get(code, (0, 0, 0))) for code in ASPECTS]
    return None


candidates = []
for app_id in game_ids():
    game = load_game_mock(app_id)
    candidates.append({
        **{key: game[key] for key in BASIC_KEYS},
        "aspects": overall_aspects(app_id, game["analysis_status"]),
    })

OUT.write_text(json.dumps(candidates, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print("wrote", OUT.relative_to(OUT.parents[2]), [(c["app_id"], c["analysis_status"]) for c in candidates])
