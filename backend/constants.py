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

# 라벨링 기준 v0.9.7부터 other(그 외 요소)는 없다. 옛 더미 데이터(v0.8)에 남은 other는 계산에서 무시한다.

# 최소 평가 건수 (명세 1-5, 결정 2026-12-12, 요약·태그는 2026-12-13 변경)
MIN_COUNT_FOR_RATIO = 10  # 비율·판정 표시. 서버는 판정하지 않고 FE가 쓴다 (참고용)
MIN_COUNT_FOR_TAGS = 10  # 해시태그. 비율과 같은 기준 (FE 요청, 2026-12-13)
# 장점·주의: 통계 표본 리뷰 수의 5% 이상, 최소 10건 (결정 2026-12-14). 표본 600건이면 30건, 200건 이하면 10건
STRENGTHS_MIN_RATIO = 0.05
STRENGTHS_MIN_FLOOR = 10
# 요약 문장은 백엔드가 거르지 않는다. AI가 평가 3건 미만이면 sample_short로 표시하고, 그때만 null로 준다 (2026-12-13)

# 기준 업데이트 이후 리뷰가 이 건수 미만이면 이전·이후 표시와 '업데이트 이후' 묶음을 숨긴다 (명세 3-2, 30 → 20 결정 2026-12-14)
MIN_AFTER_UPDATE_COUNT = 20

# 상황별 리뷰 묶음 (명세 3-5). AI가 고르는 세 묶음. 응답 순서도 이 순서
SITUATIONS = ("beginner", "top_playtime", "refunded")
# 네 번째 묶음: 통계 표본에서 기준 업데이트 이후 리뷰를 최신순으로 (백엔드가 만든다, 보여 줄 때만 응답에 들어감)
AFTER_UPDATE = "after_update"
SITUATION_MAX_REVIEWS = 30

# 데이터의 한글 라벨 → API 감성 값
LABEL_TO_SENTIMENT = {
    "긍정": "positive",
    "보통": "neutral",
    "부정": "negative",
    "기타": "info",
}

# 평가 건수(분모)에 들어가는 감성. info는 제외하고 info_count로만 센다.
EVALUATED_SENTIMENTS = ("positive", "neutral", "negative")
