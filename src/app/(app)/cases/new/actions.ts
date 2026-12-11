"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createCase } from "@/lib/cases";
import { str, num } from "@/lib/forms";
import type { SaleType, FundPool, Capacity, FundsRoute } from "@/lib/labels";

export async function addCase(_prev: string | null, f: FormData) {
  const supabase = await createClient();
  let id: string;
  try {
    id = await createCase(supabase, {
      state: str(f, "state") ?? "",
      county: str(f, "county") ?? "",
      street_address: str(f, "street_address") ?? "",
      city: str(f, "city"),
      postal_code: str(f, "postal_code"),
      parcel_number: str(f, "parcel_number"),
      court_case_number: str(f, "court_case_number"),
      sale_type: (str(f, "sale_type") ?? "unknown") as SaleType,
      fund_pool: (str(f, "fund_pool") ?? "unknown") as FundPool,
      sale_date: str(f, "sale_date"),
      surplus_amount: num(f, "surplus_amount"),
      stage_key: str(f, "stage_key") ?? "held",
      fee_percent: num(f, "fee_percent"),
      funds_route: (str(f, "funds_route") ?? "unknown") as FundsRoute,
      forfeiture_deadline: str(f, "forfeiture_deadline"),
      next_action: str(f, "next_action"),
      next_action_date: str(f, "next_action_date"),
      claimant: {
        full_name: str(f, "claimant_name") ?? "",
        capacity: (str(f, "capacity") ?? "former_owner") as Capacity,
        on_behalf_of: str(f, "on_behalf_of"),
        phone: str(f, "phone"),
        email: str(f, "email"),
        mailing_address: str(f, "mailing_address"),
      },
    });
  } catch (e) {
    return (e as Error).message;
  }
  redirect(`/cases/${id}`);
}
