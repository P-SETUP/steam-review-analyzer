"""추천 점수·순위 계산 (명세 3-1).

점수식, 결측 처리, 동점 처리는 팀 협의 중이라 아래는 모두 임시 규칙이다. 바뀌면 이 파일만 고친다.
"""

from backend import repository

# 임시 점수식 (v21 3-1): 0.3×선호1 긍정률 + 0.2×선호2 긍정률 + 0.3×(100−비선호1 부정률) + 0.2×(100−비선호2 부정률)
POSITIVE_WEIGHTS = (0.3, 0.2)
NEGATIVE_WEIGHTS = (0.3, 0.2)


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
    최소 평가 건수, 일부만 있을 때 가중치 재배분 여부는 협의 중이라 아직 적용하지 않는다.
    """
    if any(a["evaluated_count"] == 0 for a in selected):
        return None
    pos1, pos2, neg1, neg2 = selected
    positive_rate = lambda a: 100 * a["positive_count"] / a["evaluated_count"]
    negative_rate = lambda a: 100 * a["negative_count"] / a["evaluated_count"]
    return (
        POSITIVE_WEIGHTS[0] * positive_rate(pos1)
        + POSITIVE_WEIGHTS[1] * positive_rate(pos2)
        + NEGATIVE_WEIGHTS[0] * (100 - negative_rate(neg1))
        + NEGATIVE_WEIGHTS[1] * (100 - negative_rate(neg2))
    )
