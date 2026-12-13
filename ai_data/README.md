# AI 분석 데이터 (AI 담당자 → 백엔드)

게임마다 폴더 하나, 안에 세 파일을 둡니다. 폴더 이름은 Steam 앱 번호예요.

```
ai_data/
  1627720/            ← 앱 번호 (한글 게임명 X)
    games.json
    reviews_stats.json
    reviews_situations.json
```

- 파일 이름과 형식은 `docs/ai-data-schema.md` 그대로예요. zip으로 묶지 않아요.
- 게임을 다시 분석하면 **같은 폴더의 세 파일을 통째로 덮어써요.** (일부만 고치지 않아요)
- `games.json`의 `appid`와 폴더 이름이 같아야 해요.
- 올릴 때는 `data/ai` 같은 별도 브랜치에서 PR로 보내 주세요.
