"""화면에 보여 줄 리뷰 한 건을 고르는 규칙. 사람이 고르지 않고 이 규칙으로만 고른다.

쓰는 곳: 게임 홈의 "가장 유용한 리뷰"(추천·비추천 각 1건), 장점·주의의 대표 리뷰.
mock 생성 스크립트와 실데이터 처리가 같은 함수를 써서, mock과 실제 서비스의 선정 기준이 항상 같다.

입력은 AI 쪽에서 받는 서비스 레코드(reference_v08 형식: recommendationid, review, votes_up, timestamp_created, aspects …)다.

규칙
1. Steam "도움이 됨" 수(votes_up)가 많은 순
2. 명확하게 쓸 수 없는 리뷰만 뺀다
   - 빈 리뷰: Steam 마크업과 공백을 지우면 남는 글자가 없음
   - 중복 리뷰: 같은 게임에 같은 내용(공백 정리 후)이 이미 있으면, 가장 먼저 쓴 1건만 남긴다
   - 명백한 스팸·광고: 링크(URL·도메인)가 들어 있음
   - 삭제된 리뷰: Steam에서 지워진 리뷰는 수집 데이터에 오지 않으므로 따로 검사하지 않는다
3. 욕설은 기준이 아니다. 욕설이 있어도 빼지 않는다
4. 남은 리뷰 중 도움됨 수가 가장 많은 1건. 동률이면 최신 리뷰(작성 시각), 그래도 같으면 review_id가 큰 쪽
"""

import re
from collections.abc import Callable, Iterable

# Steam 마크업: [b], [/b], [h1], [url=...], [*] 등
_MARKUP = re.compile(r"\[/?[a-zA-Z0-9*]+(?:=[^\]]*)?\]")
_SPACES = re.compile(r"\s+")
# 링크: http(s)://, www., 흔한 도메인 끝, 디스코드 초대 주소
_LINK = re.compile(r"https?://|www\.|discord\.gg|\b[\w-]+\.(?:com|net|org|kr|gg|io|co|me|ly)\b", re.IGNORECASE)


def normalize_text(text: str) -> str:
    """마크업을 지우고 공백을 하나로 줄인 본문. 빈 리뷰·중복 판정에 쓴다."""
    return _SPACES.sub(" ", _MARKUP.sub(" ", text)).strip()


def is_spam(text: str) -> bool:
    return bool(_LINK.search(text))


def usable_reviews(rows: Iterable[dict]) -> list[dict]:
    """한 게임의 리뷰 중 규칙 2를 통과한 리뷰. 순서는 바꾸지 않는다."""
    rows = list(rows)
    first_by_text: dict[str, dict] = {}
    for r in sorted(rows, key=lambda r: (r["timestamp_created"], int(r["recommendationid"]))):
        first_by_text.setdefault(normalize_text(r["review"]), r)
    keep = {id(r) for r in first_by_text.values()}
    return [
        r for r in rows
        if id(r) in keep and normalize_text(r["review"]) and not is_spam(r["review"])
    ]


def helpful_order_key(r: dict) -> tuple:
    """도움됨 많은 순 → 최신 순 → review_id 큰 순. reverse=True로 정렬한다."""
    return (r["votes_up"], r["timestamp_created"], int(r["recommendationid"]))


def most_helpful(rows: Iterable[dict], condition: Callable[[dict], bool] = lambda r: True) -> dict | None:
    """규칙 2를 통과하고 condition을 만족하는 리뷰 중 규칙 4로 1건. 없으면 None."""
    candidates = [r for r in usable_reviews(rows) if condition(r)]
    return max(candidates, key=helpful_order_key, default=None)


def has_label(code: str, label: str) -> Callable[[dict], bool]:
    """대표 리뷰 조건: 그 속성에 그 감성 라벨(긍정·부정 …)이 붙은 리뷰."""
    return lambda r: any(a["code"] == code and a["label"] == label for a in r["aspects"])
