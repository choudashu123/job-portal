"""DPDP data-minimisation cleaner & strict allowlist HTML sanitizer for imported job descriptions."""
from __future__ import annotations

import html
from html.parser import HTMLParser
import re

EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
PHONE_RE = re.compile(r"(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}|\+\d{1,3}[\s-]?\(?\d{2,4}\)?[\s-]?\d{3,4}[\s-]?\d{3,4}")
DEMO_BOARD_RE = re.compile(r"\b(test job|do not apply|demo board|sample position|qa test posting)\b", re.IGNORECASE)

ALLOWED_TAGS = frozenset({"p", "br", "ul", "ol", "li", "b", "strong", "i", "em", "h2", "h3", "h4", "a"})
VOID_TAGS = frozenset({"br"})
DROP_CONTENT_TAGS = frozenset({"script", "style", "iframe", "object", "embed", "noscript", "svg"})


def _safe_href(raw: str | None) -> str | None:
    if not raw:
        return None
    href = raw.strip()
    if href.lower().startswith(("https://", "http://")):
        return html.escape(href, quote=True)
    return None


class _AllowlistSanitizer(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.html_parts: list[str] = []
        self.text_parts: list[str] = []
        self._drop_stack: list[str] = []
        self._open_tags: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag = tag.lower()
        if tag in DROP_CONTENT_TAGS:
            self._drop_stack.append(tag)
            return
        if self._drop_stack:
            return
        if tag in ALLOWED_TAGS:
            if tag == "a":
                attr_map = {k.lower(): v for k, v in attrs}
                href = _safe_href(attr_map.get("href"))
                if href:
                    self.html_parts.append(f'<a href="{href}" rel="noopener noreferrer">')
                    self._open_tags.append("a")
                return
            self.html_parts.append(f"<{tag}>")
            if tag not in VOID_TAGS:
                self._open_tags.append(tag)
            if tag in ("br", "p", "li", "h2", "h3", "h4"):
                self.text_parts.append(" ")

    def handle_endtag(self, tag: str) -> None:
        tag = tag.lower()
        if self._drop_stack:
            if self._drop_stack[-1] == tag:
                self._drop_stack.pop()
            elif tag in self._drop_stack:
                while self._drop_stack and self._drop_stack.pop() != tag:
                    pass
            return
        if tag in self._open_tags:
            while self._open_tags:
                top = self._open_tags.pop()
                self.html_parts.append(f"</{top}>")
                if top == tag:
                    break
            if tag in ("p", "li", "h2", "h3", "h4", "ul", "ol"):
                self.text_parts.append(" ")

    def handle_data(self, data: str) -> None:
        if self._drop_stack:
            return
        redacted = EMAIL_RE.sub("[email removed]", data)
        redacted = PHONE_RE.sub("[phone removed]", redacted)
        self.html_parts.append(html.escape(redacted, quote=False))
        self.text_parts.append(redacted)

    def finalize(self) -> tuple[str, str]:
        while self._open_tags:
            self.html_parts.append(f"</{self._open_tags.pop()}>")
        clean_html = "".join(self.html_parts).strip()
        plain = re.sub(r"\s+", " ", "".join(self.text_parts)).strip()
        return clean_html, plain


def sanitize_and_strip_pii(raw_html: str) -> tuple[str, str]:
    unescaped = html.unescape(raw_html or "")
    parser = _AllowlistSanitizer()
    parser.feed(unescaped)
    parser.close()
    return parser.finalize()


def is_demo_or_test_job(title: str, description_text: str) -> bool:
    return bool(DEMO_BOARD_RE.search(f"{title} {description_text[:200]}"))
