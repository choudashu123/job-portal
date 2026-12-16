import { describe, expect, it } from "vitest";
import { buildAttributedOutUrl, isPrivateOrReservedIp, validateSafeExternalHttpsUrl } from "@/lib/url-safety";

describe("SSRF & open-redirect URL validation", () => {
  it("allows clean public HTTPS URLs and adds utm_source", () => {
    const url = buildAttributedOutUrl("https://boards.greenhouse.io/acme/jobs/123", "jobportal");
    expect(url).toContain("utm_source=jobportal");
  });

  it("blocks http, javascript, credentials, localhost, metadata, and private IPs", () => {
    expect(validateSafeExternalHttpsUrl("http://example.com/job")).toBeNull();
    expect(validateSafeExternalHttpsUrl("javascript:alert(1)")).toBeNull();
    expect(validateSafeExternalHttpsUrl("https://user:pass@example.com/job")).toBeNull();
    expect(validateSafeExternalHttpsUrl("https://localhost:3000/admin")).toBeNull();
    expect(validateSafeExternalHttpsUrl("https://169.254.169.254/latest/meta-data/")).toBeNull();
    expect(validateSafeExternalHttpsUrl("https://10.0.0.5/internal")).toBeNull();
    expect(validateSafeExternalHttpsUrl("https://192.168.1.1/")).toBeNull();
    expect(isPrivateOrReservedIp("127.0.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("::1")).toBe(true);
    expect(isPrivateOrReservedIp("::ffff:127.0.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("8.8.8.8")).toBe(false);
  });
});
