"""관리자 화면 데이터와 업데이트 요청 (명세 3-7, 3-8).

요청 상태(접수·처리 중·완료)와 실행 상태(수집·분석 성공·실패)는 별개다 (v21 3-6).
요청을 받거나 상태를 바꿔도 수집·분석이 실행되지는 않는다.
"""

import uuid
from datetime import datetime

from backend import repository
from backend.schemas.admin import OPEN_REQUEST_STATUSES

RECENT_RUN_LIMIT = 3


def create_update_request(app_id: int, now: datetime) -> tuple[dict, bool]:
    """(응답, 새로 만들었는지)를 돌려준다. 없는 게임이면 repository가 404를 낸다."""
    repository.get_game(app_id)

    open_request = next(
        (r for r in repository.list_update_requests()
         if r["app_id"] == app_id and r["status"] in OPEN_REQUEST_STATUSES),
        None,
    )
    if open_request is not None:
        # 같은 게임에 미완료 요청이 있으면 새로 만들지 않는다. 남의 request_id는 숨긴다 (명세 3-7)
        return {
            "request_id": None,
            "app_id": app_id,
            "status": open_request["status"],
            "requested_at": open_request["requested_at"],
            "is_duplicate": True,
        }, False

    request = {
        "request_id": str(uuid.uuid4()),  # 추측하기 어려운 값 (v21 3-6)
        "app_id": app_id,
        "requested_at": now.isoformat(timespec="seconds"),
        "requester_type": "anonymous",
        "status": "pending",
    }
    repository.add_update_request(request)
    return {**_public(request), "is_duplicate": False}, True


def _public(request: dict) -> dict:
    return {key: request[key] for key in ("request_id", "app_id", "status", "requested_at")}


def list_update_requests(q: str | None, status: str | None, page: int, page_size: int) -> dict:
    items = [
        {**r, "name_ko": _game(r["app_id"])["name_ko"]}
        for r in repository.list_update_requests()
        if (status is None or r["status"] == status) and _matches(r["app_id"], q)
    ]
    # 최신 요청 먼저. 시각이 같으면 request_id 순으로 고정해 페이지가 흔들리지 않게 한다
    items.sort(key=lambda r: (datetime.fromisoformat(r["requested_at"]), r["request_id"]), reverse=True)
    start = (page - 1) * page_size
    return {"total": len(items), "page": page, "page_size": page_size, "items": items[start:start + page_size]}


def game_updates(q: str | None, result: str | None) -> dict:
    requests = repository.list_update_requests()
    open_by_game: dict[int, int] = {}
    for r in requests:
        if r["status"] in OPEN_REQUEST_STATUSES:
            open_by_game[r["app_id"]] = open_by_game.get(r["app_id"], 0) + 1

    all_items = []
    for record in repository.get_game_update_records():
        game = _game(record["app_id"])
        all_items.append({
            **record,
            "name_ko": game["name_ko"],
            "last_published_at": game["last_published_at"],  # games API와 항상 같은 값
            "recent_runs": record["recent_runs"][:RECENT_RUN_LIMIT],
            "open_request_count": open_by_game.get(record["app_id"], 0),
        })

    # KPI는 검색·필터를 적용하기 전 전체 기준 (v21 3-6)
    kpi = {
        "managed_game_count": len(all_items),
        "failed_game_count": sum(item["last_run_result"] == "failed" for item in all_items),
        "open_request_count": sum(open_by_game.values()),
    }
    items = [
        item for item in all_items
        if (result is None or item["last_run_result"] == result) and _matches(item["app_id"], q)
    ]
    return {"kpi": kpi, "items": items}


def _game(app_id: int) -> dict:
    return repository.get_game(app_id)


def _matches(app_id: int, q: str | None) -> bool:
    """검색어: 게임 이름(한·영, 대소문자 무시) 일부 또는 app_id 전체."""
    if not q:
        return True
    q = q.strip().lower()
    game = _game(app_id)
    return q == str(app_id) or q in game["name_ko"].lower() or q in game["name_en"].lower()
