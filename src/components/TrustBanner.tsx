import Link from "next/link";
import { ShieldCheck, Sparkles } from "lucide-react";

export function TrustBanner({ demoMode }: { demoMode: boolean }) {
  return (
    <div className="bg-[#0b1220] text-slate-200 border-b border-white/10">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2 flex items-center justify-between gap-3 text-xs">
        <p className="flex items-center gap-1.5 min-w-0 truncate">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
          <span className="truncate">
            <strong className="text-white font-semibold">Seekers never pay.</strong> Zero registration fees or deposits.
          </span>
          <Link
            href="/scam-report"
            className="shrink-0 font-medium text-emerald-300 hover:text-emerald-200 underline underline-offset-2 ml-1"
          >
            Report scam
          </Link>
        </p>
        {demoMode && (
          <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-amber-400/15 border border-amber-300/30 px-2.5 py-0.5 text-[11px] font-medium text-amber-200">
            <Sparkles className="w-3 h-3" aria-hidden="true" />
            <span className="hidden sm:inline">Preview mode (env unset)</span>
            <span className="sm:hidden">Preview</span>
          </span>
        )}
      </div>
    </div>
  );
}
