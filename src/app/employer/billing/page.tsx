import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionContext } from "@/lib/auth";
import { APP_CONFIG } from "@/lib/config";
import { formatInrFromPaise } from "@/lib/gst";
import { PHASE_1B_PLANS_PREVIEW } from "@/lib/pricing";
import { getEmployerDashboardData } from "@/lib/repository";
import { BillingCheckout } from "@/components/BillingCheckout";

export const dynamic = "force-dynamic";

export default async function EmployerBillingPage() {
  const session = await getSessionContext();
  if (!session.userId) redirect("/login?next=/employer/billing");

  const data = await getEmployerDashboardData(session.userId);
  if (data.needsOnboarding || !data.company) redirect("/employer");

  return (
    <div className="space-y-8">
      <Link href="/employer" className="text-sm font-semibold text-[var(--accent)] hover:underline">
        ← Back to employer console
      </Link>
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Billing, Credits & GST Invoices</h1>
        <p className="text-sm text-slate-600 mt-1">
          Seller state code: <strong>{APP_CONFIG.billing.sellerStateCode}</strong> · All prices ex-GST (18%). Phase 1a uses one-time Razorpay Orders only (Subscriptions ship in Phase 1b with bundled featured + DB perks).
        </p>
      </div>

      <BillingCheckout
        sellerStateCode={APP_CONFIG.billing.sellerStateCode}
        defaultBuyerName={data.company.legal_name || data.company.name}
        defaultGstin={data.company.gstin || ""}
        defaultStateCode={data.company.billing_state_code || APP_CONFIG.billing.sellerStateCode}
      />

      <section className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-800">Coming in Phase 1b — Subscriptions (not billed in Phase 1a)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600">
          {PHASE_1B_PLANS_PREVIEW.map((p) => (
            <div key={p.code} className="rounded-lg bg-white border border-slate-200 p-4">
              <p className="font-semibold text-slate-900 text-sm">
                {p.name} — ₹{p.monthlyInr.toLocaleString("en-IN")}/mo (or ₹{p.annualInr.toLocaleString("en-IN")}/yr one-time*)
              </p>
              <p className="mt-1">{p.summary}</p>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-slate-500">
          *Annual plans are sold as one-time orders to stay clear of RBI&apos;s ₹15,000 AFA-free mandate cap.
        </p>
      </section>

      <section className="space-y-3">
        <h2 id="inv-cap" className="text-lg font-semibold text-slate-900">GST tax invoices ({data.invoices.length})</h2>
        <div tabIndex={0} role="region" aria-labelledby="inv-cap" className="table-wrapper">
          <table className="responsive-table">
            <thead>
              <tr>
                <th>Invoice No</th>
                <th>Description</th>
                <th>Place of Supply</th>
                <th>Total (incl. GST)</th>
                <th>PDF</th>
              </tr>
            </thead>
            <tbody>
              {data.invoices.map((inv) => (
                <tr key={inv.id}>
                  <th className="font-mono text-xs">{inv.invoice_number}</th>
                  <td data-label="Description">{inv.description}</td>
                  <td data-label="Place of Supply" className="text-xs">{inv.place_of_supply}</td>
                  <td data-label="Total">{formatInrFromPaise(inv.total_paise)}</td>
                  <td data-label="PDF">
                    <a href={`/api/billing/invoices/${inv.id}`} className="text-xs font-semibold text-[var(--accent)] hover:underline">
                      Download PDF
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 id="ledger-cap" className="text-lg font-semibold text-slate-900">Credit ledger ({data.ledger.length} entries)</h2>
        <div tabIndex={0} role="region" aria-labelledby="ledger-cap" className="table-wrapper">
          <table className="responsive-table">
            <thead>
              <tr>
                <th>Reason</th>
                <th>Delta</th>
                <th>Source ref</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {data.ledger.map((l) => (
                <tr key={l.id}>
                  <th className="capitalize">{l.reason.replace("_", " ")}</th>
                  <td data-label="Delta" className={l.delta > 0 ? "text-emerald-700 font-semibold" : "text-red-700 font-semibold"}>
                    {l.delta > 0 ? `+${l.delta}` : l.delta}
                  </td>
                  <td data-label="Source ref" className="font-mono text-xs">{l.source_ref}</td>
                  <td data-label="Notes" className="text-xs text-slate-600">{l.notes || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
