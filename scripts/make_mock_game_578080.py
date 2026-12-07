"""배틀그라운드(578080) game.json. 리뷰는 실제 더미 데이터(reference_v08).

사람이 쓰는 것은 게임 기본 정보·게임 소개 문장·장점/주의 summary 문구뿐이다.
- 장점·주의 속성과 건수: mock_lib.strengths_and_cautions (v21 임시 규칙)
- 대표 리뷰·가장 유용한 리뷰: backend/services/review_selection.py 규칙 (실데이터와 같은 함수)
- 게임 소개(headline, description): 리뷰 평가가 아니라 게임 자체를 소개하는 문장 (v21 3-2).
  실제 서비스에서는 LLM이 미리 생성해 저장한다. 지금은 자리를 채우는 예시 문장이다.

실행 순서: 가장 먼저 (beginner-guide·analysis·reviews·complaints 스크립트 전)
"""

from mock_lib import helpful_review, load_rows, strengths_and_cautions, write_mock

APP = 578080

# summary 문구: 속성별. 뽑히는 속성이 바뀌면 strengths_and_cautions가 멈추므로 그때 추가한다.
SUMMARIES = {
    # 주의
    "ops": "핵 대응과 계정 정지 문의 처리에 대한 불만이 많아요.",
    "tech": "튕김, 접속 오류, 안티치트 문제를 겪었다는 리뷰가 많아요.",
    "content": "아케이드·캐주얼 모드의 판수·시간 제한을 풀어 달라는 의견이 있어요.",
    # 장점 (최소 긍정률 미적용이라 difficulty는 긍정 44%)
    "art": "사실적인 그래픽과 배경 표현을 좋게 보는 리뷰가 많아요.",
    "rules": "한 번 죽으면 끝나는 생존 규칙이 주는 긴장감을 좋게 보는 의견이 있어요.",
    "difficulty": "처음엔 어렵지만 익숙해지면 할 만하다는 의견이 있어요.",
}

rows = load_rows(APP)
strengths, cautions = strengths_and_cautions(rows, SUMMARIES)

game = {
    "app_id": APP,
    "analysis_status": "ready",
    "last_published_at": "2026-12-04T18:15:00+09:00",
    "name_ko": "배틀그라운드",
    "name_en": "PUBG: BATTLEGROUNDS",
    "image_url": "https://cdn.cloudflare.steamstatic.com/steam/apps/578080/header.jpg",
    "genres": ["액션", "어드벤처", "대규모 멀티플레이어"],
    "play_modes": ["온라인 멀티"],
    "price": {"is_free": True, "amount": 0, "currency": "KRW"},
    "korean_supported": True,
    "gamepad_support": False,
    "requirements": {
        "minimum": "Windows 10 64비트 / Intel Core i5-4430 / 8GB RAM / GTX 960 2GB",
        "recommended": "Windows 10 64비트 / Intel Core i5-6600K / 16GB RAM / GTX 1060 3GB",
    },
    "headline": "최대 100명이 한 섬에 떨어져 마지막 생존자를 가리는 배틀로얄 슈팅 게임",
    "description": "낙하산으로 섬에 내려 무기와 장비를 모으고, 점점 좁아지는 안전 구역 안에서 다른 플레이어와 싸우며 끝까지 살아남는 게임이에요. 혼자 또는 친구들과 팀을 이뤄 플레이할 수 있어요.",
    "strengths": strengths,
    "cautions": cautions,
    "helpful_reviews": {
        "recommended": helpful_review(rows, True),
        "not_recommended": helpful_review(rows, False),
    },
}
path = write_mock(APP, "game.json", game)
print("wrote", path.relative_to(path.parents[3]),
      "strengths", [(s["aspect_id"], s["representative_review"]["review_id"]) for s in strengths],
      "cautions", [(c["aspect_id"], c["representative_review"]["review_id"]) for c in cautions],
      "helpful", {k: v and (v["review_id"], v["helpful_votes"]) for k, v in game["helpful_reviews"].items()})
