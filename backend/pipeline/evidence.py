"""근거 구절의 원문 위치 찾기 (명세 1-10).

AI는 근거 구절을 "리뷰 원문의 부분 문자열(공백만 하나로 정리)"로 보낸다.
그래서 원문에서는 같은 자리에 줄바꿈이나 공백 여러 개가 있을 수 있다. 공백 차이를 무시하고 찾는다.

위치는 JS 문자열 인덱스(UTF-16 코드 단위)로 준다. 파이썬 문자열 인덱스(코드 포인트)와 달리
이모지처럼 BMP 밖의 글자는 2로 센다. 그래야 FE에서 review.text.slice(start, end)가 맞는다.
"""

import re


def _utf16_len(s: str) -> int:
    return len(s.encode("utf-16-le")) // 2


def locate(text: str, phrase: str) -> dict:
    """{"text", "start", "end"}. 찾으면 text는 원문에서 잘라 낸 그대로, 못 찾으면 start·end가 None.

    같은 구절이 여러 번 나오면 처음 나온 위치를 준다. end는 미포함.
    """
    words = phrase.split()
    if words:
        pattern = r"\s+".join(re.escape(w) for w in words)
        m = re.search(pattern, text)
        if m:
            return {
                "text": m.group(0),
                "start": _utf16_len(text[:m.start()]),
                "end": _utf16_len(text[:m.end()]),
            }
    return {"text": phrase, "start": None, "end": None}


def locate_all(text: str, phrases: list[str]) -> list[dict]:
    return [locate(text, p) for p in phrases]
