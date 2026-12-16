from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone, timedelta


@dataclass
class NormalizedJob:
    source_type: str
    external_id: str
    company_name: str
    title: str
    description_html: str
    description_text: str
    apply_url: str
    primary_city: str
    locations: list[dict[str, str]] = field(default_factory=list)
    country_code: str = "IN"
    work_mode: str = "onsite"
    employment_type: str = "full_time"
    currency: str = "INR"
    salary_min: int | None = None
    salary_max: int | None = None
    posted_at: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    valid_through: str = field(
        default_factory=lambda: (datetime.now(timezone.utc) + timedelta(days=30)).isoformat()
    )
    fingerprint: str = ""
    content_hash: str = ""
