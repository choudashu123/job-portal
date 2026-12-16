"""Cross-source deduplication & precedence engine (PRD v2.1 §9.1)."""
from __future__ import annotations

import hashlib
import re

from importer.models import NormalizedJob

SOURCE_PRECEDENCE = {
    "employer": 100,
    "greenhouse": 80,
    "lever": 80,
    "ashby": 80,
    "smartrecruiters": 80,
    "workable": 75,
    "keka": 75,
    "schema_org": 60,
    "ncs": 50,
    "aggregator": 20,
}


def _norm(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", (value or "").lower()).strip()


def compute_fingerprint(company_name: str, title: str, primary_city: str) -> str:
    key = f"{_norm(company_name)}|{_norm(title)}|{_norm(primary_city)}"
    return hashlib.sha256(key.encode("utf-8")).hexdigest()[:24]


def compute_content_hash(title: str, description_text: str, apply_url: str) -> str:
    payload = f"{title.strip()}\n{description_text.strip()}\n{apply_url.strip()}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def dedupe_jobs(jobs: list[NormalizedJob]) -> list[NormalizedJob]:
    """Keep highest-precedence record per (company, title, primary_city) fingerprint."""
    best: dict[str, NormalizedJob] = {}
    for job in jobs:
        job.fingerprint = job.fingerprint or compute_fingerprint(job.company_name, job.title, job.primary_city)
        job.content_hash = job.content_hash or compute_content_hash(job.title, job.description_text, job.apply_url)

        existing = best.get(job.fingerprint)
        if existing is None:
            best[job.fingerprint] = job
            continue

        if SOURCE_PRECEDENCE.get(job.source_type, 0) > SOURCE_PRECEDENCE.get(existing.source_type, 0):
            best[job.fingerprint] = job

    return list(best.values())
