"""FE 화면 확인용 가짜 ready 게임(9999003~9999005)의 game.json. 리뷰는 synthetic_games.py가 만든다.

실제 게임 mock과 달리 사람이 고르는 부분이 없다. 모두 규칙으로 정한다.
- 주의 = 불만 순위 앞 3개, 장점 = 주의를 뺀 긍정률 순위 앞 3개 (둘 다 v21 임시 규칙, mock_lib)
- 대표 리뷰·가장 유용한 리뷰 = backend/services/review_selection.py 규칙 (실제 게임·실데이터와 같은 함수)
- 게임 소개(headline, description)는 리뷰 평가가 아니라 게임 자체를 소개하는 문장 (v21 3-2)

실행 순서: make_mock_test_games.py 다음, beginner-guide·analysis·reviews·complaints 스크립트 전
"""

from mock_lib import (ASPECTS, bin_of, helpful_review, load_rows, playtime_bins, strengths_and_cautions,
                      write_mock)  # mock_lib가 import 경로를 잡으므로 먼저

import synthetic_games  # noqa: E402

BASIC = {
    "image_url": "https://placehold.co/460x215?text=TEST",
    "korean_supported": True,
    "requirements": {"minimum": "테스트용 최소 사양", "recommended": "테스트용 권장 사양"},
}

GAMES = {
    9999003: {
        "name_ko": "[테스트] 패턴 확인용 액션 게임", "name_en": "[TEST] Pattern Action",
        "genres": ["액션", "RPG"], "play_modes": ["싱글플레이"],
        "price": {"is_free": False, "amount": 32000, "currency": "KRW"}, "gamepad_support": True,
        "headline": "[테스트] 무너진 성채를 탐험하며 강해지는 액션 RPG",
        "description": "[테스트] 화면 확인용 가상 게임이에요. 성채 곳곳을 탐험하고 장비를 모아 강력한 보스에 도전해요.",
        "last_published_at": "2026-12-06T12:00:00+09:00",
    },
    9999004: {
        "name_ko": "[테스트] 협동 생존 게임", "name_en": "[TEST] Co-op Survival",
        "genres": ["생존", "오픈 월드"], "play_modes": ["온라인 협동", "싱글플레이"],
        "price": {"is_free": True, "amount": 0, "currency": "KRW"}, "gamepad_support": False,
        "headline": "[테스트] 친구들과 함께 거친 섬에서 살아남는 생존 게임",
        "description": "[테스트] 화면 확인용 가상 게임이에요. 자원을 모아 기지를 짓고, 밤마다 몰려오는 위협을 함께 막아 내요.",
        "last_published_at": "2026-12-06T12:30:00+09:00",
    },
    9999005: {
        "name_ko": "[테스트] 스토리 어드벤처 게임", "name_en": "[TEST] Story Adventure",
        "genres": ["어드벤처", "인디"], "play_modes": ["싱글플레이"],
        "price": {"is_free": False, "amount": 18500, "currency": "KRW"}, "gamepad_support": True,
        "headline": "[테스트] 사라진 동생을 찾아 떠나는 짧고 진한 여행",
        "description": "[테스트] 화면 확인용 가상 게임이에요. 손으로 그린 듯한 마을을 여행하며 사람들의 사연을 듣고 단서를 모아요.",
        "last_published_at": "2026-12-06T13:00:00+09:00",
    },
}
assert set(GAMES) == set(synthetic_games.GAMES)


for app_id, info in GAMES.items():
    rows = load_rows(app_id)

    # 생성 범위대로 구간이 나뉘는지 확인 (경계는 실제 게임과 같은 playtime_bins로 계산)
    bins = playtime_bins(rows)
    expected = synthetic_games.expected_bins(app_id)
    wrong = [r["recommendationid"] for r in rows if bin_of(r["author_playtime_at_review"], bins) != expected[r["recommendationid"]]]
    assert not wrong, f"{app_id}: 의도와 다른 구간에 들어간 리뷰 {len(wrong)}개. SEGMENTS 범위를 조정할 것 {bins}"

    # 문구는 역할(장점/주의)에 따라 다른 틀을 쓴다. 속성·건수·대표 리뷰는 mock_lib 규칙
    strengths, cautions = strengths_and_cautions(rows, {code: "" for code in ASPECTS})
    for x in strengths:
        x["summary"] = f"[테스트] {ASPECTS[x['aspect_id']]['name']}에 대한 긍정 평가가 많아요."
    for x in cautions:
        x["summary"] = f"[테스트] {ASPECTS[x['aspect_id']]['name']}에 대한 불만이 많아요."
    game = {
        "app_id": app_id,
        "analysis_status": "ready",
        "last_published_at": info["last_published_at"],
        "name_ko": info["name_ko"],
        "name_en": info["name_en"],
        "image_url": BASIC["image_url"],
        "genres": info["genres"],
        "play_modes": info["play_modes"],
        "price": info["price"],
        "korean_supported": BASIC["korean_supported"],
        "gamepad_support": info["gamepad_support"],
        "requirements": BASIC["requirements"],
        "headline": info["headline"],
        "description": info["description"],
        "strengths": strengths,
        "cautions": cautions,
        "helpful_reviews": {"recommended": helpful_review(rows, True), "not_recommended": helpful_review(rows, False)},
    }
    path = write_mock(app_id, "game.json", game)
    print("wrote", path.relative_to(path.parents[3]), len(rows), "reviews",
          "bins", [(b["min_minutes"], b["max_minutes_exclusive"]) for b in bins],
          "strengths", [s["aspect_id"] for s in strengths], "cautions", [c["aspect_id"] for c in cautions])
