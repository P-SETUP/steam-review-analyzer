"""실데이터 모드(DATA_MODE=real)의 데이터. repository.py만 이 파일을 쓴다.

재료
- ai_data/{app_id}/: AI 담당자가 올린 세 파일 (games.json, reviews_stats.json, reviews_situations.json). 읽기만 한다.
- backend/catalog/games.json: AI가 주지 않는 상점 정보(이름·가격·장르·사양)와 반영 시각. 새 게임은 여기에 한 줄 추가.
- backend/catalog/steam_events/{app_id}.json: 기준 업데이트를 고를 Steam 공지 (scripts/fetch_steam_events.py).

응답은 mock 생성(scripts/make_mocks.py)과 같은 함수(build_game)로 만든다. 그래서 같은 게임이면 두 모드의 응답이 같다.
서버가 처음 데이터를 찾을 때 한 번 만들고 메모리에 둔다. ai_data가 바뀌면 서버를 다시 켠다.
"""

import json
import logging
from functools import lru_cache

from backend.config import AI_DATA_DIR, CATALOG_DIR
from backend.pipeline.publish import build_game, to_kst
from backend.pipeline.reference_update import pick_major_update

log = logging.getLogger("uvicorn.error")

AI_FILES = ("games.json", "reviews_stats.json", "reviews_situations.json")


def load_catalog() -> dict[int, dict]:
    """{app_id: {"store": {...}, "published_at": "..."}}"""
    raw = _read(CATALOG_DIR / "games.json")
    return {int(app_id): info for app_id, info in raw.items()}


def load_ai_files(app_id: int) -> tuple[dict, list[dict], list[dict]]:
    """AI가 보낸 한 게임분: (games.json 안의 게임 객체, reviews_stats, reviews_situations)."""
    base = AI_DATA_DIR / str(app_id)
    games, stats, situations = (_read(base / name) for name in AI_FILES)
    return games[0], stats, situations


def load_events(app_id: int) -> list[dict]:
    path = CATALOG_DIR / "steam_events" / f"{app_id}.json"
    if not path.exists():
        log.warning("[real] %s: Steam 공지 스냅샷이 없어요 → 기준 업데이트를 숨깁니다 (scripts/fetch_steam_events.py %s)",
                    app_id, app_id)
        return []
    return _read(path)


@lru_cache(maxsize=1)
def games() -> dict[int, dict]:
    """반영된 게임 전부: {app_id: build_game 결과 + "ai_game"}.

    문제가 있는 게임 하나 때문에 서버 전체가 멈추지 않도록, 그 게임만 빼고 이유를 로그로 남긴다 (그 게임은 404).
    """
    catalog = load_catalog()
    result: dict[int, dict] = {}
    folders = sorted(p for p in AI_DATA_DIR.iterdir() if p.is_dir()) if AI_DATA_DIR.is_dir() else []

    for folder in folders:
        if not folder.name.isdigit():
            log.warning("[real] ai_data/%s: 폴더 이름이 앱 번호가 아니라 건너뜁니다", folder.name)
            continue
        app_id = int(folder.name)
        if app_id not in catalog:
            log.warning("[real] %s: backend/catalog/games.json에 상점 정보가 없어 건너뜁니다", app_id)
            continue
        missing = [name for name in AI_FILES if not (folder / name).exists()]
        if missing:
            log.warning("[real] %s: 파일이 없어 건너뜁니다 %s", app_id, missing)
            continue
        try:
            ai_game, stats_rows, situation_rows = load_ai_files(app_id)
            if ai_game["appid"] != app_id:
                raise ValueError(f"games.json의 appid {ai_game['appid']}가 폴더 이름과 달라요")
            update = pick_major_update(load_events(app_id), cutoff=ai_game["collected_at"])
            info = catalog[app_id]
            out = build_game(ai_game, stats_rows, situation_rows, info["store"], update, info["published_at"])
        except Exception as e:  # noqa: BLE001  명세 위반 데이터 등. 그 게임만 뺀다
            log.error("[real] %s: 반영 실패, 건너뜁니다 (%s: %s)", app_id, type(e).__name__, e)
            continue
        result[app_id] = {**out, "ai_game": ai_game}

    log.info("[real] 실데이터 게임 %d개: %s", len(result), sorted(result))
    return result


def recommendation_candidates() -> list[dict]:
    keys = ("app_id", "analysis_status", "last_published_at", "name_ko", "name_en",
            "image_url", "price", "genres", "play_modes")
    return [{**{k: out["game"][k] for k in keys}, "aspects": out["aspect_counts"]}
            for _, out in sorted(games().items())]


def game_update_records() -> list[dict]:
    """관리자 화면의 게임별 실행 기록.

    AI 쪽 실행 로그는 아직 받지 않으므로, 받은 파일에서 확실한 것만 쓴다:
    수집 성공 시각 = games.json의 collected_at, 결과 = 성공(파일이 왔으므로).
    첫 수집이라 신규 리뷰 수 = 분석 대상 모집단 수(stats_sample.population_count). 실패 기록은 없다.
    """
    records = []
    for app_id, out in sorted(games().items()):
        ai_game = out["ai_game"]
        collected_at = to_kst(ai_game["collected_at"])
        new_count = ai_game["stats_sample"]["population_count"]
        records.append({
            "app_id": app_id,
            "last_collected_at": collected_at,
            "last_new_review_count": new_count,
            "last_run_result": "success",
            "recent_runs": [{"run_at": collected_at, "result": "success",
                             "new_review_count": new_count, "error_summary": None}],
        })
    return records


def _read(path):
    return json.loads(path.read_text(encoding="utf-8"))
