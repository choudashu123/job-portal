import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { INDIAN_STATES } from "@/lib/gst";
import type { InvoiceRecord } from "@/lib/types";

function formatAmount(paise: number): string {
  return `INR ${(paise / 100).toFixed(2)}`;
}

const WINANSI_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\u20B9/g, "INR "], // ₹
  [/[\u2018\u2019\u201A\u2032]/g, "'"],
  [/[\u201C\u201D\u201E\u2033]/g, '"'],
  [/[\u2013\u2014\u2212]/g, "-"],
  [/\u2026/g, "..."],
  [/\u2022/g, "*"],
  [/[\u00A0\u2007\u202F\u200B]/g, " "],
  [/[\r\n\t]+/g, " "],
];

/**
 * Converts arbitrary user text (buyer names, addresses, pack descriptions) into a string that
 * pdf-lib's StandardFonts (WinAnsi encoding) can render without throwing.
 * Latin diacritics are folded (Śrī → Sri); unsupported scripts (Devanagari, CJK, emoji) become "?".
 */
export function toWinAnsiSafe(input: string | null | undefined): string {
  let text = String(input ?? "");
  for (const [pattern, replacement] of WINANSI_REPLACEMENTS) {
    text = text.replace(pattern, replacement);
  }
  text = text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  let out = "";
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    // Printable ASCII + Latin-1 supplement are safe in WinAnsi.
    out += (cp >= 0x20 && cp <= 0x7e) || (cp >= 0xa1 && cp <= 0xff) ? ch : "?";
  }
  return out.replace(/\?{2,}/g, "?").replace(/ {2,}/g, " ").trim();
}

/** Greedy word wrap by rendered width; hard-breaks single words longer than the column. */
export function wrapText(text: string, font: PDFFont, size: number, maxWidth: number, maxLines = 4): string[] {
  const words = toWinAnsiSafe(text).split(" ").filter(Boolean);
  const lines: string[] = [];
  let current = "";
  const fits = (s: string) => font.widthOfTextAtSize(s, size) <= maxWidth;

  const pushWord = (word: string) => {
    let rest = word;
    while (!fits(rest)) {
      let cut = rest.length - 1;
      while (cut > 1 && !fits(rest.slice(0, cut))) cut--;
      lines.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    current = rest;
  };

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (fits(candidate)) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = "";
      pushWord(word);
    }
  }
  if (current) lines.push(current);
  if (lines.length === 0) return [""];

  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last.length > 1 && !fits(`${last}...`)) last = last.slice(0, -1);
    kept[maxLines - 1] = `${last}...`;
    return kept;
  }
  return lines;
}

/**
 * Generates an Indian GST-compliant tax invoice PDF purely in JS (pdf-lib).
 * Uses INR text prefix because PDF Standard Helvetica lacks the Unicode rupee glyph;
 * all dynamic text is WinAnsi-sanitized and wrapped to its column.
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

  const LEFT = 48;
  const RIGHT_COL = 310;
  const COL_WIDTH = 235;

  let y = 790;
  const drawText = (text: string, x: number, yPos: number, size = 10, f = font, color = ink) => {
    page.drawText(toWinAnsiSafe(text), { x, y: yPos, size, font: f, color });
  };
  /** Draws wrapped text; returns the number of lines used. */
  const drawWrapped = (text: string, x: number, yPos: number, width: number, size = 10, f = font, color = ink, maxLines = 4) => {
    const lines = wrapText(text, f, size, width, maxLines);
    lines.forEach((ln, i) => page.drawText(ln, { x, y: yPos - i * (size + 3), size, font: f, color }));
    return lines.length;
  };

  drawText("TAX INVOICE", LEFT, y, 20, bold, accent);
  drawText(`Invoice No: ${invoice.invoice_number}`, 360, y + 4, 10, bold);
  y -= 14;
  drawText(`Financial Year: 20${invoice.financial_year}`, 360, y, 9, font, muted);
  y -= 13;
  drawText(`Issued: ${new Date(invoice.issued_at).toLocaleDateString("en-IN")}`, 360, y, 9, font, muted);

  y -= 28;
  page.drawLine({ start: { x: LEFT, y }, end: { x: 547, y }, thickness: 1, color: line });
  y -= 22;

  // Seller & Buyer columns
  drawText("SOLD BY", LEFT, y, 8, bold, muted);
  drawText("BILLED TO", RIGHT_COL, y, 8, bold, muted);
  y -= 15;
  const nameLines = Math.max(
    drawWrapped(invoice.seller_name, LEFT, y, COL_WIDTH, 11, bold, ink, 2),
    drawWrapped(invoice.buyer_name, RIGHT_COL, y, COL_WIDTH, 11, bold, ink, 3)
  );
  y -= nameLines * 14;
  const addrLines = Math.max(
    drawWrapped(invoice.seller_address, LEFT, y, COL_WIDTH, 9, font, muted, 3),
    drawWrapped(invoice.buyer_address || "India", RIGHT_COL, y, COL_WIDTH, 9, font, muted, 3)
  );
  y -= addrLines * 12 + 1;
  const sellerState = INDIAN_STATES[invoice.seller_state_code] || invoice.seller_state_code;
  drawText(`State: ${sellerState} (${invoice.seller_state_code})`, LEFT, y, 9);
  drawText(`Place of Supply: ${invoice.place_of_supply}`, RIGHT_COL, y, 9);
  y -= 13;
  drawText(`GSTIN: ${invoice.seller_gstin || "Unregistered / Pending"}`, LEFT, y, 9);
  drawText(`GSTIN: ${invoice.buyer_gstin || "Unregistered (B2C)"}`, RIGHT_COL, y, 9);
  y -= 13;
  drawText(`Reverse Charge: ${invoice.reverse_charge ? "Yes" : "No"}`, RIGHT_COL, y, 9, font, muted);

  y -= 32;
  // Line items table header
  page.drawRectangle({ x: LEFT, y: y - 6, width: 499, height: 24, color: rgb(0.95, 0.96, 0.98) });
  drawText("Description", 56, y + 2, 9, bold);
  drawText("SAC", 300, y + 2, 9, bold);
  drawText("Taxable Value", 455, y + 2, 9, bold);
  y -= 28;
  const descLines = drawWrapped(invoice.description, 56, y, 230, 10, font, ink, 3);
  drawText(invoice.sac_code, 300, y, 10);
  drawText(formatAmount(invoice.taxable_paise), 455, y, 10);

  y -= 24 + (descLines - 1) * 13;
  page.drawLine({ start: { x: LEFT, y }, end: { x: 547, y }, thickness: 1, color: line });
  y -= 22;

  const drawTotalRow = (label: string, paise: number, isBold = false) => {
    drawText(label, isBold ? 318 : 340, y, isBold ? 11 : 10, isBold ? bold : font, isBold ? ink : muted);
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
  drawText("Notes:", LEFT, y, 9, bold, muted);
  y -= 14;
  drawText("1. Computer-generated tax invoice; no signature required.", LEFT, y, 8.5, font, muted);
  y -= 12;
  drawText("2. Confirm SAC code classification with your CA before claiming Input Tax Credit.", LEFT, y, 8.5, font, muted);
  y -= 12;
  drawText("3. Credit refund policy: full refund within 7 days only if unused & unpublished (scam rejections excluded).", LEFT, y, 8.5, font, muted);

  return doc.save();
}
