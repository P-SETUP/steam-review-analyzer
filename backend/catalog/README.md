# backend/catalog

실데이터 모드(`DATA_MODE=real`)에서 AI 파일(`ai_data/{app_id}/`)에 없는 재료를 둔다. mock 생성(`scripts/make_mocks.py`)도 같은 파일을 쓴다.

| 파일 | 내용 | 만드는 법 |
|---|---|---|
| `games.json` | 게임별 상점 정보(`store`)와 반영 시각(`published_at`) | `python scripts/fetch_store_info.py` (Steam 상점 API). 못 가져온 게임만 손으로 추가 |
| `steam_events/{app_id}.json` | Steam 공지 목록 (기준 업데이트 선택용) | `python scripts/fetch_steam_events.py {app_id}` |

## 새 게임 추가 순서

1. AI 담당자가 `ai_data/{app_id}/`에 세 파일을 올린다.
2. `git pull` 등으로 그 파일을 이 브랜치에 받는다. AI 원본은 고치지 않는다.
3. `python scripts/fetch_store_info.py`
   - `ai_data/`에는 있는데 `games.json`에 없는 게임의 상점 정보를 추가한다. 이미 있는 항목은 건드리지 않는다.
   - 먼저 `--dry-run`으로 결과를 볼 수 있다. 값을 못 채운 게임은 이유와 함께 건너뛴다 → 손으로 추가.
   - 가격을 손으로 넣을 때(선례, 근거는 `docs/mock-guide.md` 게임 표의 참고 칸에 남긴다):
     - 여러 작품을 묶은 앱 → 그 앱 페이지에서 가장 싼 구매 옵션의 정가 (콜 오브 듀티 1938090)
     - 이 판본은 따로 팔지 않고 같은 게임의 다른 판본을 판다 → 그 판본의 정가 (GTA V 레거시 271590 → 인핸스드)
     - 단품 판매가 끝나 구독으로만 할 수 있다 → 가격 미제공 `"price": null` (EA SPORTS FC 25 2669320)
   - 이름은 한국 상점에 표시되는 그대로다(영어 이름인 게임이 많다). 다듬고 싶으면 `games.json`에서 고친다.
4. 3번이 마지막에 출력하는 명령을 실행한다: `python scripts/fetch_steam_events.py {app_id …}`
5. 서버를 다시 켠다. 상점 정보가 없거나 파일이 명세와 다르면 그 게임만 빠지고 서버 로그에 `[real]`로 이유가 남는다.
6. `python scripts/make_mocks.py` (catalog와 ai_data에 모두 있는 게임은 mock에도 자동으로 들어간다)
7. `pytest` (`test_all_ai_data_games_are_loaded`가 상점 정보·공지 파일이 빠진 게임을 알려 준다)
