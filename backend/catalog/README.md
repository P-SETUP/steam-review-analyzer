# backend/catalog

실데이터 모드(`DATA_MODE=real`)에서 AI 파일(`ai_data/{app_id}/`)에 없는 재료를 둔다. mock 생성(`scripts/make_mocks.py`)도 같은 파일을 쓴다.

| 파일 | 내용 | 만드는 법 |
|---|---|---|
| `games.json` | 게임별 상점 정보(`store`)와 반영 시각(`published_at`) | Steam 상점(한국)에서 확인해 손으로 추가 |
| `steam_events/{app_id}.json` | Steam 공지 목록 (기준 업데이트 선택용) | `python scripts/fetch_steam_events.py {app_id}` |

## 새 게임 추가 순서

1. AI 담당자가 `ai_data/{app_id}/`에 세 파일을 올린다.
2. `games.json`에 그 app_id 항목을 추가한다 (기존 항목과 같은 모양).
3. `python scripts/fetch_steam_events.py {app_id}`
4. 서버를 다시 켠다. 상점 정보가 없거나 파일이 명세와 다르면 그 게임만 빠지고 서버 로그에 `[real]`로 이유가 남는다.
5. (mock에도 넣으려면) `python scripts/make_mocks.py`
