import Link from "next/link";
import { getEmployerDashboardData } from "@/lib/repository";
import { EmployerJobForm } from "@/components/EmployerJobForm";

export const dynamic = "force-dynamic";

export default async function NewEmployerJobPage() {
  const data = await getEmployerDashboardData();

  return (
    <div className="max-w-3xl space-y-5">
      <Link href="/employer" className="text-sm text-[#0f4c81] hover:underline">
        ← Back to employer console
      </Link>
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Post a job</h1>
        <p className="text-sm text-slate-600 mt-1">
          Includes knockout screening questions, bond disclosure, and automated fake-job risk gating.
        </p>
      </div>
      <EmployerJobForm
        creditsAvailable={data.creditsAvailable}
        freeEligible={data.freeEligibility.eligible}
        freeReason={data.freeEligibility.reason}
      />
    </div>
  );
}
