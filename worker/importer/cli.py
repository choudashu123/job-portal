"""CLI entry point for the standalone VPS ATS import worker."""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from importer.db import sync_to_postgres
from importer.pipeline import run_import


def main() -> None:
    parser = argparse.ArgumentParser(description="JobPortal ATS & schema.org import worker")
    parser.add_argument("--seed", help="Path to JSON seed sources file")
    parser.add_argument("--dry-run", action="store_true", help="Do not write to Postgres")
    parser.add_argument("--sync-db", action="store_true", help="Sync active sources and jobs to Supabase Postgres")
    args = parser.parse_args()

    sources = json.loads(Path(args.seed).read_text(encoding="utf-8")) if args.seed else None

    if args.sync_db and not args.dry_run:
        summary = sync_to_postgres(seed_sources=sources)
        print(json.dumps({"dry_run": False, **summary}, indent=2, default=str))
        return

    if not sources:
        raise SystemExit("--seed is required when running in --dry-run mode")

    jobs, report = run_import(sources, dry_run=True)
    print(
        json.dumps(
            {
                "dry_run": True,
                "sources_checked": report.sources_checked,
                "fetched": report.fetched,
                "deduped": report.deduped,
                "errors": report.errors,
                "sample": [j.title for j in jobs[:5]],
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
