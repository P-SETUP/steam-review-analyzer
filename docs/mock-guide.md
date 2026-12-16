# Mock 서버 이용 안내 (v0.3)

백엔드 → 프론트엔드 | 2026-12-14 | 기준 명세: `api-spec.md` v0.3.1

v0.3 mock 서버의 실행 방법과 게임별 데이터 구성을 안내해요. 필드 이름과 타입은 `api-spec.md`를 기준으로 봐 주세요. 이 문서는 "지금 mock 서버로 어떤 화면 상태를 확인할 수 있는가"를 정리해요.

## v0.2 mock에서 바뀐 점

| 바뀐 점 | 내용 |
|---|---|
| 삭제 | `/beginner-guide`, `/complaints` (404), `/games`의 `helpful_reviews`, `/reviews`의 `max_playtime_exclusive`·`topic_id` |
| 새 API | `/api/games/{app_id}/situations` (기준 업데이트를 보여 줄 때만 4번째 묶음 `after_update`가 붙어요) |
| `/games` | `stats_sample`, `reference_update`(기준 업데이트), `steam_score` 추가. 장점·주의 새 규칙 (표본의 5%·최소 10건 이상 + 방향 조건, 2026-12-14) |
| `/analysis` | 구간 3개(`b1`~`b3`), `review_count`, 속성별 `summary`·`tags` |
| `/reviews` | `recommended` 필터, `sentiment=info`, `counts`, `page_size` 최대 100 |
| `/recommendations` | 분석 전 게임(9999002)도 목록에 나와요 (`rank`·`score`·`aspects`가 `null`) |
| 근거 구절 | `evidence`가 `{ text, start, end }` 객체 배열 |

---

## 1. 서버 실행

```bash
cd steam-review-analyzer
pip install -r requirements.txt
uvicorn backend.main:app --reload
```

- 기본 주소: `http://localhost:8000`, API 문서(Swagger): `http://localhost:8000/docs`
- CORS는 `http://localhost:5173`을 허용해요. 다른 포트는 `CORS_ORIGINS="http://localhost:5173,http://localhost:3000"`처럼 지정해 주세요.
- 기본은 mock 모드예요(`DATA_MODE=mock`): mock 게임 전부(AI 실데이터 85개 + 테스트용 가짜 게임 5개).
- 실데이터 모드: `DATA_MODE=real uvicorn backend.main:app --reload`
  - `ai_data/`에 있고 `backend/catalog/`에 상점 정보가 있는 게임만 나와요(2026-12-15 기준 85개). 다른 app_id는 404예요.
  - 응답 모양과 값은 mock 모드의 같은 게임과 똑같아요.
  - 업데이트 요청은 빈 목록에서 시작하고 `backend/data/update_requests.json`에 저장돼요.
  - `ai_data/`가 바뀌면 서버를 다시 켜 주세요(`--reload`는 .py 파일만 감시해요).

## 2. API 목록

| Method | 경로 | 비고 |
|---|---|---|
| GET | `/api/recommendations` | 선호 2·비선호 2 필수 |
| GET | `/api/games/{app_id}` | |
| GET | `/api/games/{app_id}/analysis` | |
| GET | `/api/games/{app_id}/reviews` | `aspect_id` 필수 |
| GET | `/api/games/{app_id}/situations` | **신규** |
| POST | `/api/games/{app_id}/update-requests` | |
| GET | `/api/admin/game-updates` | |
| GET | `/api/admin/update-requests` | |

P1·P2 API(`/api/admin/login`, 요청 상태 조회·변경, `/api/aspects`)는 아직 없어요. 관리자 API는 인증 없이 열려 있어요.

---

## 3. Mock 게임 목록 (90개)

### AI 실데이터 게임 (85개, 2026-12-15 기준)

`ai_data/`의 게임 전부예요. 게임당 리뷰 최대 600건이고(한국어 리뷰가 적은 게임은 그보다 적어요), AI 원본 파일을 실데이터 모드와 **같은 코드**로 바꾼 것이라 mock 모드와 실데이터 모드의 응답이 같아요. AI 담당자가 게임을 더 올리면 이 목록도 늘어나요.

| app_id | 이름 (상점 표시 그대로) | 장점·주의 | 업데이트 이후 표시 | 참고 |
|---|---|---|---|---|
| 1627720 | P의 거짓 | 3·1 | 표시 (2025-06-07, 이후 587건) | 환불 묶음 17건(`is_short`) |
| 1091500 | 사이버펑크 2077 | 3·1 | 표시 (2026-10-22, 이후 123건) | |
| 730 | 카운터 스트라이크 2 | **0**·3 | `before_sample_period` | 무료. 장점 없음. 환불 묶음 6건 |
| 105600 | Terraria | 3·1 | 표시 (2026-11-25, 이후 27건) | |
| 230410 | Warframe | 3·2 | `too_few_after` (이후 7건) | 무료. 환불 묶음 0건 |
| 268910 | Cuphead | 3·**0** | `no_major_update` | 주의 없음 |
| 381210 | Dead by Daylight | **0**·3 | 표시 (2026-11-25, 이후 22건) | 장점 없음 |
| 427520 | Factorio | 2·**0** | `before_sample_period` | 주의 없음 |
| 646570 | Slay the Spire | 1·1 | `before_sample_period` | |
| 814380 | Sekiro™: Shadows Die Twice - GOTY Edition | 2·1 | `no_major_update` | 이름이 긴 경우 |
| 1086940 | Baldur's Gate 3 | 3·**0** | `before_sample_period` | 주의 없음 |
| 1245620 | ELDEN RING | 2·2 | `before_sample_period` | |
| 2246340 | Monster Hunter Wilds | 1·3 | 표시 (2025-12-16, 이후 593건) | |
| 2379780 | Balatro | 1·2 | 표시 (2025-02-25, 이후 452건) | `korean_supported: false` |
| 4115450 | Phantom Blade Zero | 3·3 | `no_major_update` | |
| 264710 | 서브노티카 | 3·3 | `before_sample_period` | |
| 333640 | Caves of Qud | 3·1 | `too_few_after` (이후 0건) | **리뷰 79건**(12년치). 장점·주의 기준이 최소값 10건으로 내려가는 경우. `korean_supported: false` |
| 367520 | Hollow Knight | 3·**0** | `no_major_update` | 주의 없음 |
| 632470 | Disco Elysium - The Final Cut | 3·2 | `before_sample_period` | |
| 683320 | GRIS | 3·3 | `no_major_update` | |
| 1057090 | Ori and the Will of the Wisps | 3·1 | `before_sample_period` | |
| 1158310 | Crusader Kings III | 2·3 | 표시 (2026-11-18, 이후 35건) | |
| 1222670 | The Sims™ 4 | 2·2 | 표시 (2026-03-20, 이후 111건) | 무료. 환불 묶음 2건 |
| 1721470 | Poppy Playtime | 2·3 | `before_sample_period` | 무료 |
| 1794680 | Vampire Survivors | 3·**0** | 표시 (2026-08-28, 이후 95건) | 주의 없음 |
| 2668510 | Red Dead Redemption | 2·3 | `no_major_update` | **리뷰 281건** |
| 3764200 | BIOHAZARD requiem | 3·1 | `no_major_update` | |
| 4019220 | Dressmaker | 2·3 | 표시 (2026-12-01, 이후 24건) | **리뷰 315건** |
| 4225980 | 하늘의 궤적 the 2nd | 3·1 | `no_major_update` | **리뷰 176건**(장점·주의 기준 10건). 환불 묶음 0건 |
| 4530370 | Football Manager 27 | 2·3 | `too_few_after` (이후 13건) | **리뷰 196건**. 환불 묶음 0건 |
| 1938090 | 콜 오브 듀티® | 2·3 | 표시 (2026-10-29, 이후 323건) | 여러 작품을 묶은 통합 앱. 가격은 가장 싼 구매 옵션(모던 워페어 4, 80,000원)을 손으로 넣음 |
| 578080 | 배틀그라운드 | **0**·3 | 표시 (2026-08-12, 이후 291건) | 무료. 장점 없음. 2026-12-14에 더미(480건)에서 실데이터로 바뀜 |
| 570940 | DARK SOULS™: REMASTERED | 3·3 | `no_major_update` | |
| 892970 | Valheim | 3·3 | 표시 (2026-09-09, 이후 319건) | |
| 526870 | Satisfactory | 2·2 | 표시 (2026-06-03, 이후 177건) | |
| 553850 | HELLDIVERS™ 2 | 2·2 | `too_few_after` (이후 7건) | 업데이트 이후 반전 사례로 받은 게임 |
| 3321460 | 붉은사막 Enhanced | 3·3 | 표시 (2026-10-30, 이후 42건) | 업데이트 이후 반전 사례로 받은 게임 |
| 275850 | No Man's Sky | 3·3 | 표시 (2026-10-28, 이후 30건) | 업데이트 이후 반전 사례로 받은 게임 |
| 570 | Dota 2 | **0**·1 | `too_few_after` (이후 1건) | 무료. 장점 없음 |
| 620 | Portal 2 | 3·1 | `no_major_update` |  |
| 227300 | Euro Truck Simulator 2 | 2·1 | 표시 (2026-09-17, 이후 119건) |  |
| 359550 | 톰 클랜시의 레인보우식스 시즈 | **0**·3 | 표시 (2026-10-15, 이후 81건) | 무료. 장점 없음 |
| 391540 | Undertale | 2·**0** | `no_major_update` | 주의 없음 |
| 394360 | Hearts of Iron IV | **0**·3 | 표시 (2026-06-12, 이후 304건) | 장점 없음 |
| 548430 | Deep Rock Galactic | 3·1 | `too_few_after` (이후 5건) |  |
| 728880 | Overcooked! 2 | 1·**0** | `before_sample_period` | 주의 없음 |
| 960170 | DJMAX RESPECT V | 3·3 | 표시 (2026-06-24, 이후 251건) |  |
| 990080 | 호그와트 레거시 | 3·3 | `no_major_update` |  |
| 1142710 | 토탈워: 워해머 3 | 2·3 | 표시 (2026-09-24, 이후 97건) |  |
| 1145350 | Hades II | 3·2 | 표시 (2025-09-26, 이후 510건) |  |
| 1290000 | PowerWash Simulator | 3·3 | 표시 (2024-02-27, 이후 578건) |  |
| 1332010 | Stray | 3·3 | `before_sample_period` |  |
| 1426210 | It Takes Two | 3·**0** | `before_sample_period` | 주의 없음 |
| 1449850 | Yu-Gi-Oh! Master Duel | **0**·3 | 표시 (2026-08-28, 이후 100건) | 무료. 장점 없음 |
| 1551360 | Forza Horizon 5 | 3·3 | `before_sample_period` |  |
| 1623730 | Palworld / 팰월드 | 3·2 | 표시 (2026-07-10, 이후 426건) |  |
| 1778820 | 철권 8 | **0**·3 | `no_major_update` | 장점 없음 |
| 1817070 | Marvel’s Spider-Man Remastered | 3·1 | `no_major_update` |  |
| 2050650 | BIOHAZARD RE:4 | 3·**0** | `before_sample_period` | 주의 없음 |
| 2358720 | 검은 신화: 오공 | 3·3 | `before_sample_period` |  |
| 2669320 | EA SPORTS FC™ 25 | 1·3 | 표시 (2025-06-07, 이후 330건) | 단품 판매 중단(EA Play 구독으로만 이용). 가격은 미제공(`price: null`) |
| 2767030 | 마블 라이벌즈 | 2·3 | `too_few_after` (이후 8건) | 무료 |
| 949230 | Cities: Skylines II | 1·3 | `too_few_after` (이후 7건) | 업데이트 이후 반전 사례로 받은 게임 |
| 2950790 | IRON NEST: Heavy Turret Simulator | 3·2 | `no_major_update` | **리뷰 296건**. 환불 묶음 0건 |
| 1814170 | Lingo | **0·0** | `too_few_after` (이후 4건) | **리뷰 5건**. 거의 모든 요소가 표본 부족. 상황별 묶음도 거의 비어 있음. `korean_supported: false` |
| 1049590 | 이터널 리턴 | 1·3 | 표시 (2026-11-11, 이후 74건) | 무료. 환불 묶음 0건 |
| 108600 | Project Zomboid | 3·3 | 표시 (2026-07-29, 이후 255건) | |
| 1147560 | Skul: The Hero Slayer | 3·1 | `before_sample_period` | |
| 1172470 | Apex 레전드™ | 1·3 | 표시 (2026-09-23, 이후 125건) | 무료. 환불 묶음 0건 |
| 1562700 | 산나비 | 3·**0** | `before_sample_period` | |
| 1716740 | Starfield | 2·3 | 표시 (2026-04-08, 이후 42건) | `korean_supported: false` |
| 1868140 | 데이브 더 다이버 | 3·1 | `before_sample_period` | |
| 1966720 | Lethal Company | 2·1 | 표시 (2026-04-05, 이후 331건) | `korean_supported: false` |
| 1973530 | Limbus Company | 2·1 | `too_few_after` (이후 0건) | 무료. 환불 묶음 0건 |
| 2208920 | Assassin's Creed Valhalla | 1·3 | `no_major_update` | |
| 2344520 | 디아블로® IV | 3·3 | `too_few_after` (이후 8건) | |
| 251570 | 7 Days to Die | 3·3 | 표시 (2026-07-28, 이후 49건) | |
| 271590 | Grand Theft Auto V 레거시 | 1·2 | 표시 (2026-07-15, 이후 252건) | 레거시판은 단독 판매가 없어 가격은 인핸스드(3240220) 정가 36,790원을 손으로 넣음 |
| 289070 | Sid Meier’s Civilization® VI | **0**·**0** | `before_sample_period` | 짧은 리뷰가 많아(600건 중 435건이 요소 평가 없음) 평가가 가장 많은 요소도 26건 → 최소 30건 미달로 장점·주의 없음 |
| 294100 | RimWorld | 2·**0** | `too_few_after` (이후 13건) | |
| 322330 | Don't Starve Together | 2·2 | 표시 (2026-10-23, 이후 102건) | |
| 413150 | Stardew Valley | 2·**0** | `before_sample_period` | |
| 489830 | The Elder Scrolls V: Skyrim Special Edition | 1·3 | `before_sample_period` | `korean_supported: false` |
| 739630 | Phasmophobia | 3·2 | `too_few_after` (이후 3건) | |
| 753640 | Outer Wilds | 3·2 | `no_major_update` | |

- **리뷰가 적은 게임:** Caves of Qud(79건), 하늘의 궤적 the 2nd(176건), Football Manager 27(196건), Red Dead Redemption(281건), IRON NEST(296건), Dressmaker(315건). 리뷰가 5건뿐인 Lingo는 거의 모든 요소가 표본 부족으로 나오는 극단적인 경우예요. 구간·요약·상황별 묶음이 작을 때의 화면을 확인할 수 있어요. 장점·주의 기준은 표본의 5%(올림), 최소 10건이라 이 게임들은 10~16건이에요. 업데이트 이후 최소 건수는 표본 크기와 상관없이 20건이에요(2026-12-14 결정).
- 이름은 한국 Steam 상점에 표시되는 그대로예요(영어 이름이 많아요). P의 거짓, 사이버펑크, CS2, 배틀그라운드만 한글로 다듬어 두었어요.
- 리뷰 원문에 Steam 마크업(`[h2]`, `[b]` 등)과 줄바꿈이 있는 경우가 있어요(예: P의 거짓). 근거 구절 위치는 마크업을 지우기 전 원문 기준이에요.
- 요약은 평가 3건 이상, 태그는 10건 이상인 요소에만 있어요(2026-12-13 변경). 평가 3~9건이라 비율 없이 요약만 있는 요소가 있어요(예: CS2의 `art` 8건, `sound` 4건).

### 그 밖의 mock 게임 (5개)

실데이터가 아니라 화면 상태를 확인하려고 둔 게임이에요. 실데이터 모드에는 나오지 않아요.

| app_id | 이름 | 상태 | 리뷰 | 용도 |
|---|---|---|---|---|
| 9999001 | [테스트] 전체 집계만 있는 게임 | overall_only | 없음 | "상세 분석 준비 중" 화면 |
| 9999002 | [테스트] 아직 분석하지 않은 게임 | not_analyzed | 없음 | "분석 전" 화면, 추천 목록의 순위 없는 게임 |
| 9999003 | [테스트] 패턴 확인용 액션 게임 | ready | 가짜 543건 | 구간 변화, 건수 단계, 예외 경우 |
| 9999004 | [테스트] 협동 생존 게임 | ready | 가짜 543건 | 무료 게임, 주요 업데이트 없음 |
| 9999005 | [테스트] 스토리 어드벤처 게임 | ready | 가짜 543건 | 추천 순위 비교 |

이 5개는 실데이터와 이런 점이 달라요.
- **표본 크기:** 543건이에요(실데이터는 최대 600건). `stats_sample.population_count`도 표본 수와 같게 넣었어요.
- **요약·해시태그:** AI가 만들 문장 자리를 예시 문장으로 채웠어요. `[테스트]` 게임의 요약은 `[테스트]`로 시작해요. 요약 3건·태그 10건 기준은 실데이터와 같아요.
- **상황별 리뷰:** 표본 리뷰 안에서 뽑았어요(실데이터는 그 게임의 한국어 리뷰 전체에서 뽑아요). 뽑는 규칙과 `years_used`는 같아요.
- **Steam 추천 수(`steam_score`):** 예시 값이에요.
- **기준 업데이트:** 가짜 공지에 실데이터와 같은 규칙을 적용했어요.

장점·주의, 대표 리뷰, 구간 경계, 건수는 90개 모두 **같은 코드**로 계산해요. 장점·주의 기준은 표본의 5%(최소 10건), 업데이트 이후 최소 건수는 20건이에요(2026-12-14 결정).

### 게임별로 확인할 수 있는 화면 상태

**578080 배틀그라운드**
- 2026-12-14부터 AI 실데이터(600건)예요. 예전 더미(480건)와 리뷰·건수가 달라요.
- 장점이 `[]`예요. 평가가 기준(600건의 5% = 30건) 이상인 속성이 모두 부정이 더 많아서, 방향 조건 때문에 장점 후보가 없어요.
- 기준 업데이트: 2026-08-12 "PUBG: Playgrounds"(주요 업데이트로 분류된 공지). 표본 600건 중 이후 291건이라 표시해요. `/situations`에 4번째 묶음 `after_update`(30건)가 있어요.
- 개발사 분류가 게임마다 달라요. 이 게임은 매달 올리는 패치 노트에 분류를 붙이지 않아서, 홍보·기능 출시 공지가 '주요 업데이트'가 돼요.

**1627720 P의 거짓**
- 기준 업데이트: 2025-06-07 DLC "Overture" 출시. 표본 600건 중 이전 13건, 이후 587건이라 표시해요. `sort=latest` 목록의 구분선과 `after_update` 묶음을 확인할 수 있어요.

**9999003 패턴 확인용**

| 속성 | 확인할 수 있는 것 |
|---|---|
| `art` | 모든 구간에서 긍정 (긍정률 86/82/88%) |
| `tech` | 모든 구간에서 부정이 높음 (부정률 60/62/66%). 주의는 이 속성 하나뿐 |
| `content` | 마지막 구간에서 크게 하락 (긍정률 70/72/40%) |
| `progression` | 가운데 구간만 낮음 (74/50/74%) |
| `story` | 갈수록 좋아짐 (48/62/76%) |
| `difficulty` | 변화 없음 |
| `sound` | 전체 32건이라 요약·태그는 있지만, `b3` 구간은 6건이라 비율을 숨겨야 함 |
| `price` | 전체 20건 (10~29건). 비율·요약·태그 모두 있음. 장점·주의 후보는 아님 |
| `ops` | 전체 9건 (3~9건). 비율은 숨기고 요약만 있음, `tags`는 `null` |
| `multiplayer` | 0건 (싱글플레이). 요약·태그 `null`. 추천에서 이 속성을 고르면 이 게임은 순위가 `null` |

그 밖에 이런 경우가 들어 있어요.
- 작성 당시 플레이타임이 없는 리뷰 3건: `playtime_at_review_minutes`, `bin_id`가 `null`이에요. 그래서 구간 건수의 합이 전체보다 조금 작아요.
- 근거 구절을 원문에서 못 찾는 경우 1건: 리뷰 `999900300181`의 `control_combat` 긍정 항목이에요. `start`, `end`가 `null`이에요.
- 기타(info) 라벨: `ui`, `tech`에 있어요. `/reviews?aspect_id=ui&sentiment=info`로 볼 수 있어요.
- 입문자 묶음에 환불 리뷰가 섞여 있어요(`situations: ["beginner", "refunded"]`). 환불 배지를 확인할 수 있어요.
- 라벨이 없는 리뷰("갓겜" 등)가 있어요. 상황별 리뷰에서 `aspects: []`예요.

**9999004 협동 생존 (무료)**
- `reference_update`: `date: null`, `hidden_reason: no_major_update` (주요 업데이트로 분류된 공지가 없음). 이전·이후 표시를 숨기는 화면을 확인할 수 있어요.
- 무료 게임이라 환불 묶음이 비어 있어요.

**숨기는 경우 (`reference_update.display: false`)를 확인할 수 있는 게임**

| app_id | `hidden_reason` | 상황 |
|---|---|---|
| 9999003 | `too_few_after` | 주요 업데이트가 표본 끝(2026-11-25)이라 이후 리뷰가 14건. 날짜·제목은 내려와요 |
| 9999004 | `no_major_update` | 주요 업데이트 없음 (`date: null`) |
| 9999005 | `before_sample_period` | 주요 업데이트(2024-03)가 표본 기간보다 앞이라 이전 0건. "리뷰를 모은 기간에는 주요 업데이트가 없었어요 · 마지막 주요 업데이트 …" 문구를 확인할 수 있어요 |

실데이터 게임에도 세 경우가 모두 있어요(위 AI 실데이터 표의 '업데이트 이후 표시' 열). 예: Warframe `too_few_after`(이후 7건), ELDEN RING `before_sample_period`, Cuphead `no_major_update`.

**9999005 스토리 어드벤처**
- 스토리·그래픽·사운드가 강하고, 콘텐츠 양·가격이 약해요. 9999004와 성향이 달라서 추천 순위가 바뀌는 걸 확인할 수 있어요.

**9999001, 9999002 상태 확인용**

| app_id | `/games` | `/analysis`, `/situations` | `/reviews` | `/recommendations` |
|---|---|---|---|---|
| 9999001 (overall_only) | 전체 필드 (장점·주의 포함, `reference_update`는 `null`) | 데이터 필드 `null` | `total: 0`, `counts` 모두 0 | 순위 있음. 고른 속성 중 0건이 있으면 순위 `null` |
| 9999002 (not_analyzed) | 기본 정보만, 분석 필드 `null` | 데이터 필드 `null` | `total: 0`, `counts` 모두 0 | 목록 끝, `rank`·`score`·`aspects`가 `null` |

---

## 4. 업데이트 요청은 서버 메모리에 저장돼요

- 관리자 화면의 게임 업데이트 목록(`/api/admin/game-updates`)은 mock 모드에서 손으로 만든 9개 게임(578080, 1627720, 1091500, 730, 9999001~9999005)만 있어요. 그 밖의 AI 게임 81개는 이 목록에 없어요. 실데이터 모드에서는 85개 게임이 모두 나와요.

- POST로 만든 요청은 바로 `/api/admin/update-requests` 목록과 `/api/admin/game-updates`의 `open_request_count`에 반영돼요.
- **서버를 다시 켜면(`--reload` 재시작 포함) 시작 상태로 돌아가요.**

| app_id | 시작 상태 |
|---|---|
| 578080, 1627720, 9999002 | 미처리 요청 있음 → POST하면 200 + `is_duplicate: true`, `request_id: null` |
| 그 밖의 게임 전부 | 미처리 요청 없음 → POST하면 201 + 새 요청 |

---

## 5. 빠르게 확인해 보는 법

```bash
curl "http://localhost:8000/api/games/1627720"
curl "http://localhost:8000/api/games/9999003/analysis"
curl "http://localhost:8000/api/games/9999003/situations"
curl "http://localhost:8000/api/games/1627720/reviews?aspect_id=difficulty&sort=latest&page_size=20"
curl "http://localhost:8000/api/games/9999003/reviews?aspect_id=control_combat&recommended=true&page_size=1"
curl "http://localhost:8000/api/recommendations?positive=story,art&negative=tech,price"
```

백엔드 테스트(mock이 명세와 맞는지, API가 명세대로 응답하는지)는 저장소 최상위에서 `pytest`로 실행해요.

mock 데이터를 다시 만들 때는 `python scripts/make_mocks.py`를 실행해요.
