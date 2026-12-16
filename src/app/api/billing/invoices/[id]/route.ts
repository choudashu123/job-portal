import { NextResponse } from "next/server";
import { generateGstInvoicePdf } from "@/lib/invoice-pdf";
import { getInvoiceById } from "@/lib/repository";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const invoice = await getInvoiceById(id);
  if (!invoice) {
    return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
  }

  const pdfBytes = await generateGstInvoicePdf(invoice);
  const safeFilename = `${invoice.invoice_number.replace(/[^A-Z0-9-]/gi, "_")}.pdf`;

  return new NextResponse(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${safeFilename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
