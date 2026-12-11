// The columns the importer understands, and the header names it recognizes
// automatically. Anything it can't match can be picked by hand on screen.
export const IMPORT_FIELDS = [
  { key: "claimant_name", label: "Claimant name", required: true, aliases: ["name", "claimant", "owner", "client", "former owner", "owner name"] },
  { key: "state", label: "State", required: true, aliases: ["st"] },
  { key: "county", label: "County", required: true, aliases: [] },
  { key: "street_address", label: "Property address", required: true, aliases: ["address", "property", "property address", "street"] },
  { key: "city", label: "City", aliases: [] },
  { key: "postal_code", label: "ZIP", aliases: ["zip", "zip code", "postal"] },
  { key: "parcel_number", label: "Parcel number", aliases: ["parcel", "apn", "parcel id"] },
  { key: "court_case_number", label: "Court case number", aliases: ["case number", "case no", "court case", "case #"] },
  { key: "sale_type", label: "Sale type", aliases: ["sale", "type"] },
  { key: "fund_pool", label: "Who holds the money", aliases: ["pool", "fund pool", "held by"] },
  { key: "sale_date", label: "Sale date", aliases: [] },
  { key: "surplus_amount", label: "Surplus amount", aliases: ["surplus", "amount", "excess", "excess funds", "overage"] },
  { key: "stage", label: "Stage", aliases: ["status"] },
  { key: "fee_percent", label: "Fee %", aliases: ["fee", "fee percent", "contingency"] },
  { key: "funds_route", label: "Funds route", aliases: [] },
  { key: "attorney_name", label: "Attorney", aliases: ["attorney", "lawyer"] },
  { key: "forfeiture_deadline", label: "Forfeiture deadline", aliases: ["deadline", "forfeit", "forfeiture"] },
  { key: "next_action", label: "Next step", aliases: ["next", "next action", "to do"] },
  { key: "next_action_date", label: "Next step date", aliases: ["follow up", "follow-up", "next date"] },
  { key: "capacity", label: "Signs as (heir, trustee…)", aliases: ["capacity", "relationship", "role"] },
  { key: "on_behalf_of", label: "On behalf of (trust/estate)", aliases: ["estate", "trust"] },
  { key: "phone", label: "Phone", aliases: ["phone number", "cell"] },
  { key: "email", label: "Email", aliases: ["e-mail"] },
  { key: "mailing_address", label: "Mailing address", aliases: ["mailing"] },
  { key: "external_ref", label: "Patrick's own ID", aliases: ["id", "ref", "reference", "file"] },
  { key: "notes", label: "Notes", aliases: ["note", "comments"] },
] as const;

export type ImportFieldKey = (typeof IMPORT_FIELDS)[number]["key"];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9#%]+/g, " ").trim();

export function guessMapping(headers: string[]): Record<string, ImportFieldKey | ""> {
  const out: Record<string, ImportFieldKey | ""> = {};
  const used = new Set<string>();
  for (const h of headers) {
    const n = norm(h);
    const hit = IMPORT_FIELDS.find(
      (f) => !used.has(f.key) && (norm(f.key.replace(/_/g, " ")) === n || norm(f.label) === n || (f.aliases as readonly string[]).includes(n)),
    );
    out[h] = hit ? hit.key : "";
    if (hit) used.add(hit.key);
  }
  return out;
}

// Turn loose spreadsheet words into the app's values.
export function normalizeSaleType(v: string) {
  const s = norm(v);
  if (!s) return "unknown";
  if (s.includes("deed")) return "tax_deed";
  if (s.includes("trustee")) return "trustee_sale";
  if (s.includes("mortgage") || s.includes("judicial") || s.includes("sheriff")) return "judicial_mortgage_foreclosure";
  if (s.includes("tax")) return "tax_foreclosure";
  return "other";
}
export function normalizeFundPool(v: string) {
  const s = norm(v);
  if (!s) return "unknown";
  if (s.includes("treas") || s.includes("auditor") || s.includes("fiscal")) return "treasurer_tax_surplus";
  if (s.includes("clerk") || s.includes("court")) return "clerk_held_surplus";
  if (s.includes("state")) return "state_unclaimed_funds";
  return "other";
}
export function normalizeCapacity(v: string) {
  const s = norm(v);
  if (!s) return "former_owner";
  if (s.includes("heir") || s.includes("son") || s.includes("daughter") || s.includes("spouse")) return "heir";
  if (s.includes("trust")) return "trustee";
  if (s.includes("estate") || s.includes("executor") || s.includes("administrator") || s.includes("representative")) return "personal_representative";
  if (s.includes("lien")) return "lienholder";
  if (s.includes("owner")) return "former_owner";
  return "other";
}
export function normalizeFundsRoute(v: string) {
  const s = norm(v);
  if (!s) return "unknown";
  if (s.includes("trust") || s.includes("attorney")) return "attorney_trust_account";
  if (s.includes("direct") || s.includes("client")) return "direct_to_client";
  return "other";
}
export function normalizeStage(v: string, stages: { key: string; label: string }[]) {
  const s = norm(v);
  if (!s) return "held";
  return stages.find((x) => norm(x.key.replace(/_/g, " ")) === s || norm(x.label) === s)?.key ?? null;
}
export function normalizeDate(v: string): string | null | "bad" {
  const s = v.trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (m) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${y}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? "bad" : d.toISOString().slice(0, 10);
}
export function normalizeNumber(v: string): number | null | "bad" {
  const s = v.replace(/[$,%\s]/g, "");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : "bad";
}
