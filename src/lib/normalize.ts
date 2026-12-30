import type { JobLocation, SalaryPeriod } from "@/lib/types";

const CITY_MAP: Record<string, { city: string; state: string; state_code: string }> = {
  bengaluru: { city: "Bengaluru", state: "Karnataka", state_code: "29" },
  bangalore: { city: "Bengaluru", state: "Karnataka", state_code: "29" },
  blr: { city: "Bengaluru", state: "Karnataka", state_code: "29" },
  mumbai: { city: "Mumbai", state: "Maharashtra", state_code: "27" },
  bombay: { city: "Mumbai", state: "Maharashtra", state_code: "27" },
  "navi mumbai": { city: "Mumbai", state: "Maharashtra", state_code: "27" },
  pune: { city: "Pune", state: "Maharashtra", state_code: "27" },
  hyderabad: { city: "Hyderabad", state: "Telangana", state_code: "36" },
  hyd: { city: "Hyderabad", state: "Telangana", state_code: "36" },
  secunderabad: { city: "Hyderabad", state: "Telangana", state_code: "36" },
  delhi: { city: "New Delhi", state: "Delhi", state_code: "07" },
  "new delhi": { city: "New Delhi", state: "Delhi", state_code: "07" },
  ncr: { city: "Delhi NCR", state: "Delhi", state_code: "07" },
  "delhi ncr": { city: "Delhi NCR", state: "Delhi", state_code: "07" },
  gurugram: { city: "Gurugram", state: "Haryana", state_code: "06" },
  gurgaon: { city: "Gurugram", state: "Haryana", state_code: "06" },
  noida: { city: "Noida", state: "Uttar Pradesh", state_code: "09" },
  chennai: { city: "Chennai", state: "Tamil Nadu", state_code: "33" },
  madras: { city: "Chennai", state: "Tamil Nadu", state_code: "33" },
  kolkata: { city: "Kolkata", state: "West Bengal", state_code: "19" },
  calcutta: { city: "Kolkata", state: "West Bengal", state_code: "19" },
  ahmedabad: { city: "Ahmedabad", state: "Gujarat", state_code: "24" },
  vadodara: { city: "Vadodara", state: "Gujarat", state_code: "24" },
  baroda: { city: "Vadodara", state: "Gujarat", state_code: "24" },
  surat: { city: "Surat", state: "Gujarat", state_code: "24" },
  nagpur: { city: "Nagpur", state: "Maharashtra", state_code: "27" },
  mysuru: { city: "Mysuru", state: "Karnataka", state_code: "29" },
  mysore: { city: "Mysuru", state: "Karnataka", state_code: "29" },
  jaipur: { city: "Jaipur", state: "Rajasthan", state_code: "08" },
  kochi: { city: "Kochi", state: "Kerala", state_code: "32" },
  cochin: { city: "Kochi", state: "Kerala", state_code: "32" },
  thiruvananthapuram: { city: "Thiruvananthapuram", state: "Kerala", state_code: "32" },
  trivandrum: { city: "Thiruvananthapuram", state: "Kerala", state_code: "32" },
  visakhapatnam: { city: "Visakhapatnam", state: "Andhra Pradesh", state_code: "37" },
  vizag: { city: "Visakhapatnam", state: "Andhra Pradesh", state_code: "37" },
  indore: { city: "Indore", state: "Madhya Pradesh", state_code: "23" },
  chandigarh: { city: "Chandigarh", state: "Chandigarh", state_code: "04" },
  coimbatore: { city: "Coimbatore", state: "Tamil Nadu", state_code: "33" },
  patna: { city: "Patna", state: "Bihar", state_code: "10" },
  bhagalpur: { city: "Bhagalpur", state: "Bihar", state_code: "10" },
  bhubaneswar: { city: "Bhubaneswar", state: "Odisha", state_code: "21" },
  lucknow: { city: "Lucknow", state: "Uttar Pradesh", state_code: "09" },
  remote: { city: "Remote", state: "All India", state_code: "00" },
};

export function normalizeCity(raw: string): JobLocation {
  const key = raw.trim().toLowerCase().replace(/\s+/g, " ");
  const matched = CITY_MAP[key];
  if (matched) {
    return { ...matched, country: "IN" };
  }
  return {
    city: raw.trim(),
    state: "",
    state_code: "00",
    country: "IN",
  };
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);
}

/** Normalizes INR salaries to annual INR for consistent sorting/filtering. */
export function normalizeAnnualInr(
  amount: number | null | undefined,
  period: SalaryPeriod,
  currency: string = "INR"
): number | null {
  if (amount === null || amount === undefined || amount < 0) return null;
  if (currency.toUpperCase() !== "INR") return null;
  switch (period) {
    case "year":
      return Math.round(amount);
    case "month":
    case "stipend_month":
      return Math.round(amount * 12);
    case "hour":
      return Math.round(amount * 2080);
  }
}

export function formatSalaryDisplay(
  min: number | null,
  max: number | null,
  currency: string,
  period: SalaryPeriod
): string {
  if (min === null && max === null) return "Not disclosed";
  const fmtLpa = (n: number) => `₹${(n / 100_000).toFixed(n % 100_000 === 0 ? 0 : 1)} LPA`;
  const fmtMonthly = (n: number) => `₹${n.toLocaleString("en-IN")}/mo`;
  const fmtGeneric = (n: number) => `${currency} ${n.toLocaleString("en-IN")}`;

  const fmt = (n: number) => {
    if (currency.toUpperCase() === "INR" && period === "year" && n >= 100_000) return fmtLpa(n);
    if (currency.toUpperCase() === "INR" && (period === "month" || period === "stipend_month")) return fmtMonthly(n);
    return fmtGeneric(n);
  };

  if (min !== null && max !== null && min !== max) return `${fmt(min)} – ${fmt(max)}`;
  return fmt((min ?? max)!);
}

export function daysAgoLabel(isoDate: string, now: Date = new Date()): string {
  const diffMs = now.getTime() - new Date(isoDate).getTime();
  const days = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
  if (days === 0) return "Posted today";
  if (days === 1) return "Posted 1 day ago";
  return `Posted ${days} days ago`;
}
