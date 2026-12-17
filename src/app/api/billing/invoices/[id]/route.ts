import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/config";
import { generateGstInvoicePdf } from "@/lib/invoice-pdf";
import { getInvoiceForDownload } from "@/lib/repository";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionContext();
  if (!session.userId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { id } = await context.params;
  const result = await getInvoiceForDownload(id, session.userId, session.isAdmin);
  if (!result) {
    return NextResponse.json({ error: "Invoice not found or unauthorized." }, { status: 404 });
  }

  let pdfBytes: Uint8Array | null = null;
  if (isSupabaseConfigured() && result.pdfPath) {
    const admin = createSupabaseAdminClient();
    const { data } = admin ? await admin.storage.from("invoices").download(result.pdfPath) : { data: null };
    if (data) {
      pdfBytes = new Uint8Array(await data.arrayBuffer());
    }
  }

  if (!pdfBytes) {
    pdfBytes = await generateGstInvoicePdf(result.invoice);
  }

  const safeFilename = `${result.invoice.invoice_number.replace(/[^A-Z0-9-]/gi, "_")}.pdf`;

  return new NextResponse(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${safeFilename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
