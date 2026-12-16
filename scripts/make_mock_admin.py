"""관리자 mock (명세 3-7, 3-8). 실행 기록과 요청은 실데이터에 없어서 모두 손으로 만든 가상 값이다.

- admin/game-updates.json: 게임별 수집·분석 실행 기록. 이름·반영 시각(last_published_at)은 넣지 않는다.
  서버가 game.json에서 가져오므로 games API와 값이 어긋나지 않는다.
- admin/update-requests.json: 서버를 켤 때 들어 있는 요청 목록(시작 상태). POST로 만든 요청은 메모리에만 더해진다.

FE가 확인할 수 있게 넣은 경우
- 1627720: 마지막 실행이 실패 → 수집 성공 시각·반영 시각은 이전 성공 값을 유지 (v21 3-6)
- 9999002: 한 번도 실행하지 않은 게임 → last_run_result null, recent_runs []
- 578080: 미처리 요청이 있음 → 이 게임에 POST하면 중복 응답(200, is_duplicate: true)
- 9999001: 미처리 요청이 없음 → POST하면 새 요청(201)

실행 순서: make_mocks.py가 마지막에 이 스크립트를 실행한다 (게임 목록을 확인한다)
"""

import json

from mock_lib import MOCKS_GAMES, game_ids

ADMIN_DIR = MOCKS_GAMES.parent / "admin"


def run(run_at: str, result: str, new_review_count: int = 0, error_summary: str | None = None) -> dict:
    return {"run_at": run_at, "result": result, "new_review_count": new_review_count, "error_summary": error_summary}


# 실행 기록 (최신순). last_published_at은 game.json 값과 맞춘다:
# 578080 2026-12-04T18:15, 1627720·1091500·730 2026-12-13T11:00, 9999001 2026-12-05T09:00, 9999002 null
GAME_UPDATES = [
    {
        "app_id": 578080,
        "last_collected_at": "2026-12-04T17:45:00+09:00",
        "last_new_review_count": 120,
        "last_run_result": "success",
        "recent_runs": [
            run("2026-12-04T17:30:00+09:00", "success", 120),
            run("2026-11-27T17:30:00+09:00", "success", 85),
            run("2026-11-20T17:30:00+09:00", "success", 64),
        ],
    },
    {
        "app_id": 1627720,
        "last_collected_at": "2026-12-12T05:28:45+09:00",  # 실패한 12-13이 아니라 마지막 성공 시각 (AI games.json collected_at)
        "last_new_review_count": 42,
        "last_run_result": "failed",
        "recent_runs": [
            run("2026-12-13T03:00:00+09:00", "failed", 0, "Steam 리뷰 수집 응답 시간 초과"),
            run("2026-12-12T05:20:00+09:00", "success", 42),
            run("2026-12-05T05:20:00+09:00", "success", 37),
        ],
    },
    # AI 실데이터 게임: last_collected_at = AI games.json의 collected_at
    {
        "app_id": 1091500,
        "last_collected_at": "2026-12-13T01:10:14+09:00",
        "last_new_review_count": 671,
        "last_run_result": "success",
        "recent_runs": [run("2026-12-13T01:00:00+09:00", "success", 671)],
    },
    {
        "app_id": 730,
        "last_collected_at": "2026-12-12T23:30:10+09:00",
        "last_new_review_count": 652,
        "last_run_result": "success",
        "recent_runs": [run("2026-12-12T23:20:00+09:00", "success", 652)],
    },
    {
        "app_id": 9999001,
        "last_collected_at": "2026-12-05T08:40:00+09:00",
        "last_new_review_count": 30,
        "last_run_result": "success",
        "recent_runs": [run("2026-12-05T08:30:00+09:00", "success", 30)],
    },
    {
        "app_id": 9999002,
        "last_collected_at": None,
        "last_new_review_count": 0,
        "last_run_result": None,
        "recent_runs": [],
    },
    # 화면 확인용 가짜 ready 게임 (synthetic_games.py). 첫 실행에서 리뷰 543개를 반영한 것으로 둔다
    *[
        {
            "app_id": app_id,
            "last_collected_at": f"2026-12-06T{hour}:20:00+09:00",
            "last_new_review_count": 543,
            "last_run_result": "success",
            "recent_runs": [run(f"2026-12-06T{hour}:00:00+09:00", "success", 543)],
        }
        for app_id, hour in ((9999003, "11"), (9999004, "12"), (9999005, "12"))
    ],
]

# 요청 목록. 같은 게임에 미처리(pending·progress) 요청은 최대 1개 (서버가 중복을 막으므로)
UPDATE_REQUESTS = [
    ("2b6f1c3e-8a4d-4f0e-9c71-5d2e8f3a1b04", 578080, "2026-12-06T21:10:00+09:00", "pending"),
    ("7d9e2a10-3c5b-4e8f-a1d6-0f4b9c2e7a58", 1627720, "2026-12-06T09:20:00+09:00", "progress"),
    ("c41a8e57-6f2d-4b93-8e0a-2d7c5f1b9e36", 9999002, "2026-12-07T08:05:00+09:00", "pending"),
    ("e8035b6d-1a7c-4d2e-b9f4-6c3a0e8d5f21", 578080, "2026-12-02T14:00:00+09:00", "done"),
    ("4f7c9d2b-0e6a-4185-a3c8-9b1e5d7f2a63", 1627720, "2026-12-01T11:30:00+09:00", "done"),
    ("9a2e6b4f-5d1c-4a70-8f3e-1c8b6d0a4e97", 9999001, "2026-11-28T16:45:00+09:00", "done"),
]

known = set(game_ids())
for app_id in [g["app_id"] for g in GAME_UPDATES] + [r[1] for r in UPDATE_REQUESTS]:
    assert app_id in known, f"mocks/games/{app_id}/game.json이 없음"

requests = [
    {"request_id": rid, "app_id": app_id, "requested_at": at, "requester_type": "anonymous", "status": status}
    for rid, app_id, at, status in UPDATE_REQUESTS
]

for name, data in (("game-updates.json", GAME_UPDATES), ("update-requests.json", requests)):
    path = ADMIN_DIR / name
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("wrote", path.relative_to(path.parents[3]), len(data), "items")
