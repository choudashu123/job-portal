import { describe, expect, it } from "vitest";
import { getInstanceChromeMeta, resolveAppInstance } from "@/lib/instance";

describe("dual-instance branding resolution", () => {
  it("keeps root `/` on split gateway unless mode param is supplied", () => {
    expect(resolveAppInstance({ pathname: "/", cookieValue: "employer" })).toBe("portal");
    expect(resolveAppInstance({ pathname: "/", modeParam: "seeker" })).toBe("seeker");
    expect(resolveAppInstance({ pathname: "/", modeParam: "employer" })).toBe("employer");
  });

  it("maps seeker, employer, and admin routes deterministically", () => {
    expect(resolveAppInstance({ pathname: "/jobs" })).toBe("seeker");
    expect(resolveAppInstance({ pathname: "/jobs/senior-go-dev" })).toBe("seeker");
    expect(resolveAppInstance({ pathname: "/seeker" })).toBe("seeker");
    expect(resolveAppInstance({ pathname: "/companies/kitepay" })).toBe("seeker");
    expect(resolveAppInstance({ pathname: "/employer" })).toBe("employer");
    expect(resolveAppInstance({ pathname: "/employer/billing" })).toBe("employer");
    expect(resolveAppInstance({ pathname: "/admin" })).toBe("admin");
  });

  it("tunes login and legal pages from next target or saved cookie", () => {
    expect(resolveAppInstance({ pathname: "/login", nextParam: "/employer/jobs/new" })).toBe("employer");
    expect(resolveAppInstance({ pathname: "/login", nextParam: "/seeker" })).toBe("seeker");
    expect(resolveAppInstance({ pathname: "/login", cookieValue: "employer" })).toBe("employer");
    expect(resolveAppInstance({ pathname: "/privacy", cookieValue: "employer" })).toBe("employer");
    expect(resolveAppInstance({ pathname: "/privacy", cookieValue: "invalid" })).toBe("portal");
  });

  it("returns distinct chrome metadata per instance", () => {
    const seeker = getInstanceChromeMeta("seeker");
    const employer = getInstanceChromeMeta("employer");
    expect(seeker.ctaHref).toBe("/seeker");
    expect(employer.ctaHref).toBe("/employer/jobs/new");
    expect(seeker.switchTarget).toBe("employer");
    expect(employer.switchTarget).toBe("seeker");
  });
});
