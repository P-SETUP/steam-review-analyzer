"""mock 생성 스크립트들이 같이 쓰는 함수.

analysis와 reviews는 같은 플레이타임 구간을 써야 하므로(명세 3-5) 구간 계산은 여기 한 곳에만 둔다.
"""

import collections
import json
import sys
from datetime import datetime
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO))

from backend.constants import ASPECTS, KST, LABEL_TO_SENTIMENT  # noqa: E402

import synthetic_games  # noqa: E402  (같은 scripts/ 폴더)
from backend.services.review_selection import has_label, most_helpful  # noqa: E402

BACKEND = REPO / "backend"
DATA_FILE = BACKEND / "data" / "reviews_labeled.json"
MOCKS_GAMES = BACKEND / "mocks" / "games"


def load_rows(app_id: int) -> list[dict]:
    """한 게임의 리뷰 레코드. 가짜 ready 게임(synthetic_games.GAMES)이면 생성한 리뷰, 아니면 실데이터."""
    if app_id in synthetic_games.GAMES:
        return synthetic_games.rows(app_id)
    rows = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    return [r for r in rows if r["appid"] == app_id]


def game_ids() -> list[int]:
    """mocks/games/ 아래 game.json이 있는 게임 전부 (실제 게임 + 상태 테스트용 가짜 게임)."""
    return sorted(int(p.parent.name) for p in MOCKS_GAMES.glob("*/game.json"))


def load_game_mock(app_id: int) -> dict:
    return json.loads((MOCKS_GAMES / str(app_id) / "game.json").read_text(encoding="utf-8"))


def write_mock(app_id: int, filename: str, data) -> Path:
    path = MOCKS_GAMES / str(app_id) / filename
    path.parent.mkdir(parents=True, exist_ok=True)  # 새 게임이면 폴더부터 만든다
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return path


def count_aspects(rows: list[dict]) -> list[dict]:
    """속성 15개의 감성별 건수 (0건 포함, 코드표 순서). other는 제외."""
    cnt = collections.defaultdict(collections.Counter)
    for r in rows:
        for a in r["aspects"]:
            cnt[a["code"]][LABEL_TO_SENTIMENT[a["label"]]] += 1
    result = []
    for code in ASPECTS:
        c = cnt[code]
        result.append({
            "aspect_id": code,
            "positive_count": c["positive"],
            "neutral_count": c["neutral"],
            "negative_count": c["negative"],
            "evaluated_count": c["positive"] + c["neutral"] + c["negative"],
            "info_count": c["info"],
        })
    return result


# 불만 순위에서 빼는 표본 부족 기준. v21 임시값 (api-spec "표본 부족 기준값"이 정해지기 전까지)
MIN_EVALUATED = 10


def complaint_ranking(rows: list[dict]) -> list[dict]:
    """불만 순위 (명세 3-4). complaints TOP 5와 game.json의 cautions(앞 3개)가 같이 쓴다.

    - 평가 건수 MIN_EVALUATED 미만 제외
    - 부정률(부정 / 평가 건수) 내림차순
    - 동점: 평가 건수 많은 순 → aspect_id 순
    """
    items = [a for a in count_aspects(rows) if a["evaluated_count"] >= MIN_EVALUATED]
    items.sort(key=lambda a: (-a["negative_count"] / a["evaluated_count"], -a["evaluated_count"], a["aspect_id"]))
    return items


def strength_ranking(rows: list[dict], exclude: list[str]) -> list[dict]:
    """장점 순위 (v21 3-2 임시 규칙): 주의(exclude)에 없는 속성 중 긍정률 높은 순.

    - 평가 건수 MIN_EVALUATED 미만 제외
    - 동점: 평가 건수 많은 순 → aspect_id 순 (불만 순위와 같은 방식)
    - 최소 긍정률은 협의 중이라 아직 적용하지 않는다
    """
    items = [a for a in count_aspects(rows) if a["evaluated_count"] >= MIN_EVALUATED and a["aspect_id"] not in exclude]
    items.sort(key=lambda a: (-a["positive_count"] / a["evaluated_count"], -a["evaluated_count"], a["aspect_id"]))
    return items


SENTIMENT_TO_LABEL = {v: k for k, v in LABEL_TO_SENTIMENT.items()}


def representative_review(rows: list[dict], aspect_id: str, sentiment: str) -> dict | None:
    """장점·주의의 대표 리뷰: 그 속성에 그 감성 라벨이 붙은 리뷰 중 선정 규칙(backend review_selection)으로 1건."""
    r = most_helpful(rows, has_label(aspect_id, SENTIMENT_TO_LABEL[sentiment]))
    if r is None:
        return None
    a = next(a for a in r["aspects"] if a["code"] == aspect_id and a["label"] == SENTIMENT_TO_LABEL[sentiment])
    return {"review_id": r["recommendationid"], "text": r["review"], "evidence": a["evidence"],
            "playtime_at_review_minutes": r["author_playtime_at_review"], "helpful_votes": r["votes_up"]}


def helpful_review(rows: list[dict], voted_up: bool) -> dict | None:
    """가장 유용한 리뷰: 추천(또는 비추천) 리뷰 중 선정 규칙(backend review_selection)으로 1건."""
    r = most_helpful(rows, lambda r: r["voted_up"] == voted_up)
    if r is None:
        return None
    return {"review_id": r["recommendationid"], "text": r["review"], "helpful_votes": r["votes_up"],
            "playtime_at_review_minutes": r["author_playtime_at_review"]}


def strengths_and_cautions(rows: list[dict], summaries: dict[str, str]) -> tuple[list[dict], list[dict]]:
    """장점 3·주의 3 (v21 임시 규칙). 속성·건수·대표 리뷰는 모두 규칙으로 정하고, summary 문구만 summaries에서 가져온다.

    summaries에 없는 속성이 뽑히면 멈춘다 (데이터가 바뀌어 순위가 달라졌다는 뜻이므로 문구를 새로 써야 함).
    """
    cautions_src = complaint_ranking(rows)[:3]
    strengths_src = strength_ranking(rows, [a["aspect_id"] for a in cautions_src])[:3]
    picked = [a["aspect_id"] for a in cautions_src + strengths_src]
    missing = [code for code in picked if code not in summaries]
    assert not missing, f"뽑힌 속성 {picked} 중 문구가 없는 속성: {missing}"
    cautions = [
        {"aspect_id": a["aspect_id"], "negative_count": a["negative_count"], "evaluated_count": a["evaluated_count"],
         "summary": summaries[a["aspect_id"]], "representative_review": representative_review(rows, a["aspect_id"], "negative")}
        for a in cautions_src
    ]
    strengths = [
        {"aspect_id": a["aspect_id"], "positive_count": a["positive_count"], "evaluated_count": a["evaluated_count"],
         "summary": summaries[a["aspect_id"]], "representative_review": representative_review(rows, a["aspect_id"], "positive")}
        for a in strengths_src
    ]
    return strengths, cautions


# 구간 경계를 계산할 때만 빼는 이상치: 플레이타임 하위 1% 미만, 상위 1% 초과
OUTLIER_LOW_PCT = 0.01
OUTLIER_HIGH_PCT = 0.99


def playtime_bins(rows: list[dict]) -> list[dict]:
    """게임별 플레이타임 4구간. 시간 범위를 똑같이 4등분한다 (팀 기존 합의안, 방식은 논의 중).

    1. 양 끝 이상치(하위 1%, 상위 1%)를 뺀 범위 [low, high]를 구한다.
    2. 그 범위를 같은 시간 폭으로 4등분해 경계 3개를 정한다.
    3. 이상치는 경계 계산에만 빠진다. b1은 0분부터, b4는 상한 없이(null) 두므로
       모든 리뷰가 자기 플레이타임에 맞는 구간에 들어간다.

    구간은 [min, max) 이므로 같은 플레이타임 값은 항상 한 구간에만 들어간다.
    """
    pts = sorted(r["author_playtime_at_review"] for r in rows)
    n = len(pts)
    low = pts[int(OUTLIER_LOW_PCT * n)]
    high = pts[min(int(OUTLIER_HIGH_PCT * n), n - 1)]
    width = (high - low) / 4
    cuts = [0] + [round(low + width * k) for k in (1, 2, 3)] + [None]
    return [
        {"bin_id": f"b{i + 1}", "min_minutes": cuts[i], "max_minutes_exclusive": cuts[i + 1]}
        for i in range(4)
    ]


def bin_of(playtime: int, bins: list[dict]) -> str:
    for b in bins:
        if playtime >= b["min_minutes"] and (b["max_minutes_exclusive"] is None or playtime < b["max_minutes_exclusive"]):
            return b["bin_id"]
    raise ValueError(playtime)


def to_kst(unix_seconds: int) -> str:
    return datetime.fromtimestamp(unix_seconds, KST).isoformat()
