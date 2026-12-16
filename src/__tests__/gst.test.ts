import { describe, expect, it } from "vitest";
import { calculateGst, formatGstDocNumber, getIndianFinancialYear, isValidGstin } from "@/lib/gst";

describe("GST calculation & FY invoice series", () => {
  it("computes intra-state CGST 9% + SGST 9% when buyer matches seller state (Bihar 10)", () => {
    const res = calculateGst(49900, "10", "10");
    expect(res.isIntraState).toBe(true);
    expect(res.cgstPaise).toBe(4491);
    expect(res.sgstPaise).toBe(4491);
    expect(res.igstPaise).toBe(0);
    expect(res.totalPaise).toBe(58882);
    expect(res.placeOfSupply).toBe("Bihar (10)");
  });

  it("computes inter-state IGST 18% when buyer is Karnataka (29) and seller is Bihar (10)", () => {
    const res = calculateGst(129900, "29", "10");
    expect(res.isIntraState).toBe(false);
    expect(res.cgstPaise).toBe(0);
    expect(res.sgstPaise).toBe(0);
    expect(res.igstPaise).toBe(23382);
    expect(res.totalPaise).toBe(153282);
  });

  it("computes odd paise rounding cleanly without losing 1 paisa", () => {
    const res = calculateGst(101, "29", "29", 18);
    expect(res.cgstPaise + res.sgstPaise).toBe(res.gstPaise);
    expect(res.totalPaise).toBe(res.taxablePaise + res.gstPaise);
  });

  it("formats Indian financial year correctly across March/April boundary", () => {
    expect(getIndianFinancialYear(new Date("2026-12-16T00:00:00+05:30"))).toBe("26-27");
    expect(getIndianFinancialYear(new Date("2027-03-31T23:00:00+05:30"))).toBe("26-27");
    expect(getIndianFinancialYear(new Date("2027-04-01T00:30:00+05:30"))).toBe("27-28");
  });

  it("guarantees GST document number is <= 16 chars", () => {
    const num = formatGstDocNumber("JP", "26-27", 1);
    expect(num).toBe("JP/26-27/00001");
    expect(num.length).toBeLessThanOrEqual(16);
    expect(() => formatGstDocNumber("JOBP", "26-27", 123456789)).toThrow();
  });

  it("validates GSTIN format & state code", () => {
    expect(isValidGstin("29AABCK1234F1Z5")).toBe(true);
    expect(isValidGstin("99AABCK1234F1Z5")).toBe(false);
    expect(isValidGstin("INVALID")).toBe(false);
  });
});
