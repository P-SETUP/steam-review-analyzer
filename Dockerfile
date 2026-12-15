# SETUP 백엔드(FastAPI) 이미지
# - 코드(backend/)만 담는다. AI 분석 데이터(ai_data)는 이미지에 넣지 않고 실행할 때 연결(마운트)한다.
#   → 데이터가 바뀌어도 이미지를 다시 빌드할 필요 없이 컨테이너만 다시 켜면 된다.
# - mocks/와 catalog/는 backend/ 안에 있어 함께 들어간다 (mock 모드용, catalog 기본값).
# 사용법은 docs/deploy.md
FROM python:3.15-slim

# 파이썬이 .pyc를 만들지 않고, 로그를 버퍼 없이 바로 출력하게 한다 (docker logs에 즉시 보이도록)
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# 의존성을 코드보다 먼저 설치한다. 코드만 바뀌면 이 단계는 캐시를 재사용해 빌드가 빨라진다
COPY requirements.txt .
RUN pip install -r requirements.txt

COPY backend/ backend/

# root가 아닌 사용자로 실행한다. /state는 업데이트 요청 파일을 둘 곳 (compose에서 볼륨을 연결)
RUN useradd --create-home --uid 10001 app && mkdir -p /state && chown app /state
USER app

# 컨테이너 안의 기본 설정. 실행할 때 -e 또는 docker-compose.yml에서 바꾼다
# AI_DATA_DIR: 이 경로에 ai_data를 연결해야 real 모드가 게임을 찾는다
# CATALOG_DIR은 지정하지 않으면 이미지 안의 backend/catalog를 쓴다
ENV DATA_MODE=mock \
    AI_DATA_DIR=/data/ai_data \
    UPDATE_REQUESTS_FILE=/state/update_requests.json \
    PORT=8000
EXPOSE 8000

# /health로 살아 있는지 확인한다. real 모드는 켜질 때 데이터를 읽느라 몇 초 걸리므로 start-period를 넉넉히 둔다
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
    CMD python -c "import os, urllib.request; urllib.request.urlopen('http://127.0.0.1:%s/health' % os.environ.get('PORT', '8000'), timeout=4)"

# 클라우드는 PORT 환경변수로 포트를 정해 주는 경우가 많아 그 값을 쓴다.
# 워커는 1개로 고정: 실데이터 캐시와 업데이트 요청 목록이 프로세스 메모리에 있어서 여러 개면 서로 어긋난다
CMD ["sh", "-c", "exec uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1"]
