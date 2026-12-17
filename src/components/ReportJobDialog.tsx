"use client";

import { useEffect, useRef, useState } from "react";
import { Flag, X } from "lucide-react";
import { TurnstileWidget } from "@/components/TurnstileWidget";

export function ReportJobDialog({ jobId, jobTitle }: { jobId: string; jobTitle: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("fee_scam");
  const [details, setDetails] = useState("");
  const [email, setEmail] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  // Fallback light-dismiss for browsers without native <dialog closedby="any"> (e.g., Safari)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
    };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("submitting");
    setMessage("");
    const res = await fetch(`/api/jobs/${jobId}/report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason, details, reporterEmail: email, turnstileToken: captchaToken || null }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatus("error");
      setMessage(data.error || "Failed to submit report.");
      return;
    }
    setStatus("done");
    setMessage("Report logged. Single reports alert moderation without allowing competitor griefing; 3+ reports auto-pause the listing.");
    setDetails("");
  }

  return (
    <>
      <button
        type="button"
        onClick={() => dialogRef.current?.showModal()}
        className="inline-flex items-center gap-1.5 text-sm text-red-700 hover:text-red-800 hover:underline cursor-pointer"
      >
        <Flag className="w-4 h-4" aria-hidden="true" />
        Report this job
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={`report-title-${jobId}`}
        {...({ closedby: "any" } as Record<string, string>)}
      >
        <div className="p-6">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <h1 id={`report-title-${jobId}`} className="text-lg font-semibold text-slate-900">
                Report job listing
              </h1>
              <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{jobTitle}</p>
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close report dialog"
              className="p-1 rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          {status === "done" ? (
            <div className="space-y-4">
              <p className="text-sm rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 p-3">
                {message}
              </p>
              <button
                type="button"
                onClick={() => {
                  setStatus("idle");
                  dialogRef.current?.close();
                }}
                className="w-full rounded-lg bg-slate-900 text-white py-2 text-sm font-medium cursor-pointer"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor={`reason-${jobId}`} className="block text-sm font-medium text-slate-800 mb-1">
                  Reason
                </label>
                <select
                  id={`reason-${jobId}`}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="field-input"
                  autoFocus
                >
                  <option value="fee_scam">Asked for money / registration fee / deposit</option>
                  <option value="impersonation">Fake recruiter / impersonating a known company</option>
                  <option value="expired_dead_link">Expired job or dead apply link</option>
                  <option value="mlm_or_banned">MLM / gambling / banned category</option>
                  <option value="misleading_salary">Misleading salary or undisclosed bond</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div>
                <label htmlFor={`details-${jobId}`} className="block text-sm font-medium text-slate-800 mb-1">
                  What happened?
                </label>
                <span className="block text-xs text-slate-500 mb-1">Minimum 5 characters. Do not share bank passwords or OTPs.</span>
                <textarea
                  id={`details-${jobId}`}
                  required
                  minLength={5}
                  rows={3}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  className="field-input"
                  placeholder="Describe the scam fee request, dead link, or impersonation clue..."
                />
                <p className="field-error">Please enter at least 5 characters describing the issue.</p>
              </div>

              <div>
                <label htmlFor={`rep-email-${jobId}`} className="block text-sm font-medium text-slate-800 mb-1">
                  Your email (optional, for resolution update)
                </label>
                <input
                  id={`rep-email-${jobId}`}
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="field-input"
                  placeholder="you@example.in"
                />
                <p className="field-error">Enter a valid email address.</p>
              </div>

              <TurnstileWidget onToken={setCaptchaToken} />

              {status === "error" && (
                <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">{message}</p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => dialogRef.current?.close()}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={status === "submitting"}
                  className="px-4 py-2 rounded-lg bg-red-700 text-white text-sm font-medium hover:bg-red-800 disabled:opacity-60 cursor-pointer"
                >
                  {status === "submitting" ? "Submitting..." : "Submit report"}
                </button>
              </div>
            </form>
          )}
        </div>
      </dialog>
    </>
  );
}
