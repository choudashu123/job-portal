import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSessionContext } from "@/lib/auth";
import { getEmployerJobForEdit } from "@/lib/repository";
import { EmployerJobEditForm } from "@/components/EmployerJobEditForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit job", robots: { index: false, follow: false } };

export default async function EditEmployerJobPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSessionContext();
  const { id } = await params;
  if (!session.userId) redirect(`/login?next=/employer/jobs/${id}/edit`);

  const job = await getEmployerJobForEdit(id, session.userId, session.isAdmin);
  if (!job) notFound();
  const editable = ["draft", "pending_review", "live", "paused"].includes(job.status);

  return (
    <div className="max-w-3xl space-y-5">
      <Link href="/employer" className="text-sm font-semibold text-[var(--accent)] hover:underline">
        ← Back to employer console
      </Link>
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Edit job</h1>
        <p className="text-sm text-slate-600 mt-1">
          Minor edits stay live. Title or location changes go back to moderation. Applicants who already applied keep the
          JD they applied to.
        </p>
      </div>
      {editable ? (
        <EmployerJobEditForm job={job} />
      ) : (
        <div className="surface-card p-6 text-sm text-slate-700">
          This job is <strong>{job.status.replace("_", " ")}</strong> and can&apos;t be edited.
          {job.status === "closed" ? " Reopen it from the console first." : ""}
        </div>
      )}
    </div>
  );
}
