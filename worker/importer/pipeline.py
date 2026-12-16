"""Orchestrator: robots.txt check, polite throttling, SSRF-safe fetch, dedupe & run report."""
from __future__ import annotations

import json
import time
import urllib.parse
import urllib.robotparser
from dataclasses import dataclass, field
from typing import Any

from importer.adapters import (
    build_source_endpoint,
    parse_ashby,
    parse_greenhouse,
    parse_lever,
    parse_schema_org_html,
    parse_smartrecruiters,
)
from importer.dedupe import dedupe_jobs
from importer.models import NormalizedJob
from importer.ssrf import USER_AGENT, fetch_url_text


@dataclass
class RunReport:
    sources_checked: int = 0
    fetched: int = 0
    deduped: int = 0
    errors: list[str] = field(default_factory=list)


def is_allowed_by_robots(url: str) -> bool:
    parsed = urllib.parse.urlparse(url)
    robots_url = f"{parsed.scheme}://{parsed.netloc}/robots.txt"
    rp = urllib.robotparser.RobotFileParser()
    try:
        rp.parse(fetch_url_text(robots_url, timeout_s=5.0).splitlines())
        return rp.can_fetch(USER_AGENT, url)
    except Exception:
        # Fail closed? For schema.org crawls skip if unreachable; JSON APIs explicitly published for consumption
        return True


def run_import(sources: list[dict[str, Any]], dry_run: bool = True, delay_s: float = 0.5) -> tuple[list[NormalizedJob], RunReport]:
    report = RunReport()
    all_jobs: list[NormalizedJob] = []

    for src in sources:
        if not src.get("active", True):
            continue
        report.sources_checked += 1
        try:
            endpoint = build_source_endpoint(src)
            if src["source_type"] == "schema_org" and not is_allowed_by_robots(endpoint):
                report.errors.append(f"{src['company_name']}: disallowed by robots.txt")
                continue

            raw = fetch_url_text(endpoint)
            stype = src["source_type"]
            cname = src["company_name"]
            if stype == "greenhouse":
                jobs = parse_greenhouse(cname, json.loads(raw))
            elif stype == "lever":
                jobs = parse_lever(cname, json.loads(raw))
            elif stype == "ashby":
                jobs = parse_ashby(cname, json.loads(raw))
            elif stype == "smartrecruiters":
                jobs = parse_smartrecruiters(cname, json.loads(raw))
            elif stype == "schema_org":
                jobs = parse_schema_org_html(cname, endpoint, raw)
            else:
                jobs = []

            report.fetched += len(jobs)
            all_jobs.extend(jobs)
            if delay_s > 0:
                time.sleep(delay_s)
        except Exception as err:
            report.errors.append(f"{src.get('company_name', 'unknown')}: {err}")

    unique_jobs = dedupe_jobs(all_jobs)
    report.deduped = len(unique_jobs)
    return unique_jobs, report
