"""Public ATS feed adapters + schema.org/JobPosting JSON-LD parser.

MVP adapters: greenhouse, lever, ashby, workable, smartrecruiters, keka, schema_org.
Note: Unauthenticated Recruitee adapter intentionally EXCLUDED (token auth mandatory 10 Feb 2027).
"""
from __future__ import annotations

import json
import re
from typing import Any

from importer.cleaner import is_demo_or_test_job, sanitize_and_strip_pii
from importer.india_filter import match_india_location
from importer.models import NormalizedJob
from importer.ssrf import validate_public_https_url

JSON_LD_RE = re.compile(
    r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>',
    re.IGNORECASE | re.DOTALL,
)


def parse_greenhouse(company_name: str, payload: dict[str, Any]) -> list[NormalizedJob]:
    out: list[NormalizedJob] = []
    for item in payload.get("jobs", []):
        loc_raw = (item.get("location") or {}).get("name", "")
        india_loc = match_india_location(loc_raw)
        if not india_loc:
            continue
        html_desc, text_desc = sanitize_and_strip_pii(item.get("content", ""))
        title = (item.get("title") or "").strip()
        apply_url = (item.get("absolute_url") or "").strip()
        if not title or not apply_url or is_demo_or_test_job(title, text_desc):
            continue
        validate_public_https_url(apply_url, resolve_dns=False)
        out.append(
            NormalizedJob(
                source_type="greenhouse",
                external_id=str(item["id"]),
                company_name=company_name,
                title=title,
                description_html=html_desc,
                description_text=text_desc,
                apply_url=apply_url,
                primary_city=india_loc["city"],
                locations=[india_loc],
                work_mode="remote" if "remote" in loc_raw.lower() else "onsite",
                posted_at=item.get("updated_at") or "",
            )
        )
    return out


def parse_lever(company_name: str, items: list[dict[str, Any]]) -> list[NormalizedJob]:
    out: list[NormalizedJob] = []
    for item in items:
        cats = item.get("categories") or {}
        loc_raw = cats.get("location") or ""
        india_loc = match_india_location(loc_raw, country_code=item.get("country"))
        if not india_loc:
            continue
        html_desc, text_desc = sanitize_and_strip_pii(item.get("description", ""))
        title = (item.get("text") or "").strip()
        apply_url = (item.get("hostedUrl") or "").strip()
        if not title or not apply_url or is_demo_or_test_job(title, text_desc):
            continue
        validate_public_https_url(apply_url, resolve_dns=False)
        work_mode = (item.get("workplaceType") or "onsite").lower()
        if work_mode not in ("onsite", "remote", "hybrid"):
            work_mode = "onsite"
        out.append(
            NormalizedJob(
                source_type="lever",
                external_id=str(item["id"]),
                company_name=company_name,
                title=title,
                description_html=html_desc,
                description_text=text_desc,
                apply_url=apply_url,
                primary_city=india_loc["city"],
                locations=[india_loc],
                work_mode=work_mode,
            )
        )
    return out


def parse_ashby(company_name: str, payload: dict[str, Any]) -> list[NormalizedJob]:
    out: list[NormalizedJob] = []
    for item in payload.get("jobs", []):
        loc_raw = item.get("location") or ""
        addr = (item.get("address") or {}).get("postalAddress") or {}
        india_loc = match_india_location(loc_raw, country_code=addr.get("addressCountry"))
        if not india_loc:
            continue
        html_desc, text_desc = sanitize_and_strip_pii(item.get("descriptionHtml") or item.get("descriptionPlain") or "")
        title = (item.get("title") or "").strip()
        apply_url = (item.get("jobUrl") or item.get("applyUrl") or "").strip()
        if not title or not apply_url or is_demo_or_test_job(title, text_desc):
            continue
        validate_public_https_url(apply_url, resolve_dns=False)
        out.append(
            NormalizedJob(
                source_type="ashby",
                external_id=str(item["id"]),
                company_name=company_name,
                title=title,
                description_html=html_desc,
                description_text=text_desc,
                apply_url=apply_url,
                primary_city=india_loc["city"],
                locations=[india_loc],
                work_mode="remote" if item.get("isRemote") else "onsite",
            )
        )
    return out


def parse_smartrecruiters(company_name: str, payload: dict[str, Any]) -> list[NormalizedJob]:
    out: list[NormalizedJob] = []
    for item in payload.get("content", []):
        loc = item.get("location") or {}
        loc_raw = f"{loc.get('city', '')}, {loc.get('region', '')}"
        india_loc = match_india_location(loc_raw, country_code=loc.get("country"))
        if not india_loc:
            continue
        title = (item.get("name") or "").strip()
        ref = (item.get("ref") or "").strip()
        apply_url = ref if ref.startswith("https://") else f"https://jobs.smartrecruiters.com/{company_name}/{item.get('id')}"
        if not title or is_demo_or_test_job(title, ""):
            continue
        out.append(
            NormalizedJob(
                source_type="smartrecruiters",
                external_id=str(item["id"]),
                company_name=company_name,
                title=title,
                description_html="",
                description_text="",
                apply_url=apply_url,
                primary_city=india_loc["city"],
                locations=[india_loc],
                work_mode="remote" if loc.get("remote") else "onsite",
            )
        )
    return out


def parse_schema_org_html(company_name: str, page_url: str, page_html: str) -> list[NormalizedJob]:
    out: list[NormalizedJob] = []
    for raw_block in JSON_LD_RE.findall(page_html or ""):
        try:
            data = json.loads(raw_block.strip())
        except json.JSONDecodeError:
            continue

        candidates = data if isinstance(data, list) else data.get("@graph", [data]) if isinstance(data, dict) else []
        for node in candidates:
            if not isinstance(node, dict) or node.get("@type") != "JobPosting":
                continue
            job_loc = node.get("jobLocation")
            if isinstance(job_loc, list):
                job_loc = job_loc[0] if job_loc else {}
            addr = (job_loc or {}).get("address") if isinstance(job_loc, dict) else {}
            addr = addr or {}
            loc_str = ", ".join(filter(None, [addr.get("addressLocality"), addr.get("addressRegion")]))
            india_loc = match_india_location(loc_str, country_code=addr.get("addressCountry"))
            if not india_loc:
                continue

            html_desc, text_desc = sanitize_and_strip_pii(node.get("description", ""))
            title = (node.get("title") or "").strip()
            apply_url = (node.get("url") or page_url).strip()
            if not title or is_demo_or_test_job(title, text_desc):
                continue
            validate_public_https_url(apply_url, resolve_dns=False)
            out.append(
                NormalizedJob(
                    source_type="schema_org",
                    external_id=str(node.get("identifier", {}).get("value") if isinstance(node.get("identifier"), dict) else apply_url),
                    company_name=company_name,
                    title=title,
                    description_html=html_desc,
                    description_text=text_desc,
                    apply_url=apply_url,
                    primary_city=india_loc["city"],
                    locations=[india_loc],
                    work_mode="remote" if node.get("jobLocationType") == "TELECOMMUTE" else "onsite",
                )
            )
    return out


def build_source_endpoint(source: dict[str, Any]) -> str:
    stype = source["source_type"]
    token = source.get("board_token")
    if stype == "recruitee":
        raise ValueError("Unauthenticated Recruitee adapter disabled (token auth mandatory 10 Feb 2027).")
    if stype == "greenhouse":
        return f"https://boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true"
    if stype == "lever":
        return f"https://api.lever.co/v0/postings/{token}?mode=json"
    if stype == "ashby":
        return f"https://api.ashbyhq.com/posting-api/job-board/{token}?includeCompensation=true"
    if stype == "workable":
        return f"https://apply.workable.com/api/v1/widget/accounts/{token}?details=true"
    if stype == "smartrecruiters":
        return f"https://api.smartrecruiters.com/v1/companies/{token}/postings?country=in"
    if stype in ("keka", "schema_org"):
        if not source.get("feed_url"):
            raise ValueError(f"{stype} requires explicit https feed_url")
        return source["feed_url"]
    raise ValueError(f"Unsupported MVP source_type: {stype}")
