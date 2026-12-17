"""SSRF-safe HTTPS URL validator and HTTP fetcher (PRD v2.1 §7.4)."""
from __future__ import annotations

import ipaddress
import os
import socket
import urllib.error
import urllib.parse
import urllib.request

BLOCKED_HOSTS = {
    "localhost",
    "localhost.localdomain",
    "metadata.google.internal",
    "metadata",
    "ip6-localhost",
    "ip6-loopback",
}

MAX_REDIRECTS = 3
MAX_BYTES = 5 * 1024 * 1024  # 5 MB safety limit
USER_AGENT = f"JobPortalBot/0.1 (+mailto:{os.getenv('SUPPORT_EMAIL', 'support@jobportal.in')}; respects robots.txt)"


def is_ip_blocked(ip_str: str) -> bool:
    ip = ipaddress.ip_address(ip_str)
    if ip.version == 6 and ip.ipv4_mapped is not None:
        ip = ip.ipv4_mapped
    return (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
    )


def validate_public_https_url(url: str, resolve_dns: bool = True) -> str:
    parsed = urllib.parse.urlparse((url or "").strip())
    if parsed.scheme.lower() != "https":
        raise ValueError(f"Blocked non-HTTPS URL: {url}")
    if parsed.username or parsed.password:
        raise ValueError("Blocked URL with embedded credentials")

    host = (parsed.hostname or "").strip().lower().rstrip(".")
    if not host or host in BLOCKED_HOSTS or host.endswith((".local", ".internal")):
        raise ValueError(f"Blocked internal hostname: {host}")

    try:
        if is_ip_blocked(host):
            raise ValueError(f"Blocked private/reserved IP: {host}")
    except ValueError as err:
        # Either it's a hostname (expected) or explicitly blocked
        if str(err).startswith("Blocked"):
            raise

    if resolve_dns:
        infos = socket.getaddrinfo(host, parsed.port or 443, type=socket.SOCK_STREAM)
        if not infos:
            raise ValueError(f"Hostname failed DNS resolution: {host}")
        for info in infos:
            resolved_ip = info[4][0]
            if is_ip_blocked(resolved_ip):
                raise ValueError(f"DNS resolved to blocked IP {resolved_ip} for host {host}")

    return parsed.geturl()


class _SafeRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        absolute = urllib.parse.urljoin(req.full_url, newurl)
        validate_public_https_url(absolute, resolve_dns=True)
        return super().redirect_request(req, fp, code, msg, headers, absolute)


def fetch_url_text(url: str, timeout_s: float = 15.0) -> str:
    safe_url = validate_public_https_url(url, resolve_dns=True)
    opener = urllib.request.build_opener(_SafeRedirectHandler())
    req = urllib.request.Request(safe_url, headers={"User-Agent": USER_AGENT, "Accept": "application/json,text/html"})

    current_hops = 0
    while True:
        try:
            with opener.open(req, timeout=timeout_s) as resp:
                data = resp.read(MAX_BYTES + 1)
                if len(data) > MAX_BYTES:
                    raise ValueError(f"Response exceeded {MAX_BYTES} byte limit")
                charset = resp.headers.get_content_charset() or "utf-8"
                return data.decode(charset, errors="replace")
        except urllib.error.HTTPError as err:
            if err.code in (301, 302, 303, 307, 308) and current_hops < MAX_REDIRECTS:
                current_hops += 1
                location = err.headers.get("Location")
                if not location:
                    raise
                safe_next = validate_public_https_url(urllib.parse.urljoin(safe_url, location), resolve_dns=True)
                req = urllib.request.Request(safe_next, headers=req.headers)
                safe_url = safe_next
                continue
            raise
