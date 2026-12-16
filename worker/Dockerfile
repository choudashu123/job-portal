FROM python:3.12-slim

WORKDIR /app
COPY pyproject.toml ./
COPY importer ./importer
COPY seeds ./seeds

RUN useradd --create-home worker && chown -R worker:worker /app
USER worker

CMD ["python", "-m", "importer.cli", "--seed", "seeds/sample_sources.json", "--dry-run"]
