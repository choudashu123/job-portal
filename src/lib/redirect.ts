/* Client-safe (no Node imports): shared by the login form and the auth callback. */
/**
 * Post-login redirect guard: only same-origin absolute paths. Rejects protocol-relative (`//x`),
 * backslash tricks (`/\x`, which browsers treat as `//x`), and control characters.
 */
export function safeRedirectPath(next: string | null | undefined, fallback = "/seeker"): string {
  if (!next || typeof next !== "string") return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  if (/[\u0000-\u001f\u007f]/.test(next)) return fallback;
  return next;
}
