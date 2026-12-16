import type { Metadata } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import { APP_CONFIG, isSupabaseConfigured } from "@/lib/config";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { TrustBanner } from "@/components/TrustBanner";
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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const demoMode = !isSupabaseConfigured();
  return (
    <html lang="en" className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen flex flex-col antialiased selection:bg-blue-100 selection:text-[#0f4c81]">
        <TrustBanner demoMode={demoMode} />
        <Header appName={APP_CONFIG.appName} />
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
