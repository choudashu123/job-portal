import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSessionContext } from "@/lib/auth";
import { getMaskedApplicantsForJob } from "@/lib/repository";
import { ApplicantsClient } from "@/components/ApplicantsClient";

export const dynamic = "force-dynamic";

export default async function EmployerApplicantsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSessionContext();
  if (!session.userId) redirect("/login?next=/employer");

  const { id } = await params;
  const data = await getMaskedApplicantsForJob(id, session.userId, session.isAdmin);
  if (!data) notFound();

  return (
    <div className="space-y-6">
      <Link href="/employer" className="text-sm font-semibold text-[var(--accent)] hover:underline">
        ← Back to employer console
      </Link>
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Applicants — {data.job.title}</h1>
        <p className="text-sm text-slate-600 mt-1">
          Total: {data.totalCount} · Visible: {data.visibleCount} · Locked: {data.lockedCount}
          {data.job.is_free_post ? " (Free tier: contacts stripped server-side, first 20 visible)" : " (Paid credit: full contact access)"}
        </p>
      </div>

      <ApplicantsClient
        jobId={data.job.id}
        isFreePost={data.job.is_free_post}
        lockedCount={data.lockedCount}
        applicants={data.applicants}
      />
    </div>
  );
}
