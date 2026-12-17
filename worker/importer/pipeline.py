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
    parse_keka,
    parse_lever,
    parse_schema_org_html,
    parse_smartrecruiters,
    parse_workable,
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
        return True


def fetch_source_jobs(src: dict[str, Any]) -> list[NormalizedJob]:
    endpoint = build_source_endpoint(src)
    stype = src["source_type"]
    cname = src["company_name"]
    if stype == "schema_org" and not is_allowed_by_robots(endpoint):
        raise PermissionError(f"{cname}: disallowed by robots.txt")

    raw = fetch_url_text(endpoint)
    if stype == "greenhouse":
        return parse_greenhouse(cname, json.loads(raw))
    if stype == "lever":
        return parse_lever(cname, json.loads(raw))
    if stype == "ashby":
        return parse_ashby(cname, json.loads(raw))
    if stype == "workable":
        return parse_workable(cname, json.loads(raw))
    if stype == "smartrecruiters":
        return parse_smartrecruiters(cname, json.loads(raw))
    if stype == "keka":
        return parse_keka(cname, json.loads(raw))
    if stype == "schema_org":
        return parse_schema_org_html(cname, endpoint, raw)
    return []


def run_import(sources: list[dict[str, Any]], dry_run: bool = True, delay_s: float = 0.5) -> tuple[list[NormalizedJob], RunReport]:
    report = RunReport()
    all_jobs: list[NormalizedJob] = []

    for src in sources:
        if not src.get("active", True):
            continue
        report.sources_checked += 1
        try:
            jobs = fetch_source_jobs(src)
            report.fetched += len(jobs)
            all_jobs.extend(jobs)
            if delay_s > 0:
                time.sleep(delay_s)
        except Exception as err:
            report.errors.append(f"{src.get('company_name', 'unknown')}: {err}")

    unique_jobs = dedupe_jobs(all_jobs)
    report.deduped = len(unique_jobs)
    return unique_jobs, report
