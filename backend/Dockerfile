# RAKSHA AI Backend — Production Dockerfile
FROM python:3.12-slim

WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential libpq-dev && \
    rm -rf /var/lib/apt/lists/*

# Install Python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Copy application code
COPY . .

# Environment variables (set at runtime)
ENV DATABASE_URL=sqlite:///./raksha_ai.db
ENV SECRET_KEY=dev-insecure-change-me
ENV ENVIRONMENT=production
ENV FRONTEND_URL=http://localhost:5173
ENV ALLOWED_ORIGINS=http://localhost:5173

# Expose API port
EXPOSE 8000

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health')" || exit 1

# Run the app (use gunicorn/uvicorn in production)
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
