"""명세 3-4 규칙으로 complaints mock을 만든다.
- 부정률 = 부정 / 평가 건수, 내림차순
- 평가 건수 10건 미만 제외 (v21 임시값)
- 동점: 평가 건수 많은 순 → aspect_id 순
- overall_only / not_analyzed면 top = null
"""
import json, collections, sys
from pathlib import Path
REPO = Path(__file__).resolve().parent.parent  # scripts/의 상위 = 저장소 최상위
sys.path.insert(0, str(REPO))
from backend.constants import ASPECTS, LABEL_TO_SENTIMENT as L

ROOT = REPO / "backend"
MIN_EVALUATED = 10
data = json.load(open(f"{ROOT}/data/reviews_labeled.json", encoding="utf-8"))

for app_id in (578080, 1627720):
    game = json.load(open(f"{ROOT}/mocks/games/{app_id}/game.json", encoding="utf-8"))
    status = game["analysis_status"]
    top = None
    if status == "ready":
        cnt = collections.defaultdict(collections.Counter)
        for r in data:
            if r["appid"] == app_id:
                for a in r["aspects"]:
                    cnt[a["code"]][L[a["label"]]] += 1
        items = []
        for code in ASPECTS:  # other 제외
            c = cnt[code]
            ev = c["positive"] + c["neutral"] + c["negative"]
            if ev >= MIN_EVALUATED:
                items.append((code, c["negative"], ev))
        items.sort(key=lambda t: (-t[1] / t[2], -t[2], t[0]))
        top = [{"rank": i + 1, "aspect_id": code, "negative_count": neg, "evaluated_count": ev, "topics": None}
               for i, (code, neg, ev) in enumerate(items[:5])]
    out = {"app_id": app_id, "analysis_status": status,
           "last_published_at": game["last_published_at"], "top": top}
    path = f"{ROOT}/mocks/games/{app_id}/complaints.json"
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2); f.write("\n")
    print(app_id, status, None if top is None else [(t["rank"], t["aspect_id"], t["negative_count"], t["evaluated_count"]) for t in top])
