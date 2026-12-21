import { formatInrFromPaise } from "@/lib/gst";
import type { CreditLedgerEntry, InvoiceRecord } from "@/lib/types";

export interface AdminBillingAuditData {
  invoices: InvoiceRecord[];
  ledger: CreditLedgerEntry[];
  companyNames: Record<string, string>;
  balances: Record<string, number>;
}

/** Read-only billing & credit-ledger audit view (PRD v2.1 Phase 1a "billing/ledger audit view"). */
export function AdminBillingAudit({ data }: { data: AdminBillingAuditData }) {
  const totals = data.invoices.reduce(
    (acc, inv) => ({
      taxable: acc.taxable + inv.taxable_paise,
      cgst: acc.cgst + inv.cgst_paise,
      sgst: acc.sgst + inv.sgst_paise,
      igst: acc.igst + inv.igst_paise,
      total: acc.total + inv.total_paise,
    }),
    { taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 }
  );
  const name = (id: string) => data.companyNames[id] || id.slice(0, 8);
  const grants = data.ledger.filter((l) => l.delta > 0).reduce((a, l) => a + l.delta, 0);
  const used = data.ledger.filter((l) => l.delta < 0).reduce((a, l) => a + l.delta, 0);

  const kpis: Array<[string, string]> = [
    ["Invoices", String(data.invoices.length)],
    ["Taxable value", formatInrFromPaise(totals.taxable)],
    ["CGST + SGST", formatInrFromPaise(totals.cgst + totals.sgst)],
    ["IGST", formatInrFromPaise(totals.igst)],
    ["Gross billed", formatInrFromPaise(totals.total)],
    ["Credits granted / used", `${grants} / ${Math.abs(used)}`],
  ];

  return (
    <section className="space-y-4" aria-labelledby="billing-audit-h">
      <h2 id="billing-audit-h" className="text-lg font-bold text-slate-900 tracking-tight">
        Billing &amp; ledger audit
      </h2>
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {kpis.map(([label, value]) => (
          <div key={label} className="surface-card p-3.5">
            <p className="text-[11px] font-medium text-slate-500">{label}</p>
            <p className="text-lg font-extrabold text-slate-900 tabular-nums">{value}</p>
          </div>
        ))}
      </div>

      <div tabIndex={0} role="region" aria-label="Invoices" className="table-wrapper">
        <table className="responsive-table">
          <thead>
            <tr>
              <th>Invoice</th>
              <th>Buyer</th>
              <th>Place of supply</th>
              <th>Taxable</th>
              <th>Tax split</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {data.invoices.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center text-sm text-slate-500 py-6">No invoices issued yet.</td>
              </tr>
            ) : (
              data.invoices.map((inv) => (
                <tr key={inv.id}>
                  <th>
                    <span className="font-mono text-xs">{inv.invoice_number}</span>
                    <div className="text-[11px] font-normal text-slate-500">{new Date(inv.issued_at).toLocaleDateString("en-IN")}</div>
                  </th>
                  <td data-label="Buyer" className="text-xs">
                    {inv.buyer_name}
                    <div className="font-mono text-[11px] text-slate-500">{inv.buyer_gstin || "B2C"}</div>
                  </td>
                  <td data-label="Place of supply" className="text-xs">{inv.place_of_supply}</td>
                  <td data-label="Taxable" className="text-xs tabular-nums">{formatInrFromPaise(inv.taxable_paise)}</td>
                  <td data-label="Tax split" className="text-xs tabular-nums">
                    {inv.igst_paise > 0
                      ? `IGST ${formatInrFromPaise(inv.igst_paise)}`
                      : `CGST ${formatInrFromPaise(inv.cgst_paise)} + SGST ${formatInrFromPaise(inv.sgst_paise)}`}
                  </td>
                  <td data-label="Total" className="text-xs font-bold tabular-nums">{formatInrFromPaise(inv.total_paise)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-4 items-start">
        <div tabIndex={0} role="region" aria-label="Credit ledger" className="table-wrapper">
          <table className="responsive-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Company</th>
                <th>Reason</th>
                <th>Delta</th>
                <th>Reference</th>
              </tr>
            </thead>
            <tbody>
              {data.ledger.slice(0, 100).map((l) => (
                <tr key={l.id}>
                  <th className="text-xs font-normal tabular-nums">{new Date(l.created_at).toLocaleDateString("en-IN")}</th>
                  <td data-label="Company" className="text-xs">{name(l.company_id)}</td>
                  <td data-label="Reason" className="text-xs capitalize">{l.reason.replace("_", " ")}</td>
                  <td data-label="Delta" className={`text-xs font-bold tabular-nums ${l.delta > 0 ? "text-emerald-700" : "text-red-700"}`}>
                    {l.delta > 0 ? `+${l.delta}` : l.delta} {l.credit_type}
                  </td>
                  <td data-label="Reference" className="font-mono text-[11px] text-slate-500 max-w-[220px] truncate">{l.source_ref}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="surface-card p-4 space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Active job-credit balances</p>
          {Object.keys(data.balances).length === 0 ? (
            <p className="text-sm text-slate-500">No ledger activity.</p>
          ) : (
            <ul className="text-sm space-y-1">
              {Object.entries(data.balances).map(([cid, bal]) => (
                <li key={cid} className="flex justify-between gap-2">
                  <span className="truncate">{name(cid)}</span>
                  <span className="font-bold tabular-nums">{bal}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-[11px] text-slate-500">Balances are sums of unexpired ledger rows (ledger is the source of truth).</p>
        </div>
      </div>
    </section>
  );
}
