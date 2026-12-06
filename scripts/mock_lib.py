"""mock 생성 스크립트들이 같이 쓰는 함수.

analysis와 reviews는 같은 플레이타임 구간을 써야 하므로(명세 3-5) 구간 계산은 여기 한 곳에만 둔다.
"""

import collections
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO))

from backend.constants import ASPECTS, LABEL_TO_SENTIMENT  # noqa: E402

BACKEND = REPO / "backend"
DATA_FILE = BACKEND / "data" / "reviews_labeled.json"
MOCKS_GAMES = BACKEND / "mocks" / "games"
KST = timezone(timedelta(hours=9))


def load_rows(app_id: int) -> list[dict]:
    """실데이터에서 한 게임의 리뷰 레코드만."""
    rows = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    return [r for r in rows if r["appid"] == app_id]


def load_game_mock(app_id: int) -> dict:
    return json.loads((MOCKS_GAMES / str(app_id) / "game.json").read_text(encoding="utf-8"))


def write_mock(app_id: int, filename: str, data) -> Path:
    path = MOCKS_GAMES / str(app_id) / filename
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


def playtime_bins(rows: list[dict]) -> list[dict]:
    """게임별 플레이타임 상대 4구간 (명세 3-5).

    경계는 정렬한 플레이타임의 1/4, 2/4, 3/4 위치 값. 구간은 [min, max) 이므로
    같은 플레이타임 값은 항상 한 구간에만 들어간다.
    """
    pts = sorted(r["author_playtime_at_review"] for r in rows)
    n = len(pts)
    cuts = [0, pts[n // 4], pts[n // 2], pts[3 * n // 4], None]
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
