import { APP_CONFIG } from "@/lib/config";

export const INDIAN_STATES: Record<string, string> = {
  "01": "Jammu and Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "11": "Sikkim",
  "12": "Arunachal Pradesh",
  "13": "Nagaland",
  "14": "Manipur",
  "15": "Mizoram",
  "16": "Tripura",
  "17": "Meghalaya",
  "18": "Assam",
  "19": "West Bengal",
  "20": "Jharkhand",
  "21": "Odisha",
  "22": "Chhattisgarh",
  "23": "Madhya Pradesh",
  "24": "Gujarat",
  "26": "Dadra and Nagar Haveli and Daman and Diu",
  "27": "Maharashtra",
  "29": "Karnataka",
  "30": "Goa",
  "31": "Lakshadweep",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "34": "Puducherry",
  "35": "Andaman and Nicobar Islands",
  "36": "Telangana",
  "37": "Andhra Pradesh",
  "38": "Ladakh",
};

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export function isValidGstin(gstin: string | null | undefined): boolean {
  if (!gstin) return false;
  const cleaned = gstin.trim().toUpperCase();
  if (!GSTIN_REGEX.test(cleaned)) return false;
  return cleaned.slice(0, 2) in INDIAN_STATES;
}

/** Returns the 2-digit GST state code embedded in a GSTIN, or null if malformed. */
export function gstinStateCode(gstin: string | null | undefined): string | null {
  const cleaned = (gstin ?? "").trim().toUpperCase();
  const code = cleaned.slice(0, 2);
  return /^[0-9]{2}$/.test(code) && code in INDIAN_STATES ? code : null;
}

/** A registered buyer's place of supply must equal the state encoded in their GSTIN. */
export function gstinMatchesState(gstin: string | null | undefined, stateCode: string): boolean {
  if (!gstin || !gstin.trim()) return true; // B2C buyers have no GSTIN to cross-check
  return gstinStateCode(gstin) === stateCode.trim().padStart(2, "0");
}

export interface GstBreakdown {
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  gstPaise: number;
  totalPaise: number;
  isIntraState: boolean;
  placeOfSupply: string;
}

/**
 * Computes Indian GST split in integer paise.
 * Intra-state (buyer state == seller state): CGST 9% + SGST 9%
 * Inter-state (buyer state != seller state): IGST 18%
 */
export function calculateGst(
  taxablePaise: number,
  buyerStateCode: string,
  sellerStateCode: string = APP_CONFIG.billing.sellerStateCode,
  gstRatePct: number = APP_CONFIG.billing.gstRatePct
): GstBreakdown {
  if (!Number.isInteger(taxablePaise) || taxablePaise < 0) {
    throw new Error("taxablePaise must be a non-negative integer");
  }
  const normalizedBuyer = buyerStateCode.trim().padStart(2, "0");
  const normalizedSeller = sellerStateCode.trim().padStart(2, "0");
  const stateName = INDIAN_STATES[normalizedBuyer];
  if (!stateName) {
    throw new Error(`Unsupported Indian GST state code: ${buyerStateCode}`);
  }

  const isIntraState = normalizedBuyer === normalizedSeller;
  const totalGst = Math.round((taxablePaise * gstRatePct) / 100);

  if (isIntraState) {
    const cgstPaise = Math.floor(totalGst / 2);
    const sgstPaise = totalGst - cgstPaise;
    return {
      taxablePaise,
      cgstPaise,
      sgstPaise,
      igstPaise: 0,
      gstPaise: totalGst,
      totalPaise: taxablePaise + totalGst,
      isIntraState: true,
      placeOfSupply: `${stateName} (${normalizedBuyer})`,
    };
  }

  return {
    taxablePaise,
    cgstPaise: 0,
    sgstPaise: 0,
    igstPaise: totalGst,
    gstPaise: totalGst,
    totalPaise: taxablePaise + totalGst,
    isIntraState: false,
    placeOfSupply: `${stateName} (${normalizedBuyer})`,
  };
}

/** Returns Indian financial year string (Apr-Mar), e.g., "26-27" for Dec 2026. */
export function getIndianFinancialYear(date: Date = new Date()): string {
  const ist = new Date(date.getTime() + 5.5 * 60 * 60 * 1000);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth() + 1;
  const fyStart = month >= 4 ? year % 100 : (year - 1) % 100;
  const fyEnd = (fyStart + 1) % 100;
  return `${String(fyStart).padStart(2, "0")}-${String(fyEnd).padStart(2, "0")}`;
}

/** Formats consecutive GST invoice number guaranteed <= 16 chars (e.g., "JP/26-27/00001"). */
export function formatGstDocNumber(prefix: string, financialYear: string, sequence: number): string {
  const cleanPrefix = prefix.replace(/[^A-Z0-9]/gi, "").toUpperCase().slice(0, 4) || "JP";
  const seqStr = String(sequence).padStart(5, "0");
  const candidate = `${cleanPrefix}/${financialYear}/${seqStr}`;
  if (candidate.length > 16) {
    throw new Error(`GST document number exceeds 16 characters: ${candidate}`);
  }
  return candidate;
}

export function formatInrFromPaise(paise: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: paise % 100 === 0 ? 0 : 2,
  }).format(paise / 100);
}
