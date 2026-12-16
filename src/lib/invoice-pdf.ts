import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { INDIAN_STATES } from "@/lib/gst";
import type { InvoiceRecord } from "@/lib/types";

function formatAmount(paise: number): string {
  return `INR ${(paise / 100).toFixed(2)}`;
}

/**
 * Generates an Indian GST-compliant tax invoice PDF purely in JS (pdf-lib).
 * Uses INR text prefix because PDF Standard Helvetica lacks the Unicode rupee glyph.
 */
export async function generateGstInvoicePdf(invoice: InvoiceRecord): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]); // A4
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const ink = rgb(0.11, 0.14, 0.2);
  const muted = rgb(0.4, 0.45, 0.53);
  const accent = rgb(0.06, 0.35, 0.65);
  const line = rgb(0.84, 0.87, 0.91);

  let y = 790;
  const drawText = (text: string, x: number, yPos: number, size = 10, f = font, color = ink) => {
    page.drawText(text, { x, y: yPos, size, font: f, color });
  };

  drawText("TAX INVOICE", 48, y, 20, bold, accent);
  drawText(`Invoice No: ${invoice.invoice_number}`, 360, y + 4, 10, bold);
  y -= 14;
  drawText(`Financial Year: 20${invoice.financial_year}`, 360, y, 9, font, muted);
  y -= 13;
  drawText(`Issued: ${new Date(invoice.issued_at).toLocaleDateString("en-IN")}`, 360, y, 9, font, muted);

  y -= 28;
  page.drawLine({ start: { x: 48, y }, end: { x: 547, y }, thickness: 1, color: line });
  y -= 22;

  // Seller & Buyer columns
  drawText("SOLD BY", 48, y, 8, bold, muted);
  drawText("BILLED TO", 310, y, 8, bold, muted);
  y -= 15;
  drawText(invoice.seller_name, 48, y, 11, bold);
  drawText(invoice.buyer_name, 310, y, 11, bold);
  y -= 14;
  drawText(invoice.seller_address, 48, y, 9, font, muted);
  drawText(invoice.buyer_address || "India", 310, y, 9, font, muted);
  y -= 13;
  const sellerState = INDIAN_STATES[invoice.seller_state_code] || invoice.seller_state_code;
  drawText(`State: ${sellerState} (${invoice.seller_state_code})`, 48, y, 9);
  drawText(`Place of Supply: ${invoice.place_of_supply}`, 310, y, 9);
  y -= 13;
  drawText(`GSTIN: ${invoice.seller_gstin || "Unregistered / Pending"}`, 48, y, 9);
  drawText(`GSTIN: ${invoice.buyer_gstin || "Unregistered (B2C)"}`, 310, y, 9);
  y -= 13;
  drawText(`Reverse Charge: ${invoice.reverse_charge ? "Yes" : "No"}`, 310, y, 9, font, muted);

  y -= 32;
  // Line items table header
  page.drawRectangle({ x: 48, y: y - 6, width: 499, height: 24, color: rgb(0.95, 0.96, 0.98) });
  drawText("Description", 56, y + 2, 9, bold);
  drawText("SAC", 300, y + 2, 9, bold);
  drawText("Taxable Value", 455, y + 2, 9, bold);
  y -= 28;
  drawText(invoice.description, 56, y, 10);
  drawText(invoice.sac_code, 300, y, 10);
  drawText(formatAmount(invoice.taxable_paise), 455, y, 10);

  y -= 24;
  page.drawLine({ start: { x: 48, y }, end: { x: 547, y }, thickness: 1, color: line });
  y -= 22;

  const drawTotalRow = (label: string, paise: number, isBold = false) => {
    drawText(label, 340, y, isBold ? 11 : 10, isBold ? bold : font, isBold ? ink : muted);
    drawText(formatAmount(paise), 455, y, isBold ? 11 : 10, isBold ? bold : font, ink);
    y -= 17;
  };

  drawTotalRow("Taxable Value", invoice.taxable_paise);
  if (invoice.igst_paise > 0) {
    drawTotalRow("IGST (18%)", invoice.igst_paise);
  } else {
    drawTotalRow("CGST (9%)", invoice.cgst_paise);
    drawTotalRow("SGST (9%)", invoice.sgst_paise);
  }
  y -= 4;
  page.drawLine({ start: { x: 335, y: y + 12 }, end: { x: 547, y: y + 12 }, thickness: 1, color: accent });
  drawTotalRow("Total Invoice Amount", invoice.total_paise, true);

  y -= 40;
  drawText("Notes:", 48, y, 9, bold, muted);
  y -= 14;
  drawText("1. Computer-generated tax invoice; no signature required.", 48, y, 8.5, font, muted);
  y -= 12;
  drawText("2. Confirm SAC code classification with your CA before claiming Input Tax Credit.", 48, y, 8.5, font, muted);
  y -= 12;
  drawText("3. Credit refund policy: full refund within 7 days only if unused & unpublished (scam rejections excluded).", 48, y, 8.5, font, muted);

  return doc.save();
}
