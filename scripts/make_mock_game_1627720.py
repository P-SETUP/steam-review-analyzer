import json, collections, sys
from pathlib import Path
REPO = Path(__file__).resolve().parent.parent  # scripts/의 상위 = 저장소 최상위
sys.path.insert(0, str(REPO))
from backend.constants import LABEL_TO_SENTIMENT as L
from mock_lib import complaint_ranking  # 같은 scripts/ 폴더

ROOT = REPO / "backend"
APP = 1627720
rows = [r for r in json.load(open(f"{ROOT}/data/reviews_labeled.json", encoding="utf-8")) if r["appid"] == APP]
by_id = {r["recommendationid"]: r for r in rows}
cnt = collections.defaultdict(collections.Counter)
for r in rows:
    for a in r["aspects"]:
        cnt[a["code"]][L[a["label"]]] += 1
ev = lambda c: cnt[c]["positive"] + cnt[c]["neutral"] + cnt[c]["negative"]

def rep(rid, code, label):
    r = by_id[rid]
    a = next(a for a in r["aspects"] if a["code"] == code and a["label"] == label)
    return {"review_id": rid, "text": r["review"], "evidence": a["evidence"],
            "playtime_at_review_minutes": r["author_playtime_at_review"], "helpful_votes": r["votes_up"]}

def helpful(rid, up):
    r = by_id[rid]; assert r["voted_up"] == up
    return {"review_id": rid, "text": r["review"], "helpful_votes": r["votes_up"],
            "playtime_at_review_minutes": r["author_playtime_at_review"]}

strength = lambda c, rid, s: {"aspect_id": c, "positive_count": cnt[c]["positive"], "evaluated_count": ev(c),
                              "summary": s, "representative_review": rep(rid, c, "긍정")}
caution = lambda c, rid, s: {"aspect_id": c, "negative_count": cnt[c]["negative"], "evaluated_count": ev(c),
                             "summary": s, "representative_review": rep(rid, c, "부정")}

# 주의 = 불만 순위(complaints와 같은 규칙)의 앞 3개. 팀 협의 전 임시 규칙.
# 어떤 속성이 뽑힐지는 계산으로 정하고, 문구와 대표 리뷰만 사람이 쓴다.
# 데이터가 바뀌어 TOP 3가 달라지면 아래 assert가 실패하므로 CAUTION_TEXT를 고친다.
CAUTION_TEXT = {  # aspect_id: (대표 리뷰 id, summary)
    "progression": ("147516730", "후반부가 플레이 시간을 억지로 늘린 느낌이고, 성장·회차 구조가 불편하다는 의견이 있어요."),
    "price": ("147911560", "정가는 부담스럽고 할인할 때 사라는 의견이 있어요."),
    "ui": ("229670888", "키보드·마우스 조작 배치가 불편하고 조작 설명이 부족하다는 의견이 있어요."),
}
top3 = [a["aspect_id"] for a in complaint_ranking(rows)[:3]]
assert set(top3) == set(CAUTION_TEXT), f"불만 TOP 3가 {top3}로 바뀜. CAUTION_TEXT를 고칠 것"
cautions = [caution(c, *CAUTION_TEXT[c]) for c in top3]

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
    "headline": "스토리와 사운드는 호평, 후반 진행과 조작은 호불호",
    "description": "피노키오를 재해석한 세계에서 펼쳐지는 소울라이크 액션 RPG예요. 스토리와 사운드는 좋은 평가를 받지만, 후반 진행 방식과 조작감, 가격에 대한 불만도 있어요.",
    "strengths": [
        strength("story", "237364365", "스토리가 이해하기 쉽고 세계관이 매력적이라는 평가가 많아요."),
        strength("sound", "179233859", "음악과 분위기가 게임에 잘 어울린다는 평가가 많아요."),
    ],
    "cautions": cautions,
    "helpful_reviews": {
        "recommended": helpful("195732361", True),
        "not_recommended": helpful("146541735", False),
    },
}
out = f"{ROOT}/mocks/games/{APP}/game.json"
with open(out, "w", encoding="utf-8") as f:
    json.dump(game, f, ensure_ascii=False, indent=2); f.write("\n")
print("wrote", out, [(s["aspect_id"], s["positive_count"], s["evaluated_count"]) for s in game["strengths"]],
      [(c["aspect_id"], c["negative_count"], c["evaluated_count"]) for c in game["cautions"]])
