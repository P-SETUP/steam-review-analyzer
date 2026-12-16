"""AI가 보낸 게임 데이터(세 파일)를 API 응답 모양으로 바꾸는 코드.

mock 생성 스크립트와 실데이터 반영(나중) 모두 이 패키지를 쓴다. 그래서 mock과 실제 서비스의 계산 규칙이 항상 같다.

- stats.py: 건수·구간·중앙값·장점/주의 같은 계산
- evidence.py: 근거 구절의 원문 위치 찾기 (명세 1-10)
- reference_update.py: 기준 업데이트 날짜 고르기 (Steam 뉴스, 규칙 A)
- publish.py: 위 계산을 모아 게임 하나의 응답 파일(game, analysis, reviews, situations)을 만든다
"""
