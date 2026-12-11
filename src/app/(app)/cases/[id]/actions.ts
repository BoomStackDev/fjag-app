"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { str, num } from "@/lib/forms";

type Result = { ok: boolean; message: string } | null;
const done = (caseId: string, message = "Saved"): Result => {
  revalidatePath(`/cases/${caseId}`);
  return { ok: true, message };
};
const fail = (message: string): Result => ({ ok: false, message });

export async function updateCase(_prev: Result, f: FormData): Promise<Result> {
  const caseId = str(f, "case_id")!;
  const supabase = await createClient();
  const patch: Record<string, unknown> = {
    stage_key: str(f, "stage_key"),
    funds_route: str(f, "funds_route") ?? "unknown",
    attorney_name: str(f, "attorney_name"),
    attorney_needed: f.get("attorney_needed") === "on",
    forfeiture_deadline: str(f, "forfeiture_deadline"),
    agreement_signed_on: str(f, "agreement_signed_on"),
    next_action: str(f, "next_action"),
    next_action_date: str(f, "next_action_date"),
    assigned_to: str(f, "assigned_to"),
    notes: str(f, "notes"),
  };
  if (f.has("fee_percent")) patch.fee_percent = num(f, "fee_percent");
  const { error } = await supabase.from("cases").update(patch).eq("id", caseId);
  return error ? fail(error.message) : done(caseId);
}

export async function updateProperty(_prev: Result, f: FormData): Promise<Result> {
  const caseId = str(f, "case_id")!;
  const supabase = await createClient();
  const { error } = await supabase
    .from("properties")
    .update({
      street_address: str(f, "street_address") ?? undefined,
      city: str(f, "city"),
      postal_code: str(f, "postal_code"),
      parcel_number: str(f, "parcel_number"),
      court_case_number: str(f, "court_case_number"),
      sale_type: str(f, "sale_type") ?? "unknown",
      fund_pool: str(f, "fund_pool") ?? "unknown",
      sale_date: str(f, "sale_date"),
      surplus_amount: num(f, "surplus_amount"),
      surplus_source: str(f, "surplus_source"),
    })
    .eq("id", str(f, "property_id")!);
  return error ? fail(error.message) : done(caseId);
}

export async function saveClaimant(_prev: Result, f: FormData): Promise<Result> {
  const caseId = str(f, "case_id")!;
  const claimantId = str(f, "claimant_id");
  const name = str(f, "full_name");
  if (!name) return fail("Name is required");
  const row = {
    case_id: caseId,
    full_name: name,
    capacity: str(f, "capacity") ?? "former_owner",
    on_behalf_of: str(f, "on_behalf_of"),
    share_percent: num(f, "share_percent") ?? 100,
    is_primary: f.get("is_primary") === "on",
    phone: str(f, "phone"),
    email: str(f, "email"),
    mailing_address: str(f, "mailing_address"),
    notes: str(f, "notes"),
  };
  const supabase = await createClient();
  const { error } = claimantId
    ? await supabase.from("claimants").update(row).eq("id", claimantId)
    : await supabase.from("claimants").insert(row);
  if (error) {
    return fail(error.message.includes("more than 100") ? error.message : `Couldn't save: ${error.message}`);
  }
  return done(caseId, claimantId ? "Claimant updated" : "Claimant added");
}

export async function removeClaimant(f: FormData) {
  const caseId = str(f, "case_id")!;
  const supabase = await createClient();
  await supabase.from("claimants").delete().eq("id", str(f, "claimant_id")!);
  revalidatePath(`/cases/${caseId}`);
}

export async function logEvent(_prev: Result, f: FormData): Promise<Result> {
  const caseId = str(f, "case_id")!;
  const summary = str(f, "summary");
  if (!summary) return fail("Write a short note about what happened");
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const occurred = str(f, "occurred_on");
  const { error } = await supabase.from("timeline_events").insert({
    case_id: caseId,
    event_type: str(f, "event_type") ?? "note",
    summary,
    occurred_at: occurred ? new Date(`${occurred}T12:00:00`).toISOString() : new Date().toISOString(),
    created_by: claims?.claims?.sub,
  });
  return error ? fail(error.message) : done(caseId, "Added to the timeline");
}

export async function deleteCase(f: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("cases").delete().eq("id", str(f, "case_id")!);
  if (error) throw new Error(error.message);
  redirect("/cases");
}
