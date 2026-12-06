# Image-analysis service (FastAPI). Build context: services/inference
#   docker build -t safelybuild-inference services/inference
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
# libglib2.0-0 and libgomp1: shared libraries used by OpenCV (headless) and scikit-learn/scikit-image
RUN apt-get update \
 && apt-get install -y --no-install-recommends libglib2.0-0 libgomp1 \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt

# Code, plug-ins, the schedule-forecast package and the committed model files (see .dockerignore)
COPY . .

RUN useradd --system --uid 10001 --home-dir /app inference && chown -R inference /app
USER inference

EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=6 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=4).status == 200 else 1)"
CMD ["uvicorn", "service:app", "--host", "0.0.0.0", "--port", "8000"]
