"""추천 점수·순위 계산 (명세 3-1).

점수식은 v21 3-1 가중합에 표본 보정을 더한 것 (보정 결정 2026-12-14). 동점 처리는 임시 규칙이다. 바뀌면 이 파일만 고친다.
"""

from backend import repository

# 가중합 (v21 3-1): 0.3×선호1 점수 + 0.2×선호2 점수 + 0.3×비선호1 점수 + 0.2×비선호2 점수
#   선호 속성 점수 = 긍정률, 비선호 속성 점수 = 100 − 부정률 (각 0~100)
POSITIVE_WEIGHTS = (0.3, 0.2)
NEGATIVE_WEIGHTS = (0.3, 0.2)

# 표본 보정 (결정 2026-12-14): 평가가 이 건수 미만인 속성은 50점(중립)에서 시작해 건수만큼만 실제 점수 쪽으로 옮긴다.
#   보정 점수 = 50 + (속성 점수 − 50) × min(평가 건수 / FULL_SCORE_COUNT, 1)
#   평가 1건에 긍정률 100%여도 만점을 받지 않게 하려는 것. 10건 이상은 기존 점수 그대로.
#   FE의 추천 카드 '표본 부족' 문구도 같은 기준(10건)을 쓴다.
NEUTRAL_SCORE = 50
FULL_SCORE_COUNT = 10


def recommend(positive: list[str], negative: list[str]) -> dict:
    """positive, negative는 각 2개, 순서 = 선택 순위. 값 검사는 router가 끝낸 상태로 받는다."""
    scored = []
    for game in repository.get_recommendation_candidates():
        item = {key: value for key, value in game.items() if key != "aspects"}
        if game["aspects"] is None:
            # 아직 분석하지 않은 게임도 목록에 넣는다. 순위·점수·속성 건수는 null (명세 3-1, v0.3)
            item["aspects"] = None
            scored.append((None, item))
            continue
        counts = {a["aspect_id"]: a for a in game["aspects"]}
        selected = [counts[aspect_id] for aspect_id in positive + negative]
        item["aspects"] = selected
        scored.append((_score(selected), item))

    # 순위: 점수 높은 순, 동점이면 app_id 작은 순 (v21 HTML과 같음, 임시). 반올림 전 점수로 비교한다.
    ranked = sorted(
        ((s, item) for s, item in scored if s is not None),
        key=lambda pair: (-pair[0], pair[1]["app_id"]),
    )
    unranked = sorted((item for s, item in scored if s is None), key=lambda item: item["app_id"])

    items = []
    for rank, (score, item) in enumerate(ranked, start=1):
        items.append({**item, "rank": rank, "score": round(score, 1)})
    items += [{**item, "rank": None, "score": None} for item in unranked]
    return {"total": len(items), "items": items}


def _score(selected: list[dict]) -> float | None:
    """선택 4속성 중 하나라도 평가가 0건이면 점수를 내지 않는다 (null).

    평가 0건을 부정률 0%로 넣으면 비선호 점수가 만점이 되기 때문이다 (v21 3-1).
    1~9건이면 표본 보정(_shrink)을 거친다.
    """
    if any(a["evaluated_count"] == 0 for a in selected):
        return None
    pos1, pos2, neg1, neg2 = selected
    positive_score = lambda a: _shrink(100 * a["positive_count"] / a["evaluated_count"], a["evaluated_count"])
    negative_score = lambda a: _shrink(100 - 100 * a["negative_count"] / a["evaluated_count"], a["evaluated_count"])
    return (
        POSITIVE_WEIGHTS[0] * positive_score(pos1)
        + POSITIVE_WEIGHTS[1] * positive_score(pos2)
        + NEGATIVE_WEIGHTS[0] * negative_score(neg1)
        + NEGATIVE_WEIGHTS[1] * negative_score(neg2)
    )


def _shrink(score: float, evaluated_count: int) -> float:
    """속성 점수(0~100)를 평가 건수에 따라 50점 쪽으로 당긴다. 10건 이상이면 그대로."""
    return NEUTRAL_SCORE + (score - NEUTRAL_SCORE) * min(evaluated_count / FULL_SCORE_COUNT, 1)
