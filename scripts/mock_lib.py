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
