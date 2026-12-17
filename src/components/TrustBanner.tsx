"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShieldCheck, Sparkles } from "lucide-react";
import {
  type AppInstance,
  INSTANCE_COOKIE,
  getInstanceChromeMeta,
  resolveAppInstance,
} from "@/lib/instance";

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export function TrustBanner({
  demoMode,
  initialInstance,
}: {
  demoMode: boolean;
  initialInstance: AppInstance;
}) {
  const pathname = usePathname();
  const [instance, setInstance] = useState<AppInstance>(initialInstance);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const next = resolveAppInstance({
      pathname,
      modeParam: params.get("mode"),
      nextParam: params.get("next"),
      cookieValue: readCookie(INSTANCE_COOKIE),
    });
    setInstance(next);
  }, [pathname]);

  const meta = getInstanceChromeMeta(instance);

  return (
    <div className="bg-[#0b1220] text-slate-100 border-b-2 border-[#0b1220]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2 flex items-center justify-between gap-3 text-xs">
        <p className="flex items-center gap-1.5 min-w-0 truncate">
          <ShieldCheck className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" aria-hidden="true" />
          <span className="truncate font-medium">{meta.trustCopy}</span>
          <Link
            href="/scam-report"
            className="shrink-0 font-bold text-[#fef08a] hover:underline underline-offset-2 ml-1"
          >
            Report scam
          </Link>
        </p>
        {demoMode && (
          <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-[#fef08a] text-[#0b1220] border border-[#0b1220] px-2.5 py-0.5 text-[11px] font-extrabold">
            <Sparkles className="w-3 h-3" aria-hidden="true" />
            <span className="hidden sm:inline">Preview mode</span>
            <span className="sm:hidden">Preview</span>
          </span>
        )}
      </div>
    </div>
  );
}
