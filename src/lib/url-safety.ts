import net from "node:net";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "metadata",
  "ip6-localhost",
  "ip6-loopback",
]);

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".").map((p) => Number.parseInt(p, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return null;
  }
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.trim().toLowerCase().replace(/^\[|\]$/g, "");
  const version = net.isIP(normalized);
  if (version === 0) return false;

  if (version === 4) {
    const val = ipv4ToInt(normalized);
    if (val === null) return true;
    // 0.0.0.0/8, 10.0.0.0/8, 100.64.0.0/10 (CGNAT), 127.0.0.0/8, 169.254.0.0/16 (link-local/metadata),
    // 172.16.0.0/12, 192.168.0.0/16, 224.0.0.0/4 (multicast), 240.0.0.0/4 (reserved)
    const ranges: Array<[number, number]> = [
      [0x00000000, 0x00ffffff],
      [0x0a000000, 0x0affffff],
      [0x64400000, 0x647fffff],
      [0x7f000000, 0x7fffffff],
      [0xa9fe0000, 0xa9feffff],
      [0xac100000, 0xac1fffff],
      [0xc0a80000, 0xc0a8ffff],
      [0xe0000000, 0xffffffff],
    ];
    return ranges.some(([start, end]) => val >= start && val <= end);
  }

  // IPv6 loopback, unspecified, unique local (fc00::/7), link-local (fe80::/10), IPv4-mapped
  if (normalized === "::1" || normalized === "::") return true;
  if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
  if (normalized.startsWith("fe8") || normalized.startsWith("fe9") || normalized.startsWith("fea") || normalized.startsWith("feb")) {
    return true;
  }
  if (normalized.startsWith("::ffff:")) {
    return isPrivateOrReservedIp(normalized.slice(7));
  }
  return false;
}

/**
 * Validates external URLs for safe redirects (/out/[jobId]) and crawler targets.
 * Rejects non-HTTPS schemes, embedded credentials, localhost, private/link-local IPs, and metadata hosts.
 */
export function validateSafeExternalHttpsUrl(rawUrl: string | null | undefined): URL | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (parsed.username || parsed.password) return null;

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!hostname || BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith(".local") || hostname.endsWith(".internal")) {
    return null;
  }
  if (isPrivateOrReservedIp(hostname)) return null;
  if (net.isIP(hostname) === 0 && !hostname.includes(".")) return null;

  return parsed;
}

export function buildAttributedOutUrl(applyUrl: string, appNameSlug: string): string | null {
  const safe = validateSafeExternalHttpsUrl(applyUrl);
  if (!safe) return null;
  if (!safe.searchParams.has("utm_source")) {
    safe.searchParams.set("utm_source", appNameSlug);
  }
  if (!safe.searchParams.has("utm_medium")) {
    safe.searchParams.set("utm_medium", "job_board");
  }
  return safe.toString();
}


export { safeRedirectPath } from "@/lib/redirect";
