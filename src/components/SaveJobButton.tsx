"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bookmark, BookmarkCheck, Trash2 } from "lucide-react";

export function SaveJobButton({
  jobId,
  jobTitle,
  initialSaved,
  canSave,
  loginNext,
  variant = "toggle",
}: {
  jobId: string;
  jobTitle: string;
  initialSaved: boolean;
  canSave: boolean;
  loginNext: string;
  variant?: "toggle" | "remove";
}) {
  const router = useRouter();
  const [saved, setSaved] = useState(initialSaved);
  const [pending, setPending] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  if (!canSave) {
    return (
      <Link
        href={`/login?next=${encodeURIComponent(loginNext)}`}
        className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#0b1220] bg-white hover:bg-slate-100 px-2.5 py-1 text-xs font-bold text-[#0b1220] shadow-[2px_2px_0_#0b1220] transition"
      >
        <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Save</span>
        <span className="sr-only"> {jobTitle}</span>
      </Link>
    );
  }

  async function handleToggle() {
    if (pending) return;
    setPending(true);
    const targetSaved = variant === "remove" ? false : !saved;

    try {
      const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}/save`, {
        method: variant === "remove" ? "DELETE" : "POST",
        headers: variant === "remove" ? undefined : { "Content-Type": "application/json" },
        body: variant === "remove" ? undefined : JSON.stringify({ saved: targetSaved }),
      });

      if (res.status === 401) {
        router.push(`/login?next=${encodeURIComponent(loginNext)}`);
        return;
      }

      const data = (await res.json().catch(() => ({}))) as { saved?: boolean };
      if (res.ok) {
        const nextSaved = typeof data.saved === "boolean" ? data.saved : targetSaved;
        setSaved(nextSaved);
        setAnnouncement(nextSaved ? `Saved ${jobTitle}` : `Removed ${jobTitle} from saved jobs`);
        router.refresh();
      }
    } finally {
      setPending(false);
    }
  }

  if (variant === "remove") {
    return (
      <>
        <button
          type="button"
          onClick={handleToggle}
          disabled={pending}
          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-800 transition cursor-pointer disabled:opacity-50"
        >
          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{pending ? "Removing..." : "Remove"}</span>
          <span className="sr-only"> {jobTitle}</span>
        </button>
        <span role="status" aria-live="polite" className="sr-only">
          {announcement}
        </span>
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        aria-pressed={saved}
        onClick={handleToggle}
        disabled={pending}
        className={`inline-flex items-center gap-1.5 rounded-lg border-2 border-[#0b1220] px-2.5 py-1 text-xs font-extrabold shadow-[2px_2px_0_#0b1220] transition cursor-pointer disabled:opacity-60 ${
          saved
            ? "bg-[#fde047] text-[#0b1220] hover:bg-[#fef08a]"
            : "bg-white text-[#0b1220] hover:bg-[var(--accent-soft)]"
        }`}
      >
        {saved ? (
          <BookmarkCheck className="w-3.5 h-3.5 text-[#0b1220]" aria-hidden="true" />
        ) : (
          <Bookmark className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
        )}
        <span>Save</span>
        <span className="sr-only"> {jobTitle}</span>
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {announcement}
      </span>
    </>
  );
}
