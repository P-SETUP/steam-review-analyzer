"""Steam 공지(이벤트)를 받아 backend/catalog/steam_events/{app_id}.json에 저장한다 (git에 올려 팀이 같은 스냅샷을 쓴다).

기준 업데이트 날짜(reference_update)를 고르는 재료다. 고르는 규칙은 backend/pipeline/reference_update.py.

- Steam 상점의 공지 목록 API(ajaxgetpartnereventspageable)를 쓴다. 키가 필요 없고 보내는 값은 게임 번호뿐이다.
  공식 문서가 없는 주소라 바뀌거나 막힐 수 있다. 실패하면 이 게임은 공지 없음으로 보고 기준 날짜를 비운다.
- 공지마다 개발사가 붙인 분류(event_type)가 온다: 14 = 주요 업데이트, 13 = 일반 업데이트, 12 = 소규모 패치, 28 = 일반 소식.
- 최근 공지부터 100건씩 받고, 주요 업데이트가 2건 이상 나오면 멈춘다(최대 10쪽). 분류를 안 붙이는 게임은 끝까지 받는다.
- 필요한 값만 저장한다: gid, title, type, date(Unix 초, 공지를 올린 시각).

실행: python scripts/fetch_steam_events.py 578080 1627720
"""

import json
import ssl
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

try:  # python.org 설치본은 시스템 인증서를 못 찾는 경우가 있어, 프로젝트에 설치된 certifi가 있으면 쓴다
    import certifi
    SSL_CONTEXT = ssl.create_default_context(cafile=certifi.where())
except ImportError:
    SSL_CONTEXT = None

OUT_DIR = Path(__file__).resolve().parent.parent / "backend" / "catalog" / "steam_events"
URL = "https://store.steampowered.com/events/ajaxgetpartnereventspageable/"
PAGE_SIZE = 100
MAX_PAGES = 10
MAJOR_EVENT_TYPE = 14
STOP_AFTER_MAJOR = 2


def fetch_page(app_id: int, offset: int) -> list[dict]:
    query = urllib.parse.urlencode({"clan_accountid": 0, "appid": app_id, "offset": offset,
                                    "count": PAGE_SIZE, "l": "english"})
    with urllib.request.urlopen(f"{URL}?{query}", timeout=30, context=SSL_CONTEXT) as res:
        return json.load(res)["events"]


def trim(event: dict) -> dict:
    posted = (event.get("announcement_body") or {}).get("posttime") or event["rtime32_start_time"]
    return {"gid": event["gid"], "title": event["event_name"], "type": event["event_type"], "date": posted}


def fetch(app_id: int) -> list[dict]:
    events: list[dict] = []
    for page in range(MAX_PAGES):
        batch = fetch_page(app_id, page * PAGE_SIZE)
        events += [trim(e) for e in batch]
        if len(batch) < PAGE_SIZE or sum(e["type"] == MAJOR_EVENT_TYPE for e in events) >= STOP_AFTER_MAJOR:
            break
        time.sleep(0.5)
    return events


def save(app_id: int, events: list[dict]) -> Path:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    path = OUT_DIR / f"{app_id}.json"
    path.write_text(json.dumps(events, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return path


if __name__ == "__main__":
    for app_id in map(int, sys.argv[1:]):
        events = fetch(app_id)
        print("wrote", save(app_id, events), len(events), "events,",
              sum(e["type"] == MAJOR_EVENT_TYPE for e in events), "major")
