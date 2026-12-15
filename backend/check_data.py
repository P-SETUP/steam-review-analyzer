"""실데이터(ai_data + catalog)를 서버와 같은 코드로 읽어 보고, 반영되지 않는 게임이 있으면 알려 준다.

사용: python -m backend.check_data
- AI_DATA_DIR·CATALOG_DIR 환경변수를 주면 그 경로를 검사한다 (서버와 같은 설정 규칙, backend/config.py).
- 끝 코드 0: 모든 게임이 반영됨 / 1: 문제 있음 (이유는 [real] 로그와 마지막 요약에 나온다).
- 파일을 읽기만 한다. 실행 중인 서버에는 영향이 없고, 새 데이터는 서버를 다시 켜야 반영된다.

기준은 pytest의 test_all_ai_data_games_are_loaded와 같다:
ai_data의 앱 번호 폴더가 전부 읽히고, 게임마다 Steam 공지 스냅샷이 있어야 한다.
"""

import logging
import sys

from backend import real_data
from backend.config import AI_DATA_DIR, CATALOG_DIR


def main() -> int:
    # real_data가 남기는 [real] 경고·오류 로그를 화면에 보이게 한다
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    print(f"AI_DATA_DIR = {AI_DATA_DIR}\nCATALOG_DIR = {CATALOG_DIR}\n")

    if not AI_DATA_DIR.is_dir():
        print(f"실패: AI_DATA_DIR 폴더가 없어요 ({AI_DATA_DIR})")
        return 1

    folders = [p.name for p in AI_DATA_DIR.iterdir() if p.is_dir()]
    app_ids = sorted(int(name) for name in folders if name.isdigit())
    bad_names = sorted(name for name in folders if not name.isdigit())
    loaded = real_data.games()  # 서버가 쓰는 함수 그대로. 문제 있는 게임은 여기서 빠지고 로그가 남는다

    not_loaded = [i for i in app_ids if i not in loaded]
    no_events = [i for i in loaded if not (CATALOG_DIR / "steam_events" / f"{i}.json").exists()]

    print(f"\n앱 번호 폴더 {len(app_ids)}개 중 {len(loaded)}개 반영")
    problems = [
        ("앱 번호가 아닌 폴더", bad_names),
        ("반영 안 된 게임 (이유는 위 [real] 로그)", not_loaded),
        ("Steam 공지 스냅샷 없음 → 기준 업데이트 숨김 (scripts/fetch_steam_events.py)", no_events),
    ]
    failed = False
    for title, items in problems:
        if items:
            failed = True
            print(f"- {title}: {items}")
    if not app_ids:
        failed = True
        print("- 게임 폴더가 하나도 없어요")

    print("결과: 문제 있음" if failed else "결과: 이상 없음")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
