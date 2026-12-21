import Link from "next/link";
import { redirect } from "next/navigation";
import { Briefcase, LogOut, Mail, ShieldCheck, UserRound } from "lucide-react";
import { profileCompleteness } from "@/lib/account";
import { getSessionContext } from "@/lib/auth";
import { getAccountProfile } from "@/lib/repository";
import { AccountProfileClient } from "@/components/AccountProfileClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "My account", robots: { index: false, follow: false } };

export default async function AccountPage() {
  const session = await getSessionContext();
  if (!session.userId) redirect("/login?next=/account");

  const profile = await getAccountProfile(session.userId, session.email);
  const completeness = profileCompleteness(profile);
  const email = session.isDemoMode ? profile.email : session.email || profile.email;

  return (
    <div className="max-w-4xl space-y-6">
      <div className="facet-seeker ink-card text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <span className="w-14 h-14 rounded-2xl bg-white text-[#0b1220] border-2 border-[#0b1220] flex items-center justify-center">
            <UserRound className="w-7 h-7" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-2xl font-black">{profile.full_name || "Your account"}</h1>
            <p className="text-sm text-sky-100 flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5" aria-hidden="true" />
              {email || "—"}
              {session.isAdmin && !session.isDemoMode && (
                <span className="ml-2 rounded-full bg-[#fde047] text-[#0b1220] px-2 py-0.5 text-[11px] font-black">ADMIN</span>
              )}
            </p>
          </div>
        </div>
        <div className="min-w-[220px]">
          <p className="text-xs font-bold uppercase tracking-wider text-sky-100">Profile {completeness.percent}% complete</p>
          <div className="mt-1 h-2.5 rounded-full bg-white/25 overflow-hidden" role="progressbar" aria-valuenow={completeness.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Profile completeness">
            <div className="h-full bg-[#fde047]" style={{ width: `${completeness.percent}%` }} />
          </div>
          {completeness.missing.length > 0 && (
            <p className="text-[11px] text-sky-100 mt-1">Add: {completeness.missing.join(", ")}</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_260px] gap-6 items-start">
        <AccountProfileClient profile={profile} isDemoMode={session.isDemoMode} />

        <aside className="space-y-4">
          <nav aria-label="Account shortcuts" className="surface-card p-5 space-y-2 text-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Shortcuts</p>
            <Link href="/seeker" className="block font-semibold text-[var(--accent)] hover:underline">Applications &amp; saved jobs →</Link>
            <Link href="/seeker#privacy" className="block font-semibold text-[var(--accent)] hover:underline">
              <ShieldCheck className="inline w-3.5 h-3.5 mr-1" aria-hidden="true" />
              Alerts, data export &amp; erasure →
            </Link>
            <Link href="/employer" className="block font-semibold text-[var(--accent)] hover:underline">
              <Briefcase className="inline w-3.5 h-3.5 mr-1" aria-hidden="true" />
              Employer workspace →
            </Link>
          </nav>
          {!session.isDemoMode && (
            <form action="/auth/signout" method="POST" className="surface-card p-5">
              <button type="submit" className="btn-secondary w-full">
                <LogOut className="w-4 h-4" aria-hidden="true" />
                Sign out
              </button>
            </form>
          )}
        </aside>
      </div>
    </div>
  );
}
