"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BriefcaseBusiness, Plus } from "lucide-react";

const NAV_LINKS = [
  { href: "/jobs", label: "Jobs" },
  { href: "/seeker", label: "Seeker" },
  { href: "/employer", label: "Employer" },
  { href: "/admin", label: "Admin" },
] as const;

export function Header({ appName }: { appName: string }) {
  const pathname = usePathname();

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="bg-white/85 backdrop-blur-md border-b border-slate-200/80 sticky top-0 z-30">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5 font-bold text-slate-900 text-lg tracking-tight shrink-0 group">
          <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#1663a8] to-[#0b2e52] text-white flex items-center justify-center shadow-sm transition group-hover:scale-105">
            <BriefcaseBusiness className="w-4.5 h-4.5" aria-hidden="true" />
          </span>
          <span>
            {appName}
            <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-1.5 py-0.5 ml-2 align-middle hidden sm:inline-block">
              IN
            </span>
          </span>
        </Link>

        <nav aria-label="Primary" className="flex items-center gap-1 text-sm overflow-x-auto">
          {NAV_LINKS.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`px-3 py-1.5 rounded-lg whitespace-nowrap font-medium transition ${
                  active
                    ? "bg-[#eff6ff] text-[#0f4c81] ring-1 ring-blue-200/70"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/80"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          <Link href="/employer/jobs/new" className="btn-primary ml-2 !py-1.5 !px-3.5 whitespace-nowrap">
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Post job free</span>
            <span className="sm:hidden">Post</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
