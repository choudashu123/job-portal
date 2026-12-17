export type AppInstance = "portal" | "seeker" | "employer" | "admin";

export const INSTANCE_COOKIE = "jp_instance";
export const INSTANCE_HEADER = "x-app-instance";
export const PATHNAME_HEADER = "x-app-pathname";

export function normalizeInstanceCookie(value?: string | null): "seeker" | "employer" | null {
  if (value === "seeker" || value === "employer") return value;
  return null;
}

/**
 * Resolves the active UI branding instance from route, query params, and persisted preference.
 * Keep `/` defaulting to the Split Gateway (`portal`) unless explicitly overridden via `?mode=`.
 */
export function resolveAppInstance(options: {
  pathname: string;
  modeParam?: string | null;
  nextParam?: string | null;
  cookieValue?: string | null;
}): AppInstance {
  const { pathname, modeParam, nextParam, cookieValue } = options;
  const saved = normalizeInstanceCookie(cookieValue);

  if (pathname === "/employer" || pathname.startsWith("/employer/")) {
    return "employer";
  }
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return "admin";
  }
  if (
    pathname === "/seeker" ||
    pathname.startsWith("/seeker/") ||
    pathname === "/jobs" ||
    pathname.startsWith("/jobs/") ||
    pathname === "/companies" ||
    pathname.startsWith("/companies/") ||
    pathname === "/scam-report"
  ) {
    return "seeker";
  }

  if (pathname === "/login") {
    if (nextParam?.startsWith("/employer")) return "employer";
    if (nextParam?.startsWith("/admin")) return "admin";
    if (nextParam?.startsWith("/seeker") || nextParam?.startsWith("/jobs")) return "seeker";
    return saved ?? "seeker";
  }

  if (pathname === "/") {
    if (modeParam === "seeker" || modeParam === "employer" || modeParam === "portal") {
      return modeParam;
    }
    return "portal";
  }

  return saved ?? "portal";
}

export interface InstanceChromeMeta {
  badge: string;
  trustCopy: string;
  switchLabel: string;
  switchHref: string;
  switchTarget: "seeker" | "employer";
  ctaLabel: string;
  ctaHref: string;
}

export function getInstanceChromeMeta(instance: AppInstance): InstanceChromeMeta {
  if (instance === "employer") {
    return {
      badge: "Employer Hub",
      trustCopy: "Proof-of-control hiring · 1st post free every 30d · ₹499 / ₹1,299 / ₹3,999 packs (+18% GST)",
      switchLabel: "Seeker Mode",
      switchHref: "/jobs",
      switchTarget: "seeker",
      ctaLabel: "Post job free",
      ctaHref: "/employer/jobs/new",
    };
  }
  if (instance === "seeker") {
    return {
      badge: "Seeker · ₹0",
      trustCopy: "Seekers never pay. Zero registration fees, deposits, or scraped LinkedIn links.",
      switchLabel: "Employer Mode",
      switchHref: "/employer",
      switchTarget: "employer",
      ctaLabel: "My tracker",
      ctaHref: "/seeker",
    };
  }
  if (instance === "admin") {
    return {
      badge: "Admin Ops",
      trustCopy: "Solo-operator trust queue · Automated risk gating + 48h scam report SLA.",
      switchLabel: "Seeker Mode",
      switchHref: "/jobs",
      switchTarget: "seeker",
      ctaLabel: "Moderation",
      ctaHref: "/admin",
    };
  }
  return {
    badge: "Dual Portal",
    trustCopy: "Seekers never pay (₹0 forever) · Employers prove domain ownership (no Gmail/CIN shortcuts).",
    switchLabel: "Employer Mode",
    switchHref: "/employer",
    switchTarget: "employer",
    ctaLabel: "Post job free",
    ctaHref: "/employer/jobs/new",
  };
}
