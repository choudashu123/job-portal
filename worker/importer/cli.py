"""CLI entry point for the standalone VPS ATS import worker."""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from importer.pipeline import run_import


def main() -> None:
    parser = argparse.ArgumentParser(description="JobPortal ATS & schema.org import worker")
    parser.add_argument("--seed", required=True, help="Path to JSON seed sources file")
    parser.add_argument("--dry-run", action="store_true", help="Do not write to Postgres")
    args = parser.parse_args()

    sources = json.loads(Path(args.seed).read_text(encoding="utf-8"))
    jobs, report = run_import(sources, dry_run=args.dry_run)
    print(
        json.dumps(
            {
                "dry_run": args.dry_run,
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
