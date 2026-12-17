"""Postgres sync engine for the standalone VPS ATS import worker (PRD v2.1 §9.1)."""
from __future__ import annotations

import json
import os
import re
import time
from typing import Any

from importer.dedupe import SOURCE_PRECEDENCE, compute_content_hash, compute_fingerprint
from importer.pipeline import fetch_source_jobs


def slugify_text(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", (value or "").lower()).strip("-")[:72] or "item"


def sync_to_postgres(
    database_url: str | None = None,
    seed_sources: list[dict[str, Any]] | None = None,
    delay_s: float = 0.5,
) -> dict[str, Any]:
    try:
        import psycopg
        from psycopg.rows import dict_row
    except ImportError as err:
        raise RuntimeError(
            "psycopg is required for --sync-db. Install with: pip install -e '.[db]'"
        ) from err

    dsn = database_url or os.environ.get("DATABASE_URL")
    if not dsn:
        raise ValueError("DATABASE_URL must be set for --sync-db.")

    summary: dict[str, Any] = {
        "sources_checked": 0,
        "inserted": 0,
        "updated": 0,
        "missed_incremented": 0,
        "expired_jobs": 0,
        "expired_credit_buckets": 0,
        "errors": [],
    }

    with psycopg.connect(dsn, row_factory=dict_row) as conn:
        if seed_sources:
            _upsert_seed_sources(conn, seed_sources)
            conn.commit()

        with conn.cursor() as cur:
            cur.execute(
                """
                select id, source_type, company_id, company_name, board_token, feed_url, active
                from public.job_sources
                where active = true
                order by company_name asc
                """
            )
            sources = cur.fetchall()

        for src in sources:
            summary["sources_checked"] += 1
            source_id = src["id"]
            company_id = src["company_id"] or _ensure_import_company(conn, src["company_name"])
            if not src["company_id"]:
                with conn.cursor() as cur:
                    cur.execute("update public.job_sources set company_id = %s where id = %s", (company_id, source_id))

            with conn.cursor() as cur:
                cur.execute(
                    "insert into public.source_runs (source_id, status) values (%s, 'running') returning id",
                    (source_id,),
                )
                run_id = cur.fetchone()["id"]
            conn.commit()

            try:
                jobs = fetch_source_jobs(src)
                seen_external_ids: list[str] = []
                inserted = 0
                updated = 0

                with conn.cursor() as cur:
                    for job in jobs:
                        fp = job.fingerprint or compute_fingerprint(job.company_name, job.title, job.primary_city)
                        ch = job.content_hash or compute_content_hash(job.title, job.description_text, job.apply_url)

                        # Respect cross-source precedence: never overwrite a higher-precedence live listing
                        cur.execute(
                            """
                            select id, source_type from public.jobs
                            where fingerprint = %s and status = 'live'
                              and (source_id is null or source_id <> %s)
                            limit 1
                            """,
                            (fp, source_id),
                        )
                        existing_fp = cur.fetchone()
                        if existing_fp and SOURCE_PRECEDENCE.get(existing_fp["source_type"], 0) >= SOURCE_PRECEDENCE.get(job.source_type, 0):
                            continue

                        job_slug = f"{slugify_text(job.title)}-{slugify_text(job.company_name)}-{fp[:8]}"
                        cur.execute(
                            """
                            insert into public.jobs (
                              company_id, source_id, source_type, external_id, slug, title,
                              description_html, description_text, employment_type, work_mode,
                              locations, primary_city, country_code, currency, salary_min, salary_max,
                              apply_type, apply_url, status, posted_at, valid_through, last_seen_at,
                              miss_count, content_hash, fingerprint
                            )
                            values (
                              %s, %s, %s, %s, %s, %s,
                              %s, %s, %s::public.employment_type, %s::public.work_mode,
                              %s::jsonb, %s, %s, %s, %s, %s,
                              'external', %s, 'live', %s::timestamptz, %s::timestamptz, now(),
                              0, %s, %s
                            )
                            on conflict (source_id, external_id) where source_id is not null and external_id is not null
                            do update set
                              title = excluded.title,
                              description_html = excluded.description_html,
                              description_text = excluded.description_text,
                              locations = excluded.locations,
                              primary_city = excluded.primary_city,
                              apply_url = excluded.apply_url,
                              status = case when public.jobs.status = 'expired' then 'live'::public.job_status else public.jobs.status end,
                              last_seen_at = now(),
                              miss_count = 0,
                              content_hash = excluded.content_hash,
                              fingerprint = excluded.fingerprint
                            returning (xmax = 0) as was_inserted
                            """,
                            (
                                company_id,
                                source_id,
                                job.source_type,
                                job.external_id,
                                job_slug,
                                job.title,
                                job.description_html,
                                job.description_text,
                                job.employment_type,
                                job.work_mode,
                                json.dumps(job.locations),
                                job.primary_city,
                                job.country_code,
                                job.currency,
                                job.salary_min,
                                job.salary_max,
                                job.apply_url,
                                job.posted_at,
                                job.valid_through,
                                ch,
                                fp,
                            ),
                        )
                        row = cur.fetchone()
                        if row and row["was_inserted"]:
                            inserted += 1
                        else:
                            updated += 1
                        seen_external_ids.append(job.external_id)

                    if seen_external_ids:
                        cur.execute(
                            """
                            update public.jobs
                            set miss_count = miss_count + 1
                            where source_id = %s
                              and status = 'live'
                              and not (external_id = any(%s))
                            """,
                            (source_id, seen_external_ids),
                        )
                        summary["missed_incremented"] += cur.rowcount

                    cur.execute(
                        """
                        update public.source_runs
                        set finished_at = now(), status = 'success',
                            fetched_count = %s, inserted_count = %s, updated_count = %s
                        where id = %s
                        """,
                        (len(jobs), inserted, updated, run_id),
                    )
                    cur.execute(
                        """
                        update public.job_sources
                        set last_run_at = now(), last_status = 'success', consecutive_failures = 0
                        where id = %s
                        """,
                        (source_id,),
                    )
                conn.commit()
                summary["inserted"] += inserted
                summary["updated"] += updated
            except Exception as err:
                conn.rollback()
                err_msg = f"{src['company_name']}: {err}"
                summary["errors"].append(err_msg)
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        update public.source_runs
                        set finished_at = now(), status = 'failed', errors = %s::jsonb
                        where id = %s
                        """,
                        (json.dumps([str(err)]), run_id),
                    )
                    cur.execute(
                        """
                        update public.job_sources
                        set last_run_at = now(), last_status = 'failed', consecutive_failures = consecutive_failures + 1
                        where id = %s
                        """,
                        (source_id,),
                    )
                conn.commit()

            if delay_s > 0:
                time.sleep(delay_s)

        with conn.cursor() as cur:
            cur.execute("select * from private.expire_stale_records()")
            exp = cur.fetchone()
            if exp:
                summary["expired_jobs"] = exp["expired_jobs"]
                summary["expired_credit_buckets"] = exp["expired_credit_buckets"]
        conn.commit()

    return summary


def _ensure_import_company(conn: Any, company_name: str) -> Any:
    slug = slugify_text(company_name)
    with conn.cursor() as cur:
        cur.execute("select id from public.companies where slug = %s limit 1", (slug,))
        existing = cur.fetchone()
        if existing:
            return existing["id"]
        cur.execute(
            """
            insert into public.companies (name, slug, source, claimed, verification_status)
            values (%s, %s, 'import', false, 'unverified')
            on conflict (slug) do update set name = excluded.name
            returning id
            """,
            (company_name.strip(), slug),
        )
        return cur.fetchone()["id"]


def _upsert_seed_sources(conn: Any, sources: list[dict[str, Any]]) -> None:
    with conn.cursor() as cur:
        for src in sources:
            stype = src["source_type"]
            if stype == "recruitee":
                continue
            cname = src["company_name"]
            company_id = _ensure_import_company(conn, cname)
            token = src.get("board_token")
            feed_url = src.get("feed_url")
            active = bool(src.get("active", True))
            cur.execute(
                """
                insert into public.job_sources (source_type, company_id, company_name, board_token, feed_url, active)
                values (%s::public.source_type, %s, %s, %s, %s, %s)
                on conflict (source_type, coalesce(board_token, feed_url)) do update
                  set company_name = excluded.company_name,
                      active = excluded.active
                """,
                (stype, company_id, cname, token, feed_url, active),
            )
