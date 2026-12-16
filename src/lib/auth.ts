import { isSupabaseConfigured } from "@/lib/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface SessionContext {
  userId: string | null;
  email: string | null;
  isAdmin: boolean;
  isDemoMode: boolean;
}

/**
 * Resolves current session via Supabase SSR when configured, or returns explicit demo context.
 * Admin privilege comes strictly from ADMIN_EMAILS / DB profile role — never user_metadata.
 */
export async function getSessionContext(): Promise<SessionContext> {
  if (!isSupabaseConfigured()) {
    return {
      userId: "demo-user",
      email: "demo@example.in",
      isAdmin: true,
      isDemoMode: true,
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { userId: null, email: null, isAdmin: false, isDemoMode: false };
  }

  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    return { userId: null, email: null, isAdmin: false, isDemoMode: false };
  }

  const adminEmails = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .maybeSingle();

  const isAdmin =
    profile?.role === "admin" ||
    Boolean(data.user.email && adminEmails.includes(data.user.email.toLowerCase()));

  return {
    userId: data.user.id,
    email: data.user.email ?? null,
    isAdmin,
    isDemoMode: false,
  };
}
