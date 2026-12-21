import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublishableKey, getSupabaseUrl, isSupabaseConfigured } from "@/lib/config";
import {
  INSTANCE_COOKIE,
  INSTANCE_HEADER,
  PATHNAME_HEADER,
  normalizeInstanceCookie,
  resolveAppInstance,
} from "@/lib/instance";

const PROTECTED_PREFIXES = ["/seeker", "/employer", "/admin", "/account"];

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const modeParam = request.nextUrl.searchParams.get("mode");
  const nextParam = request.nextUrl.searchParams.get("next");
  const cookieValue = request.cookies.get(INSTANCE_COOKIE)?.value ?? null;

  const instance = resolveAppInstance({
    pathname,
    modeParam,
    nextParam,
    cookieValue,
  });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(INSTANCE_HEADER, instance);
  requestHeaders.set(PATHNAME_HEADER, pathname);

  const persistable =
    instance === "seeker" || instance === "employer"
      ? instance
      : normalizeInstanceCookie(modeParam);

  const applyInstanceCookie = (response: NextResponse) => {
    if (persistable && persistable !== cookieValue) {
      response.cookies.set(INSTANCE_COOKIE, persistable, {
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
        sameSite: "lax",
      });
    }
    return response;
  };

  if (!isSupabaseConfigured()) {
    return applyInstanceCookie(
      NextResponse.next({
        request: { headers: requestHeaders },
      })
    );
  }

  const url = getSupabaseUrl()!;
  const key = getSupabasePublishableKey()!;

  let supabaseResponse = NextResponse.next({
    request: { headers: requestHeaders },
  });
  let cookiesWritten = false;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
        cookiesWritten = true;
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        supabaseResponse = NextResponse.next({
          request: { headers: requestHeaders },
        });
        for (const { name, value, options } of cookiesToSet) {
          supabaseResponse.cookies.set(name, value, options);
        }
      },
    },
  });

  // Always call getUser() so expired access tokens are refreshed & verified against Auth server
  const { data } = await supabase.auth.getUser();
  const user = data?.user;

  const requiresAuth = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (!user && requiresAuth) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", pathname + request.nextUrl.search);
    return applyInstanceCookie(NextResponse.redirect(loginUrl));
  }

  // Prevent CDN caching of responses carrying Set-Cookie or authenticated HTML
  if (cookiesWritten || user || requiresAuth) {
    supabaseResponse.headers.set("Cache-Control", "private, no-store");
  }

  return applyInstanceCookie(supabaseResponse);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
