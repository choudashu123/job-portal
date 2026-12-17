import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import { APP_CONFIG } from "@/lib/config";
import { getSessionContext } from "@/lib/auth";
import {
  type AppInstance,
  INSTANCE_COOKIE,
  INSTANCE_HEADER,
  PATHNAME_HEADER,
  normalizeInstanceCookie,
} from "@/lib/instance";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { TrustBanner } from "@/components/TrustBanner";
import { AppShell } from "@/components/AppShell";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta-sans",
  display: "swap",
  weight: ["400", "500", "600", "700", "800"],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: `${APP_CONFIG.appName} — Verified India Jobs & Official Career Feeds`,
  description:
    "Real jobs from proof-of-control verified employers and official company ATS pages. Seekers never pay. Status-tracked applications.",
};

function parseInstanceHeader(raw: string | null, cookieVal: string | null): AppInstance {
  if (raw === "portal" || raw === "seeker" || raw === "employer" || raw === "admin") {
    return raw;
  }
  return normalizeInstanceCookie(cookieVal) ?? "portal";
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [session, reqHeaders, reqCookies] = await Promise.all([
    getSessionContext(),
    headers(),
    cookies(),
  ]);
  const initialInstance = parseInstanceHeader(
    reqHeaders.get(INSTANCE_HEADER),
    reqCookies.get(INSTANCE_COOKIE)?.value ?? null
  );
  const initialPathname = reqHeaders.get(PATHNAME_HEADER) || "/";

  return (
    <html
      lang="en"
      data-instance={initialInstance}
      className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-dvh flex flex-col antialiased">
        <TrustBanner demoMode={session.isDemoMode} initialInstance={initialInstance} />
        <Header
          appName={APP_CONFIG.appName}
          userEmail={session.email}
          isAdmin={session.isAdmin}
          isDemoMode={session.isDemoMode}
          initialInstance={initialInstance}
        />
        <AppShell initialPathname={initialPathname} footer={<Footer />}>
          {children}
        </AppShell>
      </body>
    </html>
  );
}
