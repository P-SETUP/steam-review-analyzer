import json, collections, sys
from pathlib import Path
REPO = Path(__file__).resolve().parent.parent  # scripts/의 상위 = 저장소 최상위
sys.path.insert(0, str(REPO))
from backend.constants import LABEL_TO_SENTIMENT as L

ROOT = REPO / "backend"
rows = [r for r in json.load(open(f"{ROOT}/data/reviews_labeled.json", encoding="utf-8")) if r["appid"] == 578080]
by_id = {r["recommendationid"]: r for r in rows}
cnt = collections.defaultdict(collections.Counter)
for r in rows:
    for a in r["aspects"]:
        cnt[a["code"]][L[a["label"]]] += 1

def ev(code):
    c = cnt[code]; return c["positive"] + c["neutral"] + c["negative"]

def rep(rid, code):
    r = by_id[rid]
    a = next(a for a in r["aspects"] if a["code"] == code)
    return {"review_id": rid, "text": r["review"], "evidence": a["evidence"],
            "playtime_at_review_minutes": r["author_playtime_at_review"], "helpful_votes": r["votes_up"]}

def helpful(rid, up):
    r = by_id[rid]; assert r["voted_up"] == up, (rid, r["voted_up"])
    return {"review_id": rid, "text": r["review"], "helpful_votes": r["votes_up"],
            "playtime_at_review_minutes": r["author_playtime_at_review"]}

def caution(code, rid, summary):
    return {"aspect_id": code, "negative_count": cnt[code]["negative"], "evaluated_count": ev(code),
            "summary": summary, "representative_review": rep(rid, code)}

game = {
    "app_id": 578080,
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
    "headline": "현실감 있는 총격전은 인정받지만, 핵·운영 불만이 큰 배틀로얄",
    "description": "100명이 한 맵에서 끝까지 살아남는 배틀로얄 슈팅 게임이에요. 그래픽과 사실적인 전투는 좋은 평가를 받지만, 핵 대응·운영과 최적화에 대한 불만이 많아요.",
    "strengths": [{
        "aspect_id": "art", "positive_count": cnt["art"]["positive"], "evaluated_count": ev("art"),
        "summary": "사실적인 그래픽과 총기 표현을 좋게 보는 리뷰가 많아요.",
        "representative_review": rep("233420217", "art"),
    }],
    "cautions": [
        caution("ops", "227369601", "핵 대응과 계정 정지 문의 처리에 대한 불만이 많아요."),
        caution("tech", "209027814", "튕김, 접속 오류, 안티치트 문제를 겪었다는 리뷰가 많아요."),
        caution("multiplayer", "234836400", "숙련자가 많아 초보가 실력 차이를 크게 느낀다는 의견이 많아요."),
    ],
    "helpful_reviews": {
        "recommended": helpful("230208031", True),
        "not_recommended": helpful("227369601", False),
    },
}
out = f"{ROOT}/mocks/games/578080/game.json"
with open(out, "w", encoding="utf-8") as f:
    json.dump(game, f, ensure_ascii=False, indent=2); f.write("\n")
print("wrote", out)
