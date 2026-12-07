"""P의 거짓(1627720) game.json. 리뷰는 실제 더미 데이터(reference_v08).

사람이 쓰는 것은 게임 기본 정보·게임 소개 문장·장점/주의 summary 문구뿐이다.
- 장점·주의 속성과 건수: mock_lib.strengths_and_cautions (v21 임시 규칙)
- 대표 리뷰·가장 유용한 리뷰: backend/services/review_selection.py 규칙 (실데이터와 같은 함수)
- 게임 소개(headline, description): 리뷰 평가가 아니라 게임 자체를 소개하는 문장 (v21 3-2).
  실제 서비스에서는 LLM이 미리 생성해 저장한다. 지금은 자리를 채우는 예시 문장이다.

실행 순서: 가장 먼저 (beginner-guide·analysis·reviews·complaints 스크립트 전)
"""

from mock_lib import helpful_review, load_rows, strengths_and_cautions, write_mock

APP = 1627720

# summary 문구: 속성별. 뽑히는 속성이 바뀌면 strengths_and_cautions가 멈추므로 그때 추가한다.
SUMMARIES = {
    # 주의
    "progression": "후반부가 플레이 시간을 억지로 늘린 느낌이고, 성장·회차 구조가 불편하다는 의견이 있어요.",
    "price": "정가는 부담스럽고 할인할 때 사라는 의견이 있어요.",
    "ui": "조작 배치, 저장 방식, 안내 등 편의 기능이 불편하다는 의견이 있어요.",
    # 장점
    "art": "디자인과 그래픽 완성도가 높다는 평가가 많아요.",
    "story": "스토리가 이해하기 쉽고 세계관이 매력적이라는 평가가 많아요.",
    "sound": "음악과 분위기가 게임에 잘 어울린다는 평가가 많아요.",
}

rows = load_rows(APP)
strengths, cautions = strengths_and_cautions(rows, SUMMARIES)

game = {
    "app_id": APP,
    "analysis_status": "ready",
    "last_published_at": "2026-12-03T10:30:00+09:00",
    "name_ko": "P의 거짓",
    "name_en": "Lies of P",
    "image_url": "https://cdn.cloudflare.steamstatic.com/steam/apps/1627720/header.jpg",
    "genres": ["액션", "어드벤처", "RPG"],
    "play_modes": ["싱글플레이"],
    "price": {"is_free": False, "amount": 64800, "currency": "KRW"},
    "korean_supported": True,
    "gamepad_support": True,
    "requirements": {
        "minimum": "Windows 10 64비트 / Intel Core i3-6300 / 8GB RAM / GTX 960 4GB",
        "recommended": "Windows 10 64비트 / Intel Core i5-11500 / 16GB RAM / RTX 2060",
    },
    "headline": "피노키오 이야기를 어둡게 재해석한 소울라이크 액션 RPG",
    "description": "벨 에포크 시대를 닮은 도시 크라트에서 인형 P가 되어, 폭주한 인형들과 싸우며 제페토를 찾아 나서는 게임이에요. 무기를 조합하고 의수를 바꿔 가며 까다로운 보스에 도전해요.",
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
