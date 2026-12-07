"""리뷰 선정 규칙 (backend/services/review_selection.py) 단위 테스트."""

from backend.services.review_selection import has_label, most_helpful, usable_reviews


def review(rid: str, text: str, votes: int, created: int = 1_000, voted_up: bool = True, aspects=None) -> dict:
    return {"recommendationid": rid, "review": text, "votes_up": votes, "timestamp_created": created,
            "voted_up": voted_up, "aspects": aspects or []}


def test_most_votes_wins():
    rows = [review("1", "좋아요", 3), review("2", "별로예요", 10), review("3", "그냥요", 5)]
    assert most_helpful(rows)["recommendationid"] == "2"


def test_tie_prefers_newest_then_larger_id():
    rows = [review("1", "가", 7, created=100), review("2", "나", 7, created=300), review("3", "다", 7, created=200)]
    assert most_helpful(rows)["recommendationid"] == "2"
    rows = [review("5", "가", 7, created=100), review("9", "나", 7, created=100)]
    assert most_helpful(rows)["recommendationid"] == "9"


def test_profanity_is_not_excluded():
    rows = [review("1", "핵 대응 안 하는 개같은 운영 진짜 토나오네", 181), review("2", "무난해요", 3)]
    assert most_helpful(rows)["recommendationid"] == "1"


def test_empty_review_excluded_including_markup_only():
    rows = [review("1", "   \r\n ", 50), review("2", "[h1][/h1][b] [/b]", 40), review("3", "괜찮아요", 1)]
    assert most_helpful(rows)["recommendationid"] == "3"


def test_duplicate_keeps_only_the_earliest():
    rows = [review("1", "최고의 게임", 2, created=100), review("2", "최고의  게임\n", 90, created=500)]
    assert [r["recommendationid"] for r in usable_reviews(rows)] == ["1"]
    assert most_helpful(rows)["recommendationid"] == "1"


def test_spam_with_link_excluded():
    for text in ("골드 싸게 팝니다 www.example.com", "https://bit.ly/abc 방문", "디코 discord.gg/abcd 오세요", "cheap-gold.net 접속"):
        rows = [review("1", text, 100), review("2", "재밌어요", 1)]
        assert most_helpful(rows)["recommendationid"] == "2", text


def test_normal_sentences_are_not_spam():
    rows = [review("1", "3.5시간 했는데 1.0 버전보다 나아요. 소울류 입문작.", 5)]
    assert most_helpful(rows)["recommendationid"] == "1"


def test_condition_and_none_when_no_candidate():
    rows = [review("1", "가", 9, voted_up=False), review("2", "나", 1, aspects=[{"code": "art", "label": "긍정", "evidence": ["나"]}])]
    assert most_helpful(rows, lambda r: r["voted_up"])["recommendationid"] == "2"
    assert most_helpful(rows, has_label("art", "긍정"))["recommendationid"] == "2"
    assert most_helpful(rows, has_label("tech", "부정")) is None
