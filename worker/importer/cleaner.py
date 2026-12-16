"""DPDP data-minimisation cleaner & HTML stripper for imported job descriptions."""
from __future__ import annotations

import html
import re

EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
PHONE_RE = re.compile(r"(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}|\+\d{1,3}[\s-]?\(?\d{2,4}\)?[\s-]?\d{3,4}[\s-]?\d{3,4}")
SCRIPT_STYLE_RE = re.compile(r"<(script|style|iframe|object|embed)[^>]*>.*?</\1>", re.IGNORECASE | re.DOTALL)
EVENT_ATTR_RE = re.compile(r"\s+on\w+\s*=\s*(?:\"[^\"]*\"|'[^']*'|[^\s>]+)", re.IGNORECASE)
TAG_RE = re.compile(r"<[^>]+>")
DEMO_BOARD_RE = re.compile(r"\b(test job|do not apply|demo board|sample position|qa test posting)\b", re.IGNORECASE)


def sanitize_and_strip_pii(raw_html: str) -> tuple[str, str]:
    unescaped = html.unescape(raw_html or "")
    cleaned_html = SCRIPT_STYLE_RE.sub("", unescaped)
    cleaned_html = EVENT_ATTR_RE.sub("", cleaned_html)
    cleaned_html = EMAIL_RE.sub("[email removed]", cleaned_html)
    cleaned_html = PHONE_RE.sub("[phone removed]", cleaned_html)

    plain = TAG_RE.sub(" ", cleaned_html)
    plain = re.sub(r"\s+", " ", plain).strip()
    return cleaned_html.strip(), plain


def is_demo_or_test_job(title: str, description_text: str) -> bool:
    return bool(DEMO_BOARD_RE.search(f"{title} {description_text[:200]}"))
