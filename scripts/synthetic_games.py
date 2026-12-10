"""FE 화면 확인용 가짜 ready 게임의 리뷰 데이터 (실데이터가 아니다).

더미 실데이터(888건)는 표본이 작아서 입문 한줄평·평가 패턴이 모두 "판단 보류"로만 나온다.
그래서 건수를 넉넉하게 정해 둔 가짜 리뷰를 만들어, FE가 정상 화면을 확인할 수 있게 한다.

- 형식은 reference_v08의 서비스 레코드와 같다 (recommendationid, review, aspects …).
- 시드를 고정한 난수라서 몇 번을 실행해도 같은 리뷰가 나온다. 그래서 파일로 저장하지 않고 필요할 때 만든다.
- mock_lib.load_rows가 이 모듈을 부르므로, 나머지 make_mock_*.py는 실제 게임과 똑같이 처리한다.

게임
- 9999003 패턴 확인용: 평가 패턴 5종 + 패턴 없음 + 보류, 입문 한줄평의 단계별 사례 (아래 PATTERN_GAME 주석)
- 9999004, 9999005: 추천 순위가 갈리도록 성향이 다른 게임 (속성별 비율이 구간마다 거의 같음)
"""

import random
from datetime import datetime

from backend.constants import ASPECTS, KST

# 구간: (리뷰 수, 플레이타임 최소, 최대 미만, 들어가야 할 bin_id)
# 경계는 mock_lib.playtime_bins(리뷰 수 4등분, 사분위)가 데이터로 계산한다.
# 그래서 구간마다 리뷰 수를 130건으로 같게 맞추고, 구간 사이 플레이타임에 빈틈(1300~1700분 등)을 두어
# 사분위 경계가 항상 그 빈틈 안에 떨어지게 했다. make_mock_synthetic_games.py가 실제로 맞는지 확인한다.
SEGMENTS = {
    "beginner": (60, 10, 120, "b1"),      # 입문 범위 (b1의 일부)
    "b1": (70, 120, 1300, "b1"),          # b1 중 120분 이상. 입문 60 + 70 = 130
    "b2": (130, 1700, 2800, "b2"),
    "b3": (130, 3200, 4200, "b3"),
    "b4": (127, 4700, 5900, "b4"),
    "long": (3, 12000, 30000, "b4"),      # 아주 오래 플레이한 리뷰 (장시간 플레이 화면 확인용). b4 = 127 + 3 = 130
}
BINS = ("b1", "b2", "b3", "b4")


def _counts(n: int, pos: int, neg: int) -> tuple[int, int, int]:
    """(평가 건수, 긍정률 %, 부정률 %) → (긍정, 보통, 부정) 건수."""
    p, q = round(n * pos / 100), round(n * neg / 100)
    assert p + q <= n, (n, pos, neg)
    return p, n - p - q, q


def _explicit(beginner, b1, b2, b3, b4) -> dict:
    """각 인자 = (평가 건수, 긍정률, 부정률). b1은 입문을 포함한 b1 전체 값이다."""
    return {"beginner": _counts(*beginner), "b1_total": _counts(*b1),
            "b2": _counts(*b2), "b3": _counts(*b3), "b4": _counts(*b4)}


def _flat(pos: int, neg: int, per_bin: int, beginner: int) -> dict:
    """모든 구간에서 비율이 같은 속성. per_bin = 구간당 평가 건수, beginner = 그중 입문 건수."""
    b = _counts(beginner, pos, neg)
    rest = _counts(per_bin - beginner, pos, neg)
    return {"beginner": b, "b1_total": tuple(x + y for x, y in zip(b, rest)),
            "b2": _counts(per_bin, pos, neg), "b3": _counts(per_bin, pos, neg), "b4": _counts(per_bin, pos, neg)}


# 9999003: 구간당 50건이면 비율이 2% 단위라 반올림 여부와 관계없이 판정이 같다.
# 평가 패턴 (v21 3-5, 구간 b1~b4 긍정률/부정률)
#   art         1 모든 구간 긍정      긍정 86/82/88/84
#   tech        2 모든 구간 부정 높음  부정 60/62/58/66
#   content     3 인접 구간 차이 큼    긍정 70/72/40/44 (b2→b3 32%p)
#   progression 4 중간 구간 긍정 낮음  긍정 74/56/56/74
#   story       5 일정한 방향         긍정 50/58/66/74
#   difficulty  패턴 없음             긍정 60/54/62/58
#   sound       보류 (b4 12건 < 20)
# 입문 한줄평 (v21 3-2, 120분 미만)
#   선호 기준 긍정률: control_combat·art 80% 높음, content 60% 중간, story 40% 낮음
#   비선호 기준 부정률: tech 45% 높음, ui 30% 중간, price 8% 낮음
#   판단 보류(10건 미만): difficulty 6, progression 8 / 평가 없음: sound, ops, multiplayer
PATTERN_GAME = {
    "control_combat": _explicit((20, 80, 10), (40, 75, 12), (40, 70, 15), (40, 72, 15), (40, 68, 18)),
    "rules": _flat(60, 20, 15, 3),
    "difficulty": _explicit((6, 50, 33), (50, 60, 20), (50, 54, 26), (50, 62, 18), (50, 58, 22)),
    "balance": _flat(50, 30, 12, 2),
    "content": _explicit((15, 60, 20), (50, 70, 14), (50, 72, 12), (50, 40, 40), (50, 44, 36)),
    "progression": _explicit((8, 50, 25), (50, 74, 14), (50, 56, 30), (50, 56, 30), (50, 74, 14)),
    "world": _flat(70, 15, 20, 4),
    "story": _explicit((10, 40, 30), (50, 50, 30), (50, 58, 24), (50, 66, 18), (50, 74, 12)),
    "art": _explicit((20, 80, 5), (50, 86, 6), (50, 82, 8), (50, 88, 4), (50, 84, 8)),
    "sound": _explicit((0, 0, 0), (30, 70, 10), (25, 72, 8), (22, 68, 9), (12, 75, 8)),
    "tech": _explicit((20, 30, 45), (50, 30, 60), (50, 28, 62), (50, 32, 58), (50, 26, 66)),
    "ui": _explicit((20, 50, 30), (40, 50, 30), (40, 48, 32), (40, 52, 28), (40, 50, 30)),
    "multiplayer": _flat(0, 0, 0, 0),  # 싱글플레이 게임 → 이 속성을 고르면 추천 순위 null
    "ops": _flat(40, 40, 10, 0),
    "price": _explicit((12, 60, 10), (30, 60, 13), (30, 57, 13), (30, 60, 10), (30, 63, 10)),
}

# 9999004: 협동 생존. 콘텐츠·월드·가격은 좋고, 최적화·운영·밸런스 불만이 많음
COOP_GAME = {
    "control_combat": _flat(70, 15, 30, 8), "rules": _flat(65, 20, 20, 5), "difficulty": _flat(50, 35, 25, 8),
    "balance": _flat(40, 45, 20, 4), "content": _flat(75, 10, 30, 6), "progression": _flat(45, 40, 25, 5),
    "world": _flat(80, 10, 25, 6), "story": _flat(30, 40, 6, 1), "art": _flat(60, 20, 20, 5),
    "sound": _flat(70, 10, 15, 3), "tech": _flat(35, 55, 35, 10), "ui": _flat(50, 30, 20, 6),
    "multiplayer": _flat(55, 35, 30, 8), "ops": _flat(40, 50, 25, 4), "price": _flat(80, 10, 20, 6),
}

# 9999005: 스토리 어드벤처. 스토리·그래픽·사운드는 매우 좋고, 가격·콘텐츠 양은 아쉬움
STORY_GAME = {
    "control_combat": _flat(55, 30, 30, 10), "rules": _flat(60, 20, 8, 2), "difficulty": _flat(70, 15, 25, 8),
    "balance": _flat(50, 30, 5, 1), "content": _flat(50, 35, 25, 5), "progression": _flat(60, 25, 20, 4),
    "world": _flat(75, 15, 20, 5), "story": _flat(90, 5, 40, 10), "art": _flat(88, 6, 30, 8),
    "sound": _flat(85, 5, 25, 6), "tech": _flat(70, 20, 20, 5), "ui": _flat(65, 20, 20, 6),
    "multiplayer": _flat(0, 0, 0, 0), "ops": _flat(50, 20, 6, 0), "price": _flat(45, 40, 20, 6),
}

GAMES = {9999003: PATTERN_GAME, 9999004: COOP_GAME, 9999005: STORY_GAME}

# 기타(i) 라벨: 구간마다 몇 건씩. info_count 확인용 (분모에는 안 들어감)
INFO_PER_SEGMENT = {"ui": 2, "tech": 1}
# 그 외 요소(other): 집계에서 빠지는지 확인용
OTHER_PER_GAME = 3

# 근거 문장 후보: 속성 → (긍정, 보통, 부정). 리뷰 원문에 그대로 들어가므로 원문의 부분 문자열이 된다.
PHRASES = {
    "control_combat": (["손맛이 좋고 타격감이 확실해요", "조작이 손에 잘 붙어요", "보스 패턴 읽는 재미가 있어요"],
                       ["전투는 무난한 편이에요", "조작감은 그럭저럭이에요"],
                       ["조작이 너무 뻣뻣해요", "회피 판정이 이상해요", "타격감이 밋밋해요"]),
    "rules": (["시스템이 깊어서 연구할 맛이 나요", "빌드 짜는 재미가 커요"],
              ["규칙은 평범한 편이에요"],
              ["시스템이 너무 단순해요", "규칙 설명 없이 복잡하기만 해요"]),
    "difficulty": (["어렵지만 깼을 때 쾌감이 커요", "난이도가 딱 적당해요", "초보도 따라가기 좋은 난이도예요"],
                   ["난이도는 무난해요", "어려운 구간도 있고 쉬운 구간도 있어요"],
                   ["난이도가 너무 불친절해요", "초반부터 벽이 너무 높아요"]),
    "balance": (["무기 밸런스가 잘 맞아요", "어떤 직업을 해도 할 만해요"],
                ["밸런스는 그냥저냥이에요"],
                ["특정 무기만 너무 세요", "확률이 너무 짜요"]),
    "content": (["할 거리가 정말 많아요", "콘텐츠가 다양해서 질리지 않아요", "사이드 퀘스트도 알차요"],
                ["콘텐츠 양은 보통이에요"],
                ["할 게 금방 떨어져요", "콘텐츠가 너무 부족해요", "반복 콘텐츠뿐이에요"]),
    "progression": (["성장하는 맛이 확실해요", "진행 속도가 시원시원해요"],
                    ["성장 속도는 평범해요"],
                    ["노가다가 너무 심해요", "중반부터 진행이 늘어져요", "보상이 너무 짜요"]),
    "world": (["맵 구석구석 탐험하는 재미가 있어요", "월드가 살아 있는 느낌이에요"],
              ["맵 크기는 적당해요"],
              ["맵이 텅 비어 있어요", "길 찾기가 너무 헷갈려요"]),
    "story": (["스토리가 정말 몰입돼요", "캐릭터들이 매력적이에요", "결말이 오래 기억에 남아요"],
              ["스토리는 무난해요", "이야기는 평범한 편이에요"],
              ["스토리가 너무 뻔해요", "개연성이 부족해요", "캐릭터가 매력이 없어요"]),
    "art": (["그래픽이 정말 예뻐요", "아트 스타일이 독특해요", "풍경이 감탄 나와요"],
            ["그래픽은 평범해요"],
            ["그래픽이 너무 낡았어요", "텍스처가 뭉개져 보여요"]),
    "sound": (["배경음악이 정말 좋아요", "효과음이 실감 나요", "성우 연기가 훌륭해요"],
              ["사운드는 무난해요"],
              ["음악이 너무 단조로워요", "효과음이 거슬려요"]),
    "tech": (["최적화가 잘 돼 있어요", "버그 없이 쾌적해요"],
             ["가끔 끊기지만 할 만해요", "최적화는 보통이에요"],
             ["프레임이 자주 떨어져요", "튕김이 너무 잦아요", "서버 접속이 자주 끊겨요"]),
    "ui": (["UI가 깔끔하고 편해요", "튜토리얼이 친절해요"],
           ["UI는 그럭저럭이에요"],
           ["메뉴가 너무 불편해요", "안내가 부족해서 헤맸어요", "글씨가 너무 작아요"]),
    "multiplayer": (["친구랑 같이 하면 정말 재밌어요", "매칭이 빨라요"],
                    ["멀티는 평범해요"],
                    ["매칭이 너무 오래 걸려요", "유저 분위기가 험악해요"]),
    "ops": (["업데이트가 꾸준해요", "개발진 소통이 좋아요"],
            ["패치 주기는 보통이에요"],
            ["버그를 계속 방치해요", "업데이트가 너무 느려요"]),
    "price": (["이 가격이면 혜자예요", "가성비가 좋아요"],
              ["가격은 적당해요"],
              ["가격이 너무 비싸요", "DLC 장사가 심해요", "할인할 때 사세요"]),
}
INFO_PHRASES = {
    "ui": ["설정에서 자막 크기를 바꿀 수 있어요", "키 설정은 옵션 메뉴에 있어요"],
    "tech": ["그래픽 옵션을 중간으로 낮추면 쾌적해요"],
}
OTHER_PHRASES = ["사진 모드가 있어서 좋아요", "도전 과제가 많아요", "낚시 미니게임이 아쉬워요"]
NO_ASPECT_TEXTS = ["갓겜", "ㅋㅋㅋㅋ", "그냥 해보세요", "노잼", "인생 게임", "추천합니다", "음..."]
ENDINGS = ["", "", " 추천해요.", " 참고하세요.", " 제 생각은 그래요.", " ㅎㅎ"]

LABELS = ("긍정", "보통", "부정")
CREATED_FROM = int(datetime(2026, 6, 1, tzinfo=KST).timestamp())
CREATED_TO = int(datetime(2026, 11, 30, tzinfo=KST).timestamp())


def segment_counts(spec: dict) -> dict:
    """속성 spec → 구간별 (긍정, 보통, 부정). b1 = b1 전체 − 입문."""
    b1 = tuple(t - b for t, b in zip(spec["b1_total"], spec["beginner"]))
    assert min(b1) >= 0, spec
    return {"beginner": spec["beginner"], "b1": b1, "b2": spec["b2"], "b3": spec["b3"], "b4": spec["b4"]}


def rows(app_id: int) -> list[dict]:
    """가짜 게임 한 개의 서비스 레코드 목록. 같은 app_id면 항상 같은 결과."""
    rng = random.Random(app_id)
    spec = GAMES[app_id]

    # 1) 구간별로 빈 리뷰를 만든다
    reviews: dict[str, list[dict]] = {}
    seq = 0
    for seg, (n, lo, hi, _) in SEGMENTS.items():
        reviews[seg] = []
        for _ in range(n):
            seq += 1
            reviews[seg].append({"id": f"{app_id}{seq:05d}", "playtime": rng.randrange(lo, hi), "aspects": []})

    # 2) 속성별로 정해 둔 건수만큼 리뷰를 골라 라벨을 붙인다
    for code in ASPECTS:
        for seg, counts in segment_counts(spec[code]).items():
            picked = rng.sample(reviews[seg], sum(counts))
            labels = [label for label, k in zip(LABELS, counts) for _ in range(k)]
            for review, label in zip(picked, labels):
                review["aspects"].append((code, label))
    for code, k in INFO_PER_SEGMENT.items():
        for seg in ("beginner", "b1", "b2", "b3", "b4"):
            for review in rng.sample([r for r in reviews[seg] if code not in {c for c, _ in r["aspects"]}], k):
                review["aspects"].append((code, "기타"))
    for review in rng.sample(reviews["b2"], OTHER_PER_GAME):
        review["aspects"].append(("other", "긍정"))

    # 3) 라벨에 맞는 근거 문장으로 원문을 만든다
    order = list(ASPECTS) + ["other"]
    out = []
    for seg_reviews in reviews.values():
        for r in seg_reviews:
            items = sorted(r["aspects"], key=lambda a: (order.index(a[0]), a[1] == "기타"))
            aspects = []
            for code, label in items:
                if code == "other":
                    phrase = rng.choice(OTHER_PHRASES)
                elif label == "기타":
                    phrase = rng.choice(INFO_PHRASES[code])
                else:
                    phrase = rng.choice(PHRASES[code][LABELS.index(label)])
                aspects.append({"code": code, "label": label, "evidence": [phrase]})
            if aspects:
                sentences = [a["evidence"][0] for a in aspects]
                rng.shuffle(sentences)
                text = ". ".join(sentences) + "." + rng.choice(ENDINGS)
            else:
                text = rng.choice(NO_ASPECT_TEXTS)
            balance = sum(a["label"] == "긍정" for a in aspects) - sum(a["label"] == "부정" for a in aspects)
            voted_up = balance > 0 or (balance == 0 and rng.random() < 0.6)
            created = rng.randrange(CREATED_FROM, CREATED_TO)
            out.append({
                "recommendationid": r["id"],
                "appid": app_id,
                "review": text,
                "voted_up": voted_up,
                "timestamp_created": created,
                "timestamp_updated": created,
                "author_playtime_at_review": r["playtime"],
                "author_playtime_forever": r["playtime"] + rng.randrange(0, 3000),
                "author_playtime_last_two_weeks": 0,
                "author_num_games_owned": rng.randrange(0, 300),
                "author_num_reviews": rng.randrange(1, 30),
                "votes_up": min(int(rng.paretovariate(1.2)) - 1, 300),
                "votes_funny": 0,
                "comment_count": 0,
                "weighted_vote_score": 0.5,
                "steam_purchase": True,
                "received_for_free": False,
                "refunded": False,
                "aspects": aspects,
            })
    return out


def expected_bins(app_id: int) -> dict[str, str]:
    """recommendationid → 들어가야 할 bin_id (생성 범위 기준). 경계 계산이 의도대로인지 확인할 때 쓴다."""
    seq, out = 0, {}
    for _, (n, _, _, bin_id) in SEGMENTS.items():
        for _ in range(n):
            seq += 1
            out[f"{app_id}{seq:05d}"] = bin_id
    return out
