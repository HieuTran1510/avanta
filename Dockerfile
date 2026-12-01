FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HOST=0.0.0.0 \
    PORT=8765 \
    OPEN_BROWSER=0
WORKDIR /app

# This app currently uses the Python standard library; PostgreSQL auth is not yet ported.
COPY . /app
RUN useradd --system --uid 10001 --create-home appuser \
    && mkdir -p /var/lib/tracuu \
    && chown -R appuser:appuser /app /var/lib/tracuu
USER appuser
EXPOSE 8765
CMD ["python", "app.py"]
