import json, collections, sys
from pathlib import Path
REPO = Path(__file__).resolve().parent.parent  # scripts/의 상위 = 저장소 최상위
sys.path.insert(0, str(REPO))
from backend.constants import LABEL_TO_SENTIMENT as L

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

game = {
    "app_id": APP,
    "analysis_status": "overall_only",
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
    "headline": "스토리와 분위기는 호평, 맵 구성과 높은 난도는 호불호",
    "description": "피노키오를 재해석한 세계에서 펼쳐지는 소울라이크 액션 RPG예요. 스토리와 사운드는 좋은 평가를 받지만, 맵 구성과 최적화, 가격에 대한 불만도 있어요.",
    "strengths": [
        strength("story", "237364365", "스토리가 이해하기 쉽고 세계관이 매력적이라는 평가가 많아요."),
        strength("sound", "179233859", "음악과 분위기가 게임에 잘 어울린다는 평가가 많아요."),
    ],
    "cautions": [
        caution("world", "177840391", "함정과 낙사 구간이 많은 맵 구성에 대한 불만이 있어요."),
        caution("tech", "216170465", "일부 그래픽카드에서 프레임 저하와 스터터링을 겪었다는 리뷰가 있어요."),
        caution("price", "147911560", "정가는 부담스럽고 할인할 때 사라는 의견이 있어요."),
    ],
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
