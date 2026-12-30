import { isSupabaseConfigured } from "@/lib/config";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface SessionContext {
  userId: string | null;
  email: string | null;
  role: "seeker" | "employer" | "admin" | null;
  isAdmin: boolean;
  isDemoMode: boolean;
}

/**
 * Resolves current authenticated session via Supabase SSR when configured, or explicit demo context.
 * Authorization comes strictly from public.profiles.role and ADMIN_EMAILS — never user_metadata.
 */
export async function getSessionContext(): Promise<SessionContext> {
  if (!isSupabaseConfigured()) {
    const isHostedDeployment = Boolean(process.env.VERCEL || process.env.RAILWAY_ENVIRONMENT || process.env.RENDER);
    const allowDemoAdmin = process.env.ALLOW_DEMO_ADMIN === "true";
    // Fail closed on deployed hosts that accidentally lack Supabase env vars.
    if (isHostedDeployment && !allowDemoAdmin) {
      return { userId: null, email: null, role: null, isAdmin: false, isDemoMode: true };
    }
    return {
      userId: "demo-user",
      email: "demo@example.in",
      role: "admin",
      isAdmin: true,
      isDemoMode: true,
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { userId: null, email: null, role: null, isAdmin: false, isDemoMode: false };
  }

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return { userId: null, email: null, role: null, isAdmin: false, isDemoMode: false };
  }

  const adminEmails = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const admin = createSupabaseAdminClient();
  const db = admin ?? supabase;

  const { data: profile } = await db
    .from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .maybeSingle();

  const dbRole = (profile?.role as SessionContext["role"]) ?? "seeker";
  const isAdmin =
    dbRole === "admin" ||
    Boolean(data.user.email && adminEmails.includes(data.user.email.toLowerCase()));

  return {
    userId: data.user.id,
    email: data.user.email ?? null,
    role: isAdmin ? "admin" : dbRole,
    isAdmin,
    isDemoMode: false,
  };
}
