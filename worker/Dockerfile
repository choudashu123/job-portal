FROM python:3.12-slim

WORKDIR /app
COPY pyproject.toml ./
COPY importer ./importer
COPY seeds ./seeds

RUN pip install --no-cache-dir ".[db]" \
  && useradd --create-home worker \
  && chown -R worker:worker /app

USER worker

CMD ["python", "-m", "importer.cli", "--sync-db"]
