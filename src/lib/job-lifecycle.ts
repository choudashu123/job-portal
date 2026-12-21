import type { JobRecord, JobStatus } from "@/lib/types";

export type EmployerJobAction = "pause" | "close" | "reopen";

export interface LifecycleContext {
  /** Open or reviewing scam/quality reports against this job. */
  openReportCount: number;
  /** Other Free posts of the same company that are currently live or pending review. */
  otherActiveFreeJobs: number;
  now?: Date;
}

export type LifecycleDecision =
  | { ok: true; nextStatus: JobStatus }
  | { ok: false; error: string };

/**
 * Single source of truth for employer-driven job status transitions (mirrored in
 * supabase/migrations/0006_job_lifecycle_and_reports.sql → rpc_update_employer_job_status).
 *
 *   pause : live                               → paused
 *   close : live | paused | pending_review | draft → closed
 *   reopen: paused                             → live            (no open reports, not expired)
 *           closed                             → pending_review  (re-moderated, not expired)
 *
 * Moderation-owned states (flagged, rejected) and expired posts can never be changed by an employer.
 */
export function decideEmployerJobTransition(
  job: Pick<JobRecord, "status" | "valid_through" | "is_free_post">,
  action: EmployerJobAction,
  ctx: LifecycleContext
): LifecycleDecision {
  const nowMs = (ctx.now ?? new Date()).getTime();
  const expired = new Date(job.valid_through).getTime() <= nowMs;

  if (job.status === "flagged" || job.status === "rejected") {
    return { ok: false, error: "This job is under moderation control and cannot be changed by the employer." };
  }
  if (job.status === "expired") {
    return { ok: false, error: "This job has expired. Post a new job or refresh it with a credit." };
  }

  switch (action) {
    case "pause":
      if (job.status !== "live") return { ok: false, error: "Only live jobs can be paused." };
      return { ok: true, nextStatus: "paused" };

    case "close":
      if (!["live", "paused", "pending_review", "draft"].includes(job.status)) {
        return { ok: false, error: `A ${job.status.replace("_", " ")} job cannot be closed.` };
      }
      return { ok: true, nextStatus: "closed" };

    case "reopen": {
      if (job.status !== "paused" && job.status !== "closed") {
        return { ok: false, error: "Only paused or closed jobs can be reopened." };
      }
      if (expired) {
        return { ok: false, error: "This job's validity window has ended. Post a new job instead." };
      }
      if (ctx.openReportCount > 0) {
        return {
          ok: false,
          error: "This job has open reports under admin review. It can be reopened once moderation resolves them.",
        };
      }
      if (job.is_free_post && ctx.otherActiveFreeJobs > 0) {
        return {
          ok: false,
          error: "You already have another active Free post. Close it first or upgrade this post with a Job Credit.",
        };
      }
      return { ok: true, nextStatus: job.status === "paused" ? "live" : "pending_review" };
    }

    default:
      return { ok: false, error: "Unknown job action." };
  }
}

/** Actions to offer in the employer UI for a given job status (server still re-validates). */
export function availableEmployerJobActions(status: JobStatus): EmployerJobAction[] {
  switch (status) {
    case "live":
      return ["pause", "close"];
    case "paused":
      return ["reopen", "close"];
    case "pending_review":
    case "draft":
      return ["close"];
    case "closed":
      return ["reopen"];
    default:
      return [];
  }
}
