"""바뀌지 않는 약속값 (API 명세 1-3, 1-4, 1-6 / 감성분석 기준 v0.8)."""

from datetime import timedelta, timezone

# 응답 시각은 모두 KST (명세 1-6)
KST = timezone(timedelta(hours=9))

# 범주: category_id → 표시 이름
CATEGORIES = {
    "play": "플레이",
    "presentation": "표현",
    "technical": "기술",
    "environment": "이용 환경",
}

# 속성 15개: aspect_id → 표시 이름, 범주
# 순서 = v0.8 코드표 순서 (데이터의 aspects도 이 순서로 정렬되어 있음)
ASPECTS = {
    "control_combat": {"name": "조작·전투", "category": "play"},
    "rules": {"name": "규칙·전략", "category": "play"},
    "difficulty": {"name": "난이도", "category": "play"},
    "balance": {"name": "밸런스·운", "category": "play"},
    "content": {"name": "콘텐츠", "category": "play"},
    "progression": {"name": "성장·진행 속도", "category": "play"},
    "world": {"name": "맵·월드", "category": "play"},
    "story": {"name": "스토리·세계관·캐릭터", "category": "presentation"},
    "art": {"name": "그래픽·아트", "category": "presentation"},
    "sound": {"name": "사운드·분위기", "category": "presentation"},
    "tech": {"name": "최적화·버그·서버", "category": "technical"},
    "ui": {"name": "UI·편의·안내", "category": "environment"},
    "multiplayer": {"name": "멀티플레이·유저 환경", "category": "environment"},
    "ops": {"name": "업데이트·운영", "category": "environment"},
    "price": {"name": "가격·과금", "category": "environment"},
}

# 그 외 요소: 15개와 따로 다룬다. 속성별 집계, 추천, TOP 5에는 넣지 않는다.
OTHER_ASPECT = "other"

# 데이터의 한글 라벨 → API 감성 값
LABEL_TO_SENTIMENT = {
    "긍정": "positive",
    "보통": "neutral",
    "부정": "negative",
    "기타": "info",
}

# 평가 건수(분모)에 들어가는 감성. info는 제외하고 info_count로만 센다.
EVALUATED_SENTIMENTS = ("positive", "neutral", "negative")
