"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Lock, Sparkles } from "lucide-react";
import { PHASE_1A_CREDIT_PACKS } from "@/lib/pricing";
import { APP_CONFIG } from "@/lib/config";
import { INDIAN_STATES, formatInrFromPaise, gstinStateCode } from "@/lib/gst";

declare global {
  interface Window {
    Razorpay?: new (options: {
      key: string;
      amount: number;
      currency: string;
      name: string;
      description: string;
      order_id: string;
      prefill?: { name?: string };
      handler: (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => void;
      modal?: { ondismiss?: () => void };
    }) => { open: () => void };
  }
}

async function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (window.Razorpay) return true;
  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-rzp="1"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(Boolean(window.Razorpay)), { once: true });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.dataset.rzp = "1";
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function BillingCheckout({
  sellerStateCode,
  defaultBuyerName,
  defaultGstin,
  defaultStateCode,
}: {
  sellerStateCode: string;
  defaultBuyerName: string;
  defaultGstin: string;
  defaultStateCode: string;
}) {
  const router = useRouter();
  const [packCode, setPackCode] = useState("credit_3_v1");
  const [buyerName, setBuyerName] = useState(defaultBuyerName);
  const [buyerGstin, setBuyerGstin] = useState(defaultGstin);
  const [buyerStateCode, setBuyerStateCode] = useState(defaultStateCode || sellerStateCode);
  const [buyerAddress, setBuyerAddress] = useState("");
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const selected = PHASE_1A_CREDIT_PACKS.find((p) => p.code === packCode) ?? PHASE_1A_CREDIT_PACKS[0];
  const isIntra = buyerStateCode === sellerStateCode;
  const gstPaise = Math.round(selected.amountPaise * 0.18);
  const totalPaise = selected.amountPaise + gstPaise;

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);
    const res = await fetch("/api/billing/order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        packCode,
        buyerName,
        buyerGstin: buyerGstin || null,
        buyerStateCode,
        buyerAddress,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setLoading(false);
      setFeedback({ ok: false, text: data.error || "Order failed." });
      return;
    }

    if (data.mode === "demo") {
      setLoading(false);
      setFeedback({
        ok: true,
        text: `Demo order complete: +${data.creditsAdded} credits granted and GST invoice ${data.invoice.invoice_number} issued.`,
      });
      router.refresh();
      return;
    }

    const loaded = await loadRazorpayScript();
    if (!loaded || !window.Razorpay) {
      setLoading(false);
      setFeedback({
        ok: false,
        text: `Order ${data.razorpayOrderId} created, but Razorpay Checkout failed to load. Check ad-blockers and retry.`,
      });
      return;
    }

    const rzp = new window.Razorpay({
      key: data.keyId,
      amount: data.gst.totalPaise,
      currency: "INR",
      name: APP_CONFIG.appName,
      description: `${data.pack.name} (+18% GST)`,
      order_id: data.razorpayOrderId,
      prefill: { name: buyerName },
      handler: async (response) => {
        const verifyRes = await fetch("/api/billing/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(response),
        });
        const verifyData = await verifyRes.json();
        setLoading(false);
        if (!verifyRes.ok) {
          setFeedback({
            ok: false,
            text: verifyData.error || verifyData.message || "Payment recorded; awaiting webhook confirmation.",
          });
          return;
        }
        setFeedback({
          ok: true,
          text: `Payment verified! GST Invoice ${verifyData.invoice_number} issued and credits added.`,
        });
        router.refresh();
      },
      modal: {
        ondismiss: () => setLoading(false),
      },
    });
    rzp.open();
  }

  return (
    <form onSubmit={handleCheckout} className="surface-card p-6 sm:p-7 space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {PHASE_1A_CREDIT_PACKS.map((pack) => {
          const active = packCode === pack.code;
          return (
            <label
              key={pack.code}
              className={`rounded-2xl border-2 border-[#0b1220] p-5 cursor-pointer flex flex-col justify-between transition ${
                active
                  ? "bg-[#fce7f3] shadow-[5px_5px_0_#0b1220] -translate-x-0.5 -translate-y-0.5"
                  : "bg-white shadow-[3px_3px_0_#0b1220] hover:bg-[#fff5f9]"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm text-slate-900">{pack.name}</span>
                  {pack.badge && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold uppercase tracking-wide bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                      <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                      {pack.badge}
                    </span>
                  )}
                </div>
                <p className="text-3xl font-extrabold text-slate-900 mt-3 tabular-nums tracking-tight">
                  {formatInrFromPaise(pack.amountPaise)}
                </p>
                <p className="text-xs text-slate-500 mt-1 tabular-nums">+18% GST · ₹{pack.perJobInr}/job</p>
                <ul className="mt-4 space-y-1.5 text-xs text-slate-600">
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                    {pack.credits} credit{pack.credits === 1 ? "" : "s"} ({pack.validityDays}d validity)
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                    Up to 3 cities · 30d live/job
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                    Unlimited applicants &amp; contacts
                  </li>
                </ul>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-200/70 flex items-center text-xs font-semibold text-slate-800">
                <input
                  type="radio"
                  name="packCode"
                  value={pack.code}
                  checked={active}
                  onChange={() => setPackCode(pack.code)}
                  className="mr-2 accent-[var(--accent)]"
                />
                {active ? "Selected" : "Choose pack"}
              </div>
            </label>
          );
        })}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="bill-name" className="block text-xs font-semibold text-slate-700 mb-1">Legal billing name</label>
          <input id="bill-name" required value={buyerName} onChange={(e) => setBuyerName(e.target.value)} className="field-input" />
        </div>
        <div>
          <label htmlFor="bill-gstin" className="block text-xs font-semibold text-slate-700 mb-1">GSTIN (optional, for B2B ITC)</label>
          <span className="block text-[11px] text-slate-500 mb-1">15-character GSTIN, e.g. 29AABCK1234F1Z5</span>
          <input
            id="bill-gstin"
            value={buyerGstin}
            maxLength={15}
            onChange={(e) => {
              const next = e.target.value.toUpperCase().replace(/\s+/g, "");
              setBuyerGstin(next);
              const code = gstinStateCode(next);
              if (code) setBuyerStateCode(code); // GST law: place of supply follows the registered state
            }}
            className="field-input font-mono text-xs"
            placeholder="Optional"
          />
        </div>
        <div>
          <label htmlFor="bill-state" className="block text-xs font-semibold text-slate-700 mb-1">Place of supply (state)</label>
          <select
            id="bill-state"
            value={buyerStateCode}
            onChange={(e) => setBuyerStateCode(e.target.value)}
            disabled={Boolean(gstinStateCode(buyerGstin))}
            title={gstinStateCode(buyerGstin) ? "Locked to the state encoded in your GSTIN" : undefined}
            className="field-input"
          >
            {Object.entries(INDIAN_STATES).map(([code, name]) => (
              <option key={code} value={code}>
                {name} ({code})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="bill-addr" className="block text-xs font-semibold text-slate-700 mb-1">Billing address</label>
          <input id="bill-addr" value={buyerAddress} onChange={(e) => setBuyerAddress(e.target.value)} className="field-input" placeholder="City, State, PIN" />
        </div>
      </div>

      <div className="rounded-xl bg-slate-50 border border-slate-200/90 p-5 text-sm space-y-2 tabular-nums">
        <div className="flex justify-between">
          <span className="text-slate-600">{selected.name} (ex-GST)</span>
          <span className="font-semibold text-slate-900">{formatInrFromPaise(selected.amountPaise)}</span>
        </div>
        {isIntra ? (
          <>
            <div className="flex justify-between text-xs text-slate-600">
              <span>CGST (9% · intra-state)</span>
              <span>{formatInrFromPaise(Math.floor(gstPaise / 2))}</span>
            </div>
            <div className="flex justify-between text-xs text-slate-600">
              <span>SGST (9% · intra-state)</span>
              <span>{formatInrFromPaise(gstPaise - Math.floor(gstPaise / 2))}</span>
            </div>
          </>
        ) : (
          <div className="flex justify-between text-xs text-slate-600">
            <span>IGST (18% · inter-state)</span>
            <span>{formatInrFromPaise(gstPaise)}</span>
          </div>
        )}
        <div className="flex justify-between pt-3 border-t border-slate-200 font-bold text-base text-slate-900">
          <span>Total payable</span>
          <span>{formatInrFromPaise(totalPaise)}</span>
        </div>
      </div>

      {feedback && (
        <p role="status" className={`text-sm rounded-xl p-3.5 border ${feedback.ok ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-red-50 border-red-200 text-red-700"}`}>
          {feedback.text}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="submit" disabled={loading} className="btn-primary !px-6 !py-2.5">
          <Lock className="w-4 h-4" aria-hidden="true" />
          {loading ? "Processing..." : `Pay ${formatInrFromPaise(totalPaise)} via Razorpay`}
        </button>
        <p className="text-xs text-slate-500">One-time order · GST PDF generated after verified webhook</p>
      </div>
    </form>
  );
}
