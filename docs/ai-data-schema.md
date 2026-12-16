# 실데이터 전달 명세 v1 (AI → 백엔드)

2026-12-12 · 답변 대상: `ai-data-request.md` (2026-12-10)

AI 쪽에서 백엔드로 보낼 데이터와 그 형식을 정리했어요. 요청서 대부분은 그대로 따르고, **팀 논의로 바뀐 부분**은 1장에 모았어요.

## 요약

| 파일 | 내용 | 레코드 |
|---|---|---|
| `reviews_stats.json` | 통계용 표본 600건 (라벨 포함) | 리뷰 1개 = 객체 1개 |
| `reviews_situations.json` | 상황별 리뷰: 입문자·상위 1%·환불 각 최대 30건 (라벨 포함) | 리뷰 1개 = 객체 1개 + `situations` |
| `games.json` | 게임 소개, 속성별 요약·해시태그, 추천율, 표본 정보 | 게임 1개 = 객체 1개 |

- 세 파일 모두 **JSON 배열**이고 UTF-8이에요. 게임마다 세 파일을 한 벌씩 보내요.
- 리뷰 레코드는 **README v0.8 서비스 레코드 형식 그대로**예요. `aspects`의 코드만 15개로 바뀌었어요(5장).
- 가격·장르·사양·지원 언어·패드 지원은 요청서대로 **백엔드가 직접** 가져와요. 추천율은 리뷰를 수집할 때 함께 받아지니 AI 쪽에서 보내요.

---

## 1. 요청서와 달라진 점

| # | 요청서 | 바뀐 내용 | 이유 |
|---|---|---|---|
| 1 | 묶음 구분은 `games.json`의 ID 목록 | **파일로 구분**해요. 600건과 상황별 리뷰는 서로 다른 파일 | 통계는 `reviews_stats.json`만 읽으면 돼서 상황별 리뷰가 섞일 위험이 없어요 |
| 2 | 탐색용 B: 도움됨 상위(추천/비추천), 플레이타임 상위, 환불 | 상황별 리뷰: **입문자, 플레이타임 상위 1%, 환불** | 상황별 리뷰 페이지 기획에 맞춤. '도움됨 상위' 묶음은 없어요 |
| 3 | 리뷰 폭탄 구간 제외 | **포함** | 최근 여론도 그 게임의 평가라서 포함하기로 했어요 |
| 4 | 무료로 받은 리뷰 제외 | **포함** (`received_for_free` 값은 그대로 보냄) | 0.7%뿐이고, 확인한 범위에서는 오히려 추천 비율이 낮아서 후하게 평가한다는 근거가 없었어요. **백엔드에서 `true`를 빼지 말아 주세요** |
| 5 | 통계용 A: 최근 1년, 모자라면 있는 만큼 | 최근 1년에서 무작위 600건. **모자라면 1년씩 과거로 넓혀** 600건을 채워요 | 오래된 게임이나 리뷰가 적은 게임도 600건을 확보하려고요. 실제 범위는 `games.json`에 적어요 |
| 6 | 업데이트 때 새 리뷰만 보냄 | **매번 세 파일 전체를 다시 보내요** (게임별 통째 교체) | 게임당 700건 이하라 전체를 보내는 쪽이 단순해요 |
| 7 | 속성 16개 (`other` 포함) | **15개, `other` 없음** (라벨링 기준 v0.9.7) | 프론트 코드표에서 `other`를 빼 주세요 |
| 8 | 장점·주의 문장은 형식 미정 | `games.json`의 `aspect_summaries`에 **속성마다 요약 1문장 + 해시태그** | 4장 참고 |

---

## 2. 전달·업데이트 방식

- 게임마다 세 파일을 보내요. 여러 게임을 한 번에 보낼 때도 게임별로 세 파일씩이에요.
- 기본 키는 `recommendationid`(문자열)예요.
- **같은 리뷰가 두 리뷰 파일에 모두 들어갈 수 있어요.** 라벨링은 한 번만 하므로 두 파일의 내용이 같아요. ID로 저장하면 덮어써질 뿐이에요.
- 시각은 모두 **Unix 초(UTC)**, 플레이타임은 모두 **분**이에요.

---

## 3. 리뷰 파일

### 3-1. `reviews_stats.json` (600건)

README v0.8 2장의 서비스 레코드와 같아요.

| 필드 | 타입 | 설명 |
|---|---|---|
| `recommendationid` | string | 리뷰 ID (기본 키) |
| `appid` | int | 게임 ID |
| `review` | string | 리뷰 원문. 줄바꿈과 Steam 마크업(`[h2]`, `[b]`, `[spoiler]`)이 그대로 있어요 |
| `voted_up` | bool | 추천 여부 |
| `timestamp_created` | int | 작성 시각 |
| `timestamp_updated` | int | 수정 시각 |
| `author_playtime_at_review` | int \| null | 작성 당시 플레이타임(분). **값이 없으면 `null`** (0으로 바꾸지 않아요) |
| `author_playtime_forever` | int | 현재 총 플레이타임(분) |
| `author_playtime_last_two_weeks` | int | 최근 2주 플레이타임(분) |
| `author_num_games_owned` | int | 보유 게임 수 |
| `author_num_reviews` | int | 작성 리뷰 수 |
| `votes_up` | int | "도움이 됨" 수 |
| `votes_funny` | int | "재미있음" 수 |
| `comment_count` | int | 댓글 수 |
| `weighted_vote_score` | float | Steam 유용성 점수 |
| `steam_purchase` | bool | Steam에서 직접 구매 |
| `received_for_free` | bool | 무료로 받음 (**제외하지 않고 보내요**) |
| `refunded` | bool | 환불 |
| `aspects` | array | 속성별 라벨 (5장). 속성 언급이 없으면 `[]` |

- 요청서 2-1의 '빼지 말아 달라'는 네 열(`refunded`, `timestamp_updated`, `author_playtime_forever`, `received_for_free`)은 모두 들어 있어요.
- 닉네임, steamid, 프로필 URL, 아바타는 **수집 단계에서 버려서** 어느 파일에도 없어요.
- 원문의 욕설·비하 표현은 **수정하지 않고** 그대로 보내요. 가릴지는 화면에서 정해 주세요.

### 3-2. `reviews_situations.json` (상황별)

3-1의 필드에 **`situations` 하나만** 더해요.

| 필드 | 타입 | 설명 |
|---|---|---|
| `situations` | string[] | 이 리뷰가 속한 상황 묶음. `beginner`, `top_playtime`, `refunded` 중 하나 이상 |

| 값 | 화면 이름(예시) | 기준 |
|---|---|---|
| `beginner` | 입문자 | 작성 당시 플레이타임 **2시간(120분) 미만** |
| `top_playtime` | 플레이타임 상위 1% | 그 게임의 한국어 리뷰 작성자 중 **작성 당시** 플레이타임 상위 1% |
| `refunded` | 환불한 유저 | `refunded: true`, 플레이타임과 무관 (2시간이 넘은 환불도 포함) |

- 한 리뷰가 여러 묶음에 속하면 목록에 모두 적어요. 예: 1시간 플레이하고 환불한 유저는 `["beginner", "refunded"]`. **화면에서는 입문자 묶음에 '환불' 배지를 붙여 주세요.**
- 묶음마다 **최대 30건**이에요. 30건이 안 되는 게임이 있어요(5장 예시: P의 거짓 환불 17건). 무료 게임은 환불 묶음이 비어 있을 수 있어요.
- 정렬은 `beginner` → `top_playtime` → `refunded`, 묶음 안에서는 최신순이에요.
- 상황별 리뷰는 **통계에 쓰지 말아 주세요.** 조건으로 골라낸 리뷰라 긍정률이 치우쳐요.

```json
{
  "recommendationid": "243407435",
  "appid": 1627720,
  "review": "소울라이크 첫 입문작인데 패링 타이밍을 못 잡아서 환불했어요 ...",
  "voted_up": false,
  "timestamp_created": 1796824233,
  "timestamp_updated": 1796824233,
  "author_playtime_at_review": 84,
  "author_playtime_forever": 84,
  "author_playtime_last_two_weeks": 84,
  "author_num_games_owned": 91,
  "author_num_reviews": 6,
  "votes_up": 0,
  "votes_funny": 0,
  "comment_count": 0,
  "weighted_vote_score": 0.5,
  "steam_purchase": true,
  "received_for_free": false,
  "refunded": true,
  "aspects": [
    {"code": "difficulty", "label": "부정", "evidence": ["패링 타이밍을 못 잡아서 환불했어요"]}
  ],
  "situations": ["beginner", "refunded"]
}
```

(값은 형식 설명용 예시예요.)

---

## 4. `games.json`

게임마다 객체 하나, 배열로 감싸서 보내요.

```json
[{
  "appid": 1627720,
  "name": "P의 거짓 (Lies of P)",
  "headline": "피노키오 이야기를 어둡게 재해석한 소울라이크 액션 RPG",
  "description": "벨 에포크 시대를 닮은 도시 크라트에서 인형 P가 되어, 폭주한 인형들과 싸우며 제페토를 찾아 나서는 게임이에요. 무기를 조합하고 의수를 바꿔 가며 까다로운 보스에 도전해요.",
  "collected_at": 1797020925,
  "steam_score": {
    "korean": {"positive": 5354, "negative": 435, "total": 5789, "desc": "Very Positive"},
    "all":    {"positive": 78362, "negative": 7225, "total": 85587, "desc": "Very Positive"}
  },
  "aspect_summaries": [
    {
      "code": "control_combat",
      "name": "조작·전투",
      "summary": "퍼펙트 가드의 손맛과 묵직한 타격감이 호평받지만, 구르기 판정은 아쉽다는 의견이 많아요.",
      "tags": {"positive": ["#퍼펙트가드", "#타격감"], "negative": ["#구르기판정"]},
      "n": 112,
      "counts": {"positive": 61, "neutral": 14, "negative": 37, "info": 9},
      "sample_short": false
    },
    {
      "code": "multiplayer",
      "name": "멀티플레이·유저 환경",
      "summary": null,
      "tags": null,
      "n": 4,
      "counts": {"positive": 1, "neutral": 0, "negative": 3, "info": 0},
      "sample_short": true
    }
  ],
  "stats_sample": {
    "count": 600,
    "period_from": 1735212206,
    "period_to": 1797001530,
    "window_from": 1733948925,
    "window_to": 1797020925,
    "years_used": 2,
    "population_count": 1676,
    "min_mentions_for_summary": 30
  },
  "situations": {
    "beginner":     {"count": 30, "rule": "작성 당시 플레이타임 120분 미만", "years_used": 2, "short": false},
    "top_playtime": {"count": 30, "rule": "한국어 리뷰 작성 당시 플레이타임 상위 1%", "years_used": 3, "short": false, "threshold_minutes": 11640},
    "refunded":     {"count": 17, "rule": "refunded = true, 플레이타임 무관", "years_used": 4, "short": true}
  },
  "filter": {
    "fetched": 5786,
    "invalid_short": 848,
    "invalid_spam": 5,
    "kept_short_with_keyword": 40,
    "review_bombs_included": true,
    "received_for_free_included": true
  },
  "labeling": {"prompt_version": "v0.9.7", "codes": ["control_combat", "rules", "…"]}
}]
```

`stats_sample`, `situations`, `filter`, `steam_score`의 숫자는 2026-12-12에 P의 거짓을 실제로 수집한 값이에요. `aspect_summaries`의 문장, 태그, 건수는 형식 설명용 예시예요.

### 필드

| 키 | 타입 | 설명 |
|---|---|---|
| `appid` | int | 게임 ID |
| `name` | string | 스팀 한국어 상점 이름 |
| `headline` | string | **LLM 생성.** 게임이 어떤 게임인지 한 문장. 리뷰 평가는 들어가지 않아요 |
| `description` | string | **LLM 생성.** 게임 소개 2~3문장, "~해요" 말투. 스팀 상점 소개문이 재료예요 |
| `collected_at` | int | 수집 시각 |
| `steam_score.korean` | object | 한국어 리뷰 전체의 추천·비추천 수, 총수, 스팀 평가 문구. **리뷰 폭탄 기간 포함** |
| `steam_score.all` | object | 전체 언어 기준 같은 값 |
| `aspect_summaries` | array | **15개 속성 전부**가 코드표 순서로 들어 있어요 (아래 표) |
| `stats_sample.count` | int | 600건 표본 수. 끝까지 모아도 모자라면 600보다 작아요 |
| `stats_sample.period_from` / `period_to` | int | 표본에 실제로 들어간 리뷰의 가장 오래된 / 최신 작성 시각 |
| `stats_sample.window_from` / `window_to` | int | 표본을 뽑은 대상 기간 (수집 시각 기준 `years_used`년 전 ~ 수집 시각) |
| `stats_sample.years_used` | int | 표본을 채우려고 넓힌 햇수. 1이면 최근 1년만 썼어요 |
| `stats_sample.population_count` | int | 대상 기간에 무효 필터를 통과한 리뷰 수 (600건을 뽑기 전 모집단). 화면 문구 "최근 N년 리뷰 M건 중 600건"에 쓰면 돼요 |
| `stats_sample.min_mentions_for_summary` | int | 요약을 만드는 최소 언급 수 (30) |
| `situations.<묶음>.count` | int | 그 묶음 리뷰 수 (`reviews_situations.json`에서 그 묶음을 가진 레코드 수와 같아요) |
| `situations.<묶음>.short` | bool | 끝까지 모아도 30건이 안 됐으면 `true` |
| `situations.top_playtime.threshold_minutes` | int | 상위 1% 기준 시간(분). 화면 문구 "194시간 이상 플레이한 유저"에 쓰면 돼요 |
| `filter` | object | 무효 필터 결과 (6장). 요청서 6장 ①의 '필터 전후 건수'예요 |
| `labeling.prompt_version` | string | 라벨링 기준 버전 |

### `aspect_summaries` 항목

| 키 | 타입 | 설명 |
|---|---|---|
| `code` | string | 속성 코드 (5장) |
| `name` | string | 속성 한글 이름 (프론트 코드표와 같아요) |
| `summary` | string \| null | **LLM 생성.** 600건에서 그 속성을 평가한 근거 문장으로 만든 요약 **한 문장**. 표본 부족이면 `null` |
| `tags.positive` | string[] | 긍정 쪽 세부 주제 해시태그 0~2개 (`#` 포함) |
| `tags.negative` | string[] | 부정 쪽 세부 주제 해시태그 0~2개 |
| `n` | int | 600건 중 그 속성을 **평가한**(긍정·보통·부정) 리뷰 수 |
| `counts` | object | 600건 중 라벨별 리뷰 수 (`info`는 감정 없는 정보 안내) |
| `sample_short` | bool | `n`이 30 미만이면 `true`. 이때 `summary`, `tags`는 `null`이에요 |

- 해시태그는 **게임마다 LLM이 새로 만들어요.** 고정 목록이 없어서 게임끼리 같은 이름이라는 보장이 없어요. 필터나 검색 키로 쓰지 말고 표시용으로만 써 주세요.
- 한쪽 평가가 거의 없으면(근거 3문장 미만) 그쪽 태그 목록은 `[]`예요.
- 리뷰마다 해시태그를 붙이지는 않아요.
- `n`과 `counts`는 600건의 `aspects`로 백엔드가 직접 계산한 값과 같아야 해요. 다르면 알려 주세요.

---

## 5. `aspects`와 속성 코드 (라벨링 기준 v0.9.7)

`aspects` 항목 형식은 README v0.8과 같아요.

```json
{"code": "tech", "label": "부정", "evidence": ["패치 이후 프레임 드랍이 심해졌어요"]}
```

| 키 | 설명 |
|---|---|
| `code` | 속성 코드 15개 중 하나 |
| `label` | `긍정` / `보통` / `부정` / `기타` (기타 = 감정 없는 정보·팁) |
| `evidence` | 근거 문장 1~3개. **리뷰 원문의 부분 문자열**이에요(공백만 하나로 정리). 원문 하이라이트에 쓸 수 있어요 |

- 한 리뷰에서 같은 `code`는 한 번만 나와요. 예외는 감정 평가와 `기타`가 함께 있을 때예요(두 항목).
- 항목은 아래 코드표 순서로 정렬되어 있고, 같은 코드면 감정 항목이 먼저예요.

| 범주 | 코드 | 이름 |
|---|---|---|
| 플레이 | `control_combat` | 조작·전투 |
| 플레이 | `rules` | 규칙·전략 |
| 플레이 | `difficulty` | 난이도 |
| 플레이 | `balance` | 밸런스·운 |
| 플레이 | `content` | 콘텐츠 |
| 플레이 | `progression` | 성장·진행 속도 |
| 플레이 | `world` | 맵·월드 |
| 표현 | `story` | 스토리·세계관·캐릭터 |
| 표현 | `art` | 그래픽·아트 |
| 표현 | `sound` | 사운드·분위기 |
| 기술 | `tech` | 최적화·버그·서버 |
| 이용 환경 | `ui` | UI·편의·안내 |
| 이용 환경 | `multiplayer` | 멀티플레이·유저 환경 |
| 이용 환경 | `ops` | 업데이트·운영 |
| 이용 환경 | `price` | 가격·과금 |

**v0.8과 달라진 점:** `other`(그 외 요소)가 없어졌어요. 나머지 15개 코드 이름은 같아요.

---

## 6. 수집·선별 기준 (화면·문서용)

### 공통
- 스팀 한국어 리뷰(`koreana`)를 최신순으로 받아요. **리뷰 폭탄 기간 포함**.
- 같은 리뷰 ID가 두 번 들어오면 하나로 합쳐요.

### 무효 리뷰 (600건과 상황별 모두 적용)

| 판정 | 기준 |
|---|---|
| 제외 | 완성된 한글이 5자 미만 (전부 외국어이거나 `ㅋㅋ`, 이모티콘뿐인 리뷰) |
| 예외로 남김 | 한글 1~4자라도 속성 단어가 있으면 남김 (예: "렉", "핵 ㅈㄴ 많음") |
| 제외 | 글자 도배·복붙 아트: 그림 문자를 지우고 반복 문구를 한 번으로 줄였을 때 한글이 5자 미만 |
| 남김 | 이모티콘이나 외국어 단어가 섞인 리뷰, 다른 사람이 쓴 같은 문장, 무료로 받은 리뷰, 욕설 |

- 판정할 때만 문장을 줄여 보고, **보내는 원문은 고치지 않아요.**
- 총평만 있는 리뷰("갓겜")는 무효가 아니에요. 라벨링에서 `aspects: []`가 돼요. 빈 상태 화면이 필요해요.

### 600건 표본
1. 최근 1년 유효 리뷰가 600건 이상이면 그 안에서 **무작위 600건**.
2. 모자라면 최근 1년은 전부 쓰고, 그 전 1년에서 모자란 만큼만 무작위로 채워요. 2년, 3년… 끝까지 넓혀요.
3. 끝까지 모아도 모자라면 있는 만큼 전부 써요.

### 상황별 리뷰 (묶음마다 최대 30건)
600건과 **같은 규칙**(최근 1년에서 무작위, 모자라면 1년씩 넓힘)으로 뽑아요. 600건에 이미 뽑힌 리뷰도 뽑힐 수 있어요.

---

## 7. 요청서 6장 질문에 대한 답

| # | 질문 | 답 |
|---|---|---|
| ① | 공통 품질 필터 기준, 필터 전후 건수 | 6장 기준이에요. 게임별 건수는 `games.json`의 `filter`에 넣어요. 예: P의 거짓 받은 5,786건 → 짧음 848건, 도배 5건 제외 |
| ② | `population_count`를 정확히 셀 수 있나 | 네. 대상 기간의 리뷰를 전부 받아서 필터를 돌린 뒤 세요. 다만 기간이 1년보다 길 수 있어요(`years_used`) |
| ③ | B 유형별 개수 N | 상황별 묶음마다 **최대 30건**이에요. 묶음 구성은 1장 2번처럼 바뀌었어요 |
| ④ | 목록은 매번 전체, 리뷰는 새 것만 | **세 파일 모두 매번 전체**를 보내요(2장). 이미 보낸 리뷰를 따로 기억하지 않아요 |
| ⑤ | `headline`·`description`, 장점·주의 문장 | 모두 AI 쪽에서 만들어요. 장점·주의 문장은 `aspect_summaries`(속성마다 요약 1문장 + 긍정·부정 해시태그)로 보내요 |
| ⑥ | 실데이터 규모와 첫 전달 일정 | 서비스 게임 목록: **(작성 필요)** · 첫 전달: **(작성 필요)**. 제안대로 첫 전달은 게임 2~3개로 형식부터 맞춰 봐요 |

**참고 질문 답변:** 장점·단점 상세의 "세부 요인"은 `aspect_summaries`의 해시태그로 대신할 수 있어요. "체감 난이도"는 `difficulty` 속성의 요약과 라벨 비율로 보여 줄 수 있어요. 별도 데이터는 없어요.

---

## 8. 백엔드 처리 시 주의

- `received_for_free: true`인 리뷰를 **빼지 말아 주세요** (1장 4번).
- 통계(긍정률, 구간, 중앙값)는 **`reviews_stats.json`만** 써 주세요.
- 속성 감성 비율은 README v0.8 4장처럼 `긍정 / (긍정 + 보통 + 부정)`으로 계산하고 건수(n)를 함께 보여 주세요. `기타`는 분모에서 빼요.
- 스팀 추천율은 `steam_score`를 쓰고, 600건의 `voted_up` 비율과 섞지 말아 주세요. 600건 비율은 표본이라 실제와 조금 달라요.
- `author_playtime_at_review`가 `null`인 리뷰는 플레이타임 계산에서 빼 주세요.
- 원문에 Steam 마크업, 욕설, 외국어 문장이 섞여 있어요. 화면 처리는 백엔드·프론트에서 정해 주세요.
