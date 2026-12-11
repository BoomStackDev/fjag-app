"use client";

import { useActionState } from "react";
import { addCase } from "./actions";
import { Select, Field } from "@/components/select";
import { SALE_TYPES, FUND_POOLS, CAPACITIES, FUNDS_ROUTES } from "@/lib/labels";

export function NewCaseForm({ stages, canEditFee }: { stages: Record<string, string>; canEditFee: boolean }) {
  const [error, action, pending] = useActionState(addCase, null);
  return (
    <form action={action} className="space-y-6">
      <section className="card space-y-4">
        <h2 className="h2">Claimant</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Full name *"><input name="claimant_name" className="input" required /></Field>
          <Field label="Signs as"><Select name="capacity" options={CAPACITIES} /></Field>
          <Field label="On behalf of" hint="Trust or estate name, if any"><input name="on_behalf_of" className="input" /></Field>
          <Field label="Phone"><input name="phone" className="input" /></Field>
          <Field label="Email"><input name="email" type="email" className="input" /></Field>
          <Field label="Mailing address"><input name="mailing_address" className="input" /></Field>
        </div>
      </section>

      <section className="card space-y-4">
        <h2 className="h2">Property and sale</h2>
        <div className="grid gap-4 md:grid-cols-4">
          <Field label="State *"><input name="state" className="input uppercase" maxLength={2} placeholder="OH" required /></Field>
          <Field label="County *"><input name="county" className="input" placeholder="Cuyahoga" required /></Field>
          <div className="md:col-span-2"><Field label="Street address *"><input name="street_address" className="input" required /></Field></div>
          <Field label="City"><input name="city" className="input" /></Field>
          <Field label="ZIP"><input name="postal_code" className="input" /></Field>
          <Field label="Parcel number"><input name="parcel_number" className="input" /></Field>
          <Field label="Court case number"><input name="court_case_number" className="input" placeholder="CV20-941650" /></Field>
          <Field label="Sale type"><Select name="sale_type" options={SALE_TYPES} defaultValue="unknown" /></Field>
          <Field label="Who holds the money"><Select name="fund_pool" options={FUND_POOLS} defaultValue="unknown" /></Field>
          <Field label="Sale date"><input name="sale_date" type="date" className="input" /></Field>
          <Field label="Surplus amount"><input name="surplus_amount" inputMode="decimal" className="input" placeholder="$0.00" /></Field>
        </div>
      </section>

      <section className="card space-y-4">
        <h2 className="h2">Case</h2>
        <div className="grid gap-4 md:grid-cols-4">
          <Field label="Stage"><Select name="stage_key" options={stages} defaultValue="held" /></Field>
          {canEditFee && <Field label="Fee %"><input name="fee_percent" inputMode="decimal" className="input" placeholder="35" /></Field>}
          <Field label="Funds route"><Select name="funds_route" options={FUNDS_ROUTES} defaultValue="unknown" /></Field>
          <Field label="Forfeiture deadline"><input name="forfeiture_deadline" type="date" className="input" /></Field>
          <div className="md:col-span-3"><Field label="Next step"><input name="next_action" className="input" placeholder="Call to confirm mailing address" /></Field></div>
          <Field label="Next step date"><input name="next_action_date" type="date" className="input" /></Field>
        </div>
      </section>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <button className="btn-primary" disabled={pending}>{pending ? "Saving…" : "Save case"}</button>
    </form>
  );
}
