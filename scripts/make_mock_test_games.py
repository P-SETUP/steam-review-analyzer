"""상태 테스트용 가짜 게임의 game.json (명세 1-7). 실데이터가 아니다.

- 9999001: overall_only  → games는 전체 필드, 나머지 API는 데이터 필드 null, reviews는 빈 목록
- 9999002: not_analyzed  → games는 기본 정보만 (분석 필드 null), 나머지도 null / 빈 목록

나머지 파일(complaints, beginner-guide, analysis, reviews)은 각 make_mock_*.py가
analysis_status를 보고 null / []로 채운다. 그래서 이 스크립트를 먼저 실행한다.
"""

from mock_lib import write_mock

BASIC = {
    "image_url": "https://placehold.co/460x215?text=TEST",
    "genres": ["테스트"],
    "play_modes": ["싱글플레이"],
    "price": {"is_free": False, "amount": 10000, "currency": "KRW"},
    "korean_supported": True,
    "gamepad_support": False,
    "requirements": {"minimum": "테스트용 최소 사양", "recommended": None},
}


def fake_review(review_id: str, text: str, evidence: list[str]) -> dict:
    return {"review_id": review_id, "text": text, "evidence": evidence,
            "playtime_at_review_minutes": 600, "helpful_votes": 3}


overall_only = {
    "app_id": 9999001,
    "analysis_status": "overall_only",
    "last_published_at": "2026-12-05T09:00:00+09:00",
    "name_ko": "[테스트] 전체 집계만 있는 게임",
    "name_en": "[TEST] Overall Only",
    **BASIC,
    "headline": "[테스트] 상세 분석 전, 전체 집계만 있는 상태",
    "description": "analysis_status = overall_only 화면 확인용 가짜 게임이에요. 장점·주의는 있지만 입문·불만·플레이타임 분석·리뷰 목록은 비어 있어요.",
    "strengths": [{
        "aspect_id": "art", "positive_count": 40, "evaluated_count": 50, "playtime_median_minutes": 900,
        "summary": "[테스트] 그래픽 평가가 좋아요.",
        "representative_review": fake_review("9999001001", "[테스트 리뷰] 그래픽이 예뻐요.", ["그래픽이 예뻐요"]),
    }],
    "cautions": [{
        "aspect_id": "tech", "negative_count": 30, "evaluated_count": 45, "playtime_median_minutes": 1500,
        "summary": "[테스트] 최적화 불만이 있어요.",
        "representative_review": fake_review("9999001002", "[테스트 리뷰] 프레임이 자주 떨어져요.", ["프레임이 자주 떨어져요"]),
    }],
    "helpful_reviews": {
        "recommended": {"review_id": "9999001003", "text": "[테스트 리뷰] 추천해요.", "helpful_votes": 10, "playtime_at_review_minutes": 1200,
                        "created_at": "2026-11-01T12:00:00+09:00"},
        "not_recommended": None,  # 해당 리뷰가 없을 때 null 처리 확인용
    },
}

not_analyzed = {
    "app_id": 9999002,
    "analysis_status": "not_analyzed",
    "last_published_at": None,
    "name_ko": "[테스트] 아직 분석하지 않은 게임",
    "name_en": "[TEST] Not Analyzed",
    **BASIC,
    "headline": None,
    "description": None,
    "strengths": None,
    "cautions": None,
    "helpful_reviews": None,
}

for game in (overall_only, not_analyzed):
    path = write_mock(game["app_id"], "game.json", game)
    print("wrote", path.relative_to(path.parents[3]), game["analysis_status"])
