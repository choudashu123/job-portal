import type { JobRecord, JobStatus } from "@/lib/types";

/**
 * Statuses a member of the public may open via /jobs/[slug].
 * Closed/expired stay reachable so seekers who applied can still read their JD,
 * but they are never indexed and never accept applications.
 * draft / pending_review / flagged / rejected / paused are hidden (possible scams or unapproved content).
 */
const PUBLIC_VIEWABLE: ReadonlySet<JobStatus> = new Set<JobStatus>(["live", "closed", "expired"]);

export interface JobViewer {
  isAdmin: boolean;
  isCompanyMember: boolean;
}

export function canViewJobPage(job: Pick<JobRecord, "status">, viewer: JobViewer): boolean {
  if (viewer.isAdmin || viewer.isCompanyMember) return true;
  return PUBLIC_VIEWABLE.has(job.status);
}

/** True only for live, unexpired, natively posted jobs (eligible for search indexing + JobPosting JSON-LD). */
export function isIndexableJob(job: Pick<JobRecord, "status" | "valid_through" | "apply_type">, now = new Date()): boolean {
  return job.status === "live" && job.apply_type === "native" && new Date(job.valid_through).getTime() > now.getTime();
}

/** Serializes JSON-LD safely for inline <script> (prevents `</script>` breakout and HTML comment tricks). */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
