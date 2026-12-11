import type { SupabaseClient } from "@supabase/supabase-js";
import type { SaleType, FundPool, Capacity, FundsRoute } from "@/lib/labels";

export type NewCaseInput = {
  state: string;
  county: string;
  street_address: string;
  city?: string | null;
  postal_code?: string | null;
  parcel_number?: string | null;
  court_case_number?: string | null;
  sale_type?: SaleType;
  fund_pool?: FundPool;
  sale_date?: string | null;
  surplus_amount?: number | null;
  stage_key?: string;
  fee_percent?: number | null;
  funds_route?: FundsRoute;
  attorney_name?: string | null;
  forfeiture_deadline?: string | null;
  next_action?: string | null;
  next_action_date?: string | null;
  agreement_signed_on?: string | null;
  notes?: string | null;
  external_ref?: string | null;
  import_batch_id?: string | null;
  claimant?: {
    full_name: string;
    capacity?: Capacity;
    on_behalf_of?: string | null;
    share_percent?: number | null;
    phone?: string | null;
    email?: string | null;
    mailing_address?: string | null;
  } | null;
};

// Finds the county (or adds it), then adds the property, the case and the
// first claimant. Returns the new case id. Throws with a readable message.
export async function createCase(supabase: SupabaseClient, input: NewCaseInput): Promise<string> {
  const state = input.state.trim().toUpperCase();
  const countyName = tidyCounty(input.county);
  if (!/^[A-Z]{2}$/.test(state)) throw new Error(`"${input.state}" isn't a two-letter state code`);
  if (!countyName) throw new Error("County is missing");
  if (!input.street_address?.trim()) throw new Error("Property address is missing");

  let { data: county } = await supabase
    .from("counties")
    .select("id")
    .eq("state", state)
    .ilike("name", countyName)
    .maybeSingle();
  if (!county) {
    const { data, error } = await supabase.from("counties").insert({ state, name: countyName }).select("id").single();
    if (error) throw new Error(`Couldn't add county: ${error.message}`);
    county = data;
  }

  const { data: property, error: pErr } = await supabase
    .from("properties")
    .insert({
      county_id: county!.id,
      street_address: input.street_address.trim(),
      city: input.city ?? null,
      postal_code: input.postal_code ?? null,
      parcel_number: input.parcel_number ?? null,
      court_case_number: input.court_case_number ?? null,
      sale_type: input.sale_type ?? "unknown",
      fund_pool: input.fund_pool ?? "unknown",
      sale_date: input.sale_date ?? null,
      surplus_amount: input.surplus_amount ?? null,
    })
    .select("id")
    .single();
  if (pErr) throw new Error(`Couldn't save the property: ${pErr.message}`);

  const { data: kase, error: cErr } = await supabase
    .from("cases")
    .insert({
      property_id: property.id,
      stage_key: input.stage_key ?? "held",
      fee_percent: input.fee_percent ?? null,
      funds_route: input.funds_route ?? "unknown",
      attorney_name: input.attorney_name ?? null,
      forfeiture_deadline: input.forfeiture_deadline ?? null,
      next_action: input.next_action ?? null,
      next_action_date: input.next_action_date ?? null,
      agreement_signed_on: input.agreement_signed_on ?? null,
      notes: input.notes ?? null,
      external_ref: input.external_ref ?? null,
      import_batch_id: input.import_batch_id ?? null,
    })
    .select("id")
    .single();
  if (cErr) {
    await supabase.from("properties").delete().eq("id", property.id);
    throw new Error(`Couldn't save the case: ${cErr.message}`);
  }

  if (input.claimant?.full_name?.trim()) {
    const c = input.claimant;
    const { error } = await supabase.from("claimants").insert({
      case_id: kase.id,
      full_name: c.full_name.trim(),
      capacity: c.capacity ?? "former_owner",
      on_behalf_of: c.on_behalf_of ?? null,
      share_percent: c.share_percent ?? 100,
      is_primary: true,
      phone: c.phone ?? null,
      email: c.email ?? null,
      mailing_address: c.mailing_address ?? null,
    });
    if (error) throw new Error(`Case saved, but the claimant wasn't: ${error.message}`);
  }
  return kase.id;
}

function tidyCounty(name: string) {
  return name.trim().replace(/\s+county$/i, "").replace(/\s+/g, " ");
}
