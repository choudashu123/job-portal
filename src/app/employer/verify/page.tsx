import Link from "next/link";
import { getEmployerDashboardData } from "@/lib/repository";
import { VerifyCompanyClient } from "@/components/VerifyCompanyClient";

export const dynamic = "force-dynamic";

export default async function EmployerVerifyPage() {
  const data = await getEmployerDashboardData();

  return (
    <div className="max-w-2xl space-y-6">
      <Link href="/employer" className="text-sm text-[#0f4c81] hover:underline">
        ← Back to employer console
      </Link>
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Proof-of-control company verification</h1>
        <p className="text-sm text-slate-600 mt-1">
          Publicly searchable identifiers (CIN, GSTIN text, LinkedIn URL) cannot verify an account alone. Submit at least 1 proof-of-control method.
        </p>
      </div>
      <VerifyCompanyClient companyName={data.company.name} companyDomain={data.company.domain} />
    </div>
  );
}
