// Plain-English labels for the values stored in the database.

export const SALE_TYPES = {
  tax_deed: "Tax deed sale",
  tax_foreclosure: "Tax foreclosure",
  judicial_mortgage_foreclosure: "Judicial mortgage foreclosure",
  trustee_sale: "Trustee sale",
  other: "Other",
  unknown: "Unknown",
} as const;

export const FUND_POOLS = {
  treasurer_tax_surplus: "Treasurer (tax surplus)",
  clerk_held_surplus: "Clerk of courts",
  state_unclaimed_funds: "State unclaimed funds",
  other: "Other",
  unknown: "Unknown",
} as const;

export const CAPACITIES = {
  former_owner: "Former owner",
  heir: "Heir",
  trustee: "Trustee",
  personal_representative: "Personal representative (estate)",
  lienholder: "Lienholder",
  other: "Other",
} as const;

export const FUNDS_ROUTES = {
  direct_to_client: "County pays the client directly",
  attorney_trust_account: "Through an attorney's trust account",
  other: "Other",
  unknown: "Not set",
} as const;

export const EVENT_TYPES = {
  note: "Note",
  call: "Call",
  email: "Email",
  letter: "Letter",
  notarization: "Notarization",
  court_filing: "Court filing",
  hearing: "Hearing",
  order: "Order received",
  payment: "Payment",
  other: "Other",
  // written by the app:
  stage_change: "Stage change",
  created: "Case created",
  imported: "Case imported",
} as const;

// Types a person can log by hand (the rest are written by the app).
export const LOGGABLE_EVENTS = [
  "note", "call", "email", "letter", "notarization", "court_filing", "hearing", "order", "payment", "other",
] as const;

export type SaleType = keyof typeof SALE_TYPES;
export type FundPool = keyof typeof FUND_POOLS;
export type Capacity = keyof typeof CAPACITIES;
export type FundsRoute = keyof typeof FUNDS_ROUTES;

export function label<T extends Record<string, string>>(map: T, key: string | null | undefined) {
  if (!key) return "—";
  return (map as Record<string, string>)[key] ?? key;
}

export const money = (n: number | string | null | undefined) =>
  n === null || n === undefined || n === ""
    ? "—"
    : Number(n).toLocaleString("en-US", { style: "currency", currency: "USD" });

export function shortDate(d: string | null | undefined) {
  if (!d) return "—";
  // Dates without a time are stored as YYYY-MM-DD; show them without timezone shifts.
  const [y, m, day] = d.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, day).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function dateTime(d: string | null | undefined) {
  if (!d) return "—";
  return new Date(d).toLocaleString("en-US", {
    month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
  });
}

export function daysUntil(d: string | null | undefined) {
  if (!d) return null;
  const [y, m, day] = d.slice(0, 10).split("-").map(Number);
  const target = new Date(y, m - 1, day);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}
