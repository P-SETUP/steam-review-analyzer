"""Steam 상점 정보를 받아 backend/catalog/games.json에 새 게임 항목을 추가한다.

실데이터 모드는 ai_data/{app_id}/(AI 파일)와 catalog/games.json(상점 정보)이 둘 다 있는 게임만 보여 준다.
AI 담당자가 새 게임을 올리면 이 스크립트로 상점 정보를 채운다.

- Steam 상점의 공개 API(appdetails)를 쓴다. 키가 필요 없고 보내는 값은 게임 번호뿐이다.
  한국 상점·한국어(cc=kr, l=koreana)로 한 번, 영어 이름을 위해 영어(l=english)로 한 번 부른다.
- 이미 catalog에 있는 게임은 건드리지 않는다 (손으로 다듬은 값을 덮어쓰지 않기 위해).
- 값을 못 채우는 게임(상점 정보 없음, 유료인데 가격 없음, 최소 사양 없음)은 지어내지 않고 건너뛴다.
  건너뛴 이유가 출력되니, 필요하면 games.json에 손으로 넣는다.
- published_at(반영 시각)은 스크립트를 실행한 시각(한국 시간)이다.

필드를 만드는 규칙
- name_ko: 한국어 상점 이름. 끝에 "(영어 이름)"이 붙어 있으면 뗀다. 예) "P의 거짓 (Lies of P)" → "P의 거짓"
- genres: 상점의 장르 그대로
- play_modes: 상점 분류(categories)로 정한다 → 싱글플레이 / 온라인 멀티 / 온라인 협동 / 로컬 멀티 / 멀티플레이
- price: 정가(할인 전, initial). 무료 게임은 0
- korean_supported: 지원 언어에 "한국어"가 있으면 true (인터페이스·자막·음성 구분 없음, 명세 3-2)
- gamepad_support: 컨트롤러 일부·완벽 지원이면 true
- requirements: PC 사양의 운영 체제 / 프로세서 / 메모리 / 그래픽 / 저장 공간을 " / "로 잇는다

실행
  python scripts/fetch_store_info.py              # ai_data에는 있는데 catalog에 없는 게임 전부
  python scripts/fetch_store_info.py 105600 730   # 지정한 게임만 (catalog에 이미 있으면 건너뜀)
  python scripts/fetch_store_info.py --dry-run    # 파일에 쓰지 않고 결과만 출력
"""

import html
import json
import re
import ssl
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

try:  # python.org 설치본은 시스템 인증서를 못 찾는 경우가 있어, 프로젝트에 설치된 certifi가 있으면 쓴다
    import certifi
    SSL_CONTEXT = ssl.create_default_context(cafile=certifi.where())
except ImportError:
    SSL_CONTEXT = None

REPO = Path(__file__).resolve().parent.parent
CATALOG_FILE = REPO / "backend" / "catalog" / "games.json"
AI_DATA_DIR = REPO / "ai_data"
URL = "https://store.steampowered.com/api/appdetails"
KST = timezone(timedelta(hours=9))
REQUEST_GAP_SECONDS = 1.5  # 상점 API는 짧은 시간에 많이 부르면 막힌다

# Steam 상점 분류(categories) id → 플레이 방식. 응답 순서는 이 목록 순서
PLAY_MODES = [
    ("싱글플레이", {2}),            # 싱글 플레이어
    ("온라인 멀티", {36, 20}),       # 온라인 PvP, MMO
    ("온라인 협동", {38}),           # 온라인 협동
    ("로컬 멀티", {24, 37, 39, 47, 48}),  # 화면 분할, 로컬·LAN PvP/협동
]
GENERIC_MULTI = 1  # 멀티플레이어 (온라인·로컬 구분 없음). 위 분류가 하나도 없을 때만 "멀티플레이"로 쓴다
GAMEPAD_CATEGORIES = {18, 28}  # 컨트롤러 일부 지원, 컨트롤러 완벽 지원
REQUIREMENT_LABELS = ("운영 체제", "프로세서", "메모리", "그래픽", "저장 공간")
# 사양 항목명 → REQUIREMENT_LABELS 중 하나. 개발사가 영어로 직접 쓴 경우도 있다 (예: Terraria)
LABEL_ALIASES = {
    "운영 체제": "운영 체제", "os": "운영 체제",
    "프로세서": "프로세서", "processor": "프로세서", "cpu": "프로세서",
    "메모리": "메모리", "memory": "메모리", "ram": "메모리",
    "그래픽": "그래픽", "graphics": "그래픽", "video card": "그래픽", "video": "그래픽",
    "저장 공간": "저장 공간", "storage": "저장 공간", "hard disk space": "저장 공간", "hard drive": "저장 공간",
}


class Skip(Exception):
    """이 게임은 값을 다 채울 수 없어 건너뛴다."""


def fetch(app_id: int, lang: str) -> dict:
    query = urllib.parse.urlencode({"appids": app_id, "cc": "kr", "l": lang})
    with urllib.request.urlopen(f"{URL}?{query}", timeout=30, context=SSL_CONTEXT) as res:
        body = json.load(res)[str(app_id)]
    if not body.get("success"):
        raise Skip("Steam 상점에 정보가 없음 (한국 상점에서 안 팔거나 비공개)")
    return body["data"]


def name_ko(korean_name: str, english_name: str) -> str:
    suffix = f" ({english_name})"
    return korean_name[: -len(suffix)] if korean_name.endswith(suffix) else korean_name


def play_modes(category_ids: set[int]) -> list[str]:
    modes = [name for name, ids in PLAY_MODES if category_ids & ids]
    if GENERIC_MULTI in category_ids and not any(m != "싱글플레이" for m in modes):
        modes.append("멀티플레이")
    return modes


def price(data: dict) -> dict:
    if data.get("is_free"):
        return {"is_free": True, "amount": 0, "currency": "KRW"}
    overview = data.get("price_overview")
    if not overview or overview.get("currency") != "KRW":
        raise Skip("유료 게임인데 원화 가격이 없음")
    return {"is_free": False, "amount": overview["initial"] // 100, "currency": "KRW"}


def requirement_text(raw_html: str) -> str | None:
    """사양 목록(<li>"항목: 값"</li>)에서 정해 둔 항목만 골라 REQUIREMENT_LABELS 순서대로 " / "로 잇는다.

    Steam이 번역한 한국어 항목명("프로세서:")과, 개발사가 직접 쓴 영어 항목명("Processor:")을 모두 읽는다.
    """
    found: dict[str, str] = {}
    for item in re.findall(r"<li>(.*?)</li>", raw_html, re.S):
        text = " ".join(html.unescape(re.sub(r"<[^>]+>", " ", item)).split())
        label, sep, value = text.partition(":")
        key = LABEL_ALIASES.get(label.strip().lower())
        if sep and key and value.strip() and key not in found:
            found[key] = value.strip()
    return " / ".join(found[k] for k in REQUIREMENT_LABELS if k in found) or None


def requirements(data: dict) -> dict:
    pc = data.get("pc_requirements")
    pc = pc if isinstance(pc, dict) else {}  # 정보가 없으면 빈 리스트로 온다
    minimum = requirement_text(pc.get("minimum", ""))
    if minimum is None:
        raise Skip("PC 최소 사양이 없음")
    return {"minimum": minimum, "recommended": requirement_text(pc.get("recommended", ""))}


def store_info(app_id: int) -> dict:
    ko = fetch(app_id, "koreana")
    time.sleep(REQUEST_GAP_SECONDS)
    en = fetch(app_id, "english")
    category_ids = {c["id"] for c in ko.get("categories", [])}
    return {
        "name_ko": name_ko(ko["name"], en["name"]),
        "name_en": en["name"],
        "image_url": ko["header_image"],
        "genres": [g["description"] for g in ko.get("genres", [])],
        "play_modes": play_modes(category_ids),
        "price": price(ko),
        "korean_supported": "한국어" in (ko.get("supported_languages") or ""),
        "gamepad_support": ko.get("controller_support") in ("full", "partial") or bool(category_ids & GAMEPAD_CATEGORIES),
        "requirements": requirements(ko),
    }


def ai_data_app_ids() -> list[int]:
    return sorted(int(p.name) for p in AI_DATA_DIR.iterdir() if p.is_dir() and p.name.isdigit())


def main(argv: list[str]) -> None:
    dry_run = "--dry-run" in argv
    ids = [int(a) for a in argv if a != "--dry-run"] or ai_data_app_ids()
    catalog = json.loads(CATALOG_FILE.read_text(encoding="utf-8"))
    published_at = datetime.now(KST).replace(microsecond=0).isoformat()

    added, skipped = [], []
    for app_id in ids:
        if str(app_id) in catalog:
            print(f"{app_id}: 이미 catalog에 있음 → 건너뜀")
            continue
        try:
            store = store_info(app_id)
        except Skip as reason:
            skipped.append((app_id, str(reason)))
            print(f"{app_id}: 건너뜀 - {reason}")
            continue
        catalog[str(app_id)] = {"store": store, "published_at": published_at}
        added.append(app_id)
        print(f"{app_id}: {store['name_ko']} | {' · '.join(store['genres'])} | {' · '.join(store['play_modes'])} "
              f"| {'무료' if store['price']['is_free'] else store['price']['amount']} | 한국어 {store['korean_supported']} "
              f"| 패드 {store['gamepad_support']}")
        time.sleep(REQUEST_GAP_SECONDS)

    if added and not dry_run:
        CATALOG_FILE.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"\n추가 {len(added)}개{' (dry-run: 파일에 쓰지 않음)' if dry_run else ''}, 건너뜀 {len(skipped)}개")
    if added and not dry_run:
        print("다음: python scripts/fetch_steam_events.py " + " ".join(map(str, added)))


if __name__ == "__main__":
    main(sys.argv[1:])
