import { redirect } from "next/navigation";
import { getSessionContext } from "@/lib/auth";
import { LoginForm } from "@/components/LoginForm";
import { safeRedirectPath } from "@/lib/redirect";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const next = safeRedirectPath(typeof sp.next === "string" ? sp.next : "/seeker");
  const authError = typeof sp.error === "string" ? sp.error.slice(0, 200) : "";
  const session = await getSessionContext();

  if (session.userId && !session.isDemoMode) {
    redirect(next);
  }

  return (
    <div className="max-w-md mx-auto py-6 space-y-4">
      {session.isDemoMode && (
        <p className="text-xs rounded-xl bg-amber-50 border border-amber-200 text-amber-900 p-3">
          Phase 1 active floor mode (Supabase Auth not connected yet). You can browse, save, apply to jobs, and post jobs directly via the Seeker &amp; Employer consoles without signing in.
        </p>
      )}
      {authError && (
        <p role="alert" className="text-sm rounded-xl bg-red-50 border border-red-200 text-red-800 p-3">
          {authError}
        </p>
      )}
      <LoginForm nextPath={next} />
    </div>
  );
}
