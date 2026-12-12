"""근거 구절 위치(evidence.py), 기준 업데이트(reference_update.py), AI 데이터 검증(publish.validate) 단위 테스트."""

import pytest

from backend.pipeline.evidence import locate
from backend.constants import MIN_AFTER_UPDATE_COUNT
from backend.pipeline.reference_update import evaluate, pick_major_update


def js_slice(text: str, start: int, end: int) -> str:
    """JS의 text.slice(start, end)와 같은 결과 (UTF-16 코드 단위)."""
    return text.encode("utf-16-le")[start * 2:end * 2].decode("utf-16-le")


# ---------- 근거 구절 위치 (명세 1-10) ----------

def test_locate_plain():
    text = "초반은 좋은데 보스가 너무 재밌어서 밤새 했어요"
    span = locate(text, "보스가 너무 재밌어서")
    assert js_slice(text, span["start"], span["end"]) == span["text"] == "보스가 너무 재밌어서"


def test_locate_ignores_whitespace_difference():
    """AI는 공백을 하나로 정리해서 보낸다. 원문의 줄바꿈·연속 공백과 달라도 찾고, text는 원문 그대로 준다."""
    text = "[h2]총평[/h2]\n타격감이\n  정말 좋아요"
    span = locate(text, "타격감이 정말 좋아요")
    assert span["text"] == "타격감이\n  정말 좋아요"
    assert js_slice(text, span["start"], span["end"]) == span["text"]


def test_locate_counts_emoji_as_two_js_units():
    text = "😀😀 그래픽이 예뻐요"
    span = locate(text, "그래픽이 예뻐요")
    assert span["start"] == 5  # 이모지 2개 × 2 + 공백 1. 파이썬 인덱스라면 3
    assert js_slice(text, span["start"], span["end"]) == "그래픽이 예뻐요"


def test_locate_first_occurrence():
    assert locate("좋아요 그리고 좋아요", "좋아요")["start"] == 0


def test_locate_not_found_keeps_text_and_null_positions():
    assert locate("원문", "없는 구절") == {"text": "없는 구절", "start": None, "end": None}


# ---------- 기준 업데이트 (명세 3-2) ----------

def event(title: str, type_: int, date: int) -> dict:
    return {"gid": str(date), "title": title, "type": type_, "date": date}


def test_pick_latest_major_update_before_cutoff():
    events = [
        event("DLC launch", 14, 100),
        event("Big update", 14, 200),
        event("Next big update", 14, 300),      # 수집 시각 이후
        event("Patch Notes 1.2", 12, 250),      # 소규모 패치 → 주요 업데이트가 아님
        event("Monthly news", 28, 260),
        event("Minor update", 13, 270),         # 일반 업데이트도 아님
    ]
    assert pick_major_update(events, cutoff=280) == {"date": 200, "title": "Big update"}
    assert pick_major_update(events) == {"date": 300, "title": "Next big update"}


def test_no_major_update_is_none():
    assert pick_major_update([event("Patch Notes", 12, 100), event("news", 28, 200)]) is None
    assert pick_major_update([]) is None


def times(before: int, after: int, at: int = 1000) -> list[int]:
    return [at - 1 - i for i in range(before)] + [at + i for i in range(after)]


def test_evaluate_displays_when_after_enough():
    ref = evaluate({"date": 1000, "title": "t"}, times(before=5, after=MIN_AFTER_UPDATE_COUNT))
    assert (ref["before_count"], ref["after_count"]) == (5, MIN_AFTER_UPDATE_COUNT)
    assert ref["display"] is True and ref["hidden_reason"] is None


def test_evaluate_review_at_exact_date_counts_as_after():
    ref = evaluate({"date": 1000, "title": "t"}, [999, 1000])
    assert (ref["before_count"], ref["after_count"]) == (1, 1)


def test_evaluate_hides_when_after_too_few_but_keeps_date():
    ref = evaluate({"date": 1000, "title": "t"}, times(before=100, after=MIN_AFTER_UPDATE_COUNT - 1))
    assert ref["display"] is False and ref["hidden_reason"] == "too_few_after"
    assert ref["date"] == 1000 and ref["title"] == "t"


def test_evaluate_hides_when_update_is_older_than_sample():
    """표본 전체가 '이후'가 되는 경우. 이전이 몇 건뿐인 경우는 숨기지 않는다."""
    ref = evaluate({"date": 1000, "title": "t"}, times(before=0, after=600))
    assert ref["display"] is False and ref["hidden_reason"] == "before_sample_period" and ref["date"] == 1000
    assert evaluate({"date": 1000, "title": "t"}, times(before=1, after=599))["display"] is True


def test_evaluate_without_update():
    ref = evaluate(None, times(10, 10))
    assert ref == {"date": None, "title": None, "before_count": None, "after_count": None,
                   "display": False, "hidden_reason": "no_major_update"}


# ---------- AI 데이터 검증 (publish.validate) ----------

def _ai_game(rows: list[dict]) -> dict:
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
    from mock_lib import make_ai_game  # noqa: E402
    meta = {s: {"count": 0, "years_used": 1, "short": True} for s in ("beginner", "top_playtime", "refunded")}
    return make_ai_game(1, rows, meta, headline="h", description="d", collected_at=2_000_000_000,
                        steam_score={}, population_count=len(rows), summaries={})


def _row(rid: str, *labels: tuple[str, str]) -> dict:
    return {"recommendationid": rid, "appid": 1, "review": "타격감 좋아요", "timestamp_created": 1_900_000_000,
            "author_playtime_at_review": 60, "aspects": [{"code": c, "label": l, "evidence": ["타격감 좋아요"]} for c, l in labels]}


def test_validate_accepts_matching_counts():
    from backend.pipeline.publish import validate
    rows = [_row("1", ("control_combat", "긍정")), _row("2")]
    validate(_ai_game(rows), rows, [])


def test_validate_rejects_count_mismatch_and_other_games():
    from backend.pipeline.publish import validate
    rows = [_row("1", ("control_combat", "긍정"))]
    ai = _ai_game(rows)
    ai["aspect_summaries"][0]["counts"]["positive"] = 5
    with pytest.raises(ValueError, match="control_combat 건수가 다름"):
        validate(ai, rows, [])
    with pytest.raises(ValueError, match="다른 게임"):
        validate(_ai_game(rows), rows + [{**_row("2"), "appid": 2}], [])
