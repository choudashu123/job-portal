import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck, Users } from "lucide-react";
import { getSessionContext } from "@/lib/auth";
import { getCompanyTeam } from "@/lib/repository";
import { JoinRequestsClient } from "@/components/JoinRequestsClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Team", robots: { index: false, follow: false } };

const ROLE_TONE = {
  owner: "bg-[#fde047] text-[#0b1220]",
  admin: "bg-sky-100 text-sky-900",
  recruiter: "bg-slate-100 text-slate-700",
} as const;

export default async function EmployerTeamPage() {
  const session = await getSessionContext();
  if (!session.userId) redirect("/login?next=/employer/team");
  const team = await getCompanyTeam(session.userId);
  if (!team) redirect("/employer");
  const canApprove = team.myRole === "owner" || team.myRole === "admin";

  return (
    <div className="max-w-3xl space-y-6">
      <Link href="/employer" className="text-sm font-semibold text-[var(--accent)] hover:underline">
        ← Back to employer console
      </Link>
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Users className="w-6 h-6" aria-hidden="true" />
          Team ({team.members.length})
        </h1>
        <p className="text-sm text-slate-600 mt-1 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-emerald-700" aria-hidden="true" />
          Same-domain sign-ups never auto-join. An owner or admin must approve each request.
        </p>
      </div>

      <div tabIndex={0} role="region" aria-label="Team members" className="table-wrapper">
        <table className="responsive-table">
          <thead>
            <tr>
              <th scope="col">Member</th>
              <th scope="col">Role</th>
              <th scope="col">Joined</th>
            </tr>
          </thead>
          <tbody>
            {team.members.map((m) => (
              <tr key={m.user_id}>
                <th scope="row">
                  {m.full_name || m.email || "Member"}
                  {m.full_name && <div className="text-xs font-normal text-slate-500">{m.email}</div>}
                </th>
                <td data-label="Role">
                  <span className={`rounded-full border border-[#0b1220] px-2.5 py-0.5 text-xs font-bold capitalize ${ROLE_TONE[m.role]}`}>
                    {m.role}
                  </span>
                </td>
                <td data-label="Joined" className="text-xs text-slate-600 tabular-nums">
                  {new Date(m.joined_at).toLocaleDateString("en-IN")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {team.pendingRequests.length > 0 &&
        (canApprove ? (
          <JoinRequestsClient requests={team.pendingRequests} />
        ) : (
          <p className="text-sm text-slate-600">
            {team.pendingRequests.length} pending join request(s) are waiting for an owner or admin.
          </p>
        ))}
    </div>
  );
}
