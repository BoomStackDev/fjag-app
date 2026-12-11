import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireMe, can } from "@/lib/session";
import {
  money, shortDate, dateTime, label, daysUntil,
  SALE_TYPES, FUND_POOLS, CAPACITIES, FUNDS_ROUTES, EVENT_TYPES, LOGGABLE_EVENTS,
} from "@/lib/labels";
import { StageChip, DaysChip } from "@/components/stage-chip";
import { Select, Field } from "@/components/select";
import { ActionForm } from "@/components/action-form";
import { updateCase, updateProperty, saveClaimant, removeClaimant, logEvent, deleteCase } from "./actions";

type Claimant = {
  id: string; full_name: string; capacity: string; on_behalf_of: string | null; share_percent: number;
  is_primary: boolean; phone: string | null; email: string | null; mailing_address: string | null; notes: string | null;
};

export default async function CasePage({ params }: PageProps<"/cases/[id]">) {
  const { id } = await params;
  const me = await requireMe();
  const supabase = await createClient();

  const { data: c } = await supabase
    .from("cases")
    .select("*, case_stages(label), properties(*, counties(state, name))")
    .eq("id", id)
    .maybeSingle();
  if (!c) notFound();

  const [{ data: claimants }, { data: events }, { data: stages }, { data: team }, { data: fin }, { data: claimFin }] =
    await Promise.all([
      supabase.from("claimants").select("*").eq("case_id", id).order("is_primary", { ascending: false }).order("created_at"),
      supabase.from("timeline_events").select("*, profiles:created_by(full_name, email)").eq("case_id", id).order("occurred_at", { ascending: false }),
      supabase.from("case_stages").select("key, label").order("sort_order"),
      supabase.from("profiles").select("id, full_name, email").eq("is_active", true),
      supabase.from("case_financials").select("*").eq("case_id", id).maybeSingle(),
      supabase.from("claimant_financials").select("*").eq("case_id", id),
    ]);

  const p = c.properties;
  const stageOptions = Object.fromEntries((stages ?? []).map((s) => [s.key, s.label]));
  const teamOptions = { "": "Nobody", ...Object.fromEntries((team ?? []).map((t) => [t.id, t.full_name || t.email])) };
  const claimantList = (claimants ?? []) as Claimant[];
  const primary = claimantList.find((x) => x.is_primary) ?? claimantList[0];
  const finByClaimant = new Map((claimFin ?? []).map((r) => [r.claimant_id, r]));
  const shareTotal = claimantList.reduce((s, x) => s + Number(x.share_percent), 0);
  const canFee = can(me, "financials.edit");

  return (
    <div className="space-y-6">
      <Link href="/cases" className="text-sm text-muted hover:underline">← Cases</Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="h1">{primary?.full_name ?? "New case"}</h1>
          <p className="mt-1 text-sm text-muted">
            {p.counties.name} County, {p.counties.state} · {label(FUND_POOLS, p.fund_pool)} · {c.case_number}
            {p.court_case_number ? ` · Court case ${p.court_case_number}` : ""} · {money(p.surplus_amount)}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <StageChip stageKey={c.stage_key} label={c.case_stages.label} />
            {c.attorney_needed && <span className="chip bg-red-50 text-red-700">Attorney / reviewer needed</span>}
            {c.forfeiture_deadline && (
              <span className="flex items-center gap-1 text-xs text-muted">
                Forfeits {shortDate(c.forfeiture_deadline)} <DaysChip days={daysUntil(c.forfeiture_deadline)} />
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left: timeline */}
        <div className="space-y-6 lg:col-span-2">
          <section className="card">
            <h2 className="h2 mb-3">Log an action</h2>
            <p className="mb-3 text-sm text-muted">Calls, notarizations, filings, hearings, orders, or anything done outside the app.</p>
            <ActionForm action={logEvent} submit="Add to timeline">
              <input type="hidden" name="case_id" value={id} />
              <div className="grid gap-3 md:grid-cols-4">
                <Field label="Type">
                  <Select name="event_type" options={Object.fromEntries(LOGGABLE_EVENTS.map((k) => [k, EVENT_TYPES[k]]))} />
                </Field>
                <Field label="Date"><input name="occurred_on" type="date" className="input" /></Field>
                <div className="md:col-span-4">
                  <Field label="What happened"><textarea name="summary" rows={2} className="input" required /></Field>
                </div>
              </div>
            </ActionForm>
          </section>

          <section className="card">
            <h2 className="h2 mb-3">Timeline</h2>
            <ol className="space-y-4">
              {(events ?? []).map((e) => (
                <li key={e.id} className="border-l-2 border-gold/60 pl-4">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    <span className={`chip ${e.is_system ? "bg-stone-100 text-stone-600" : "bg-forest/10 text-forest"}`}>
                      {label(EVENT_TYPES, e.event_type)}
                    </span>
                    <span>{dateTime(e.occurred_at)}</span>
                    <span>· {e.profiles?.full_name || e.profiles?.email || "App"}</span>
                  </div>
                  <div className="mt-1 whitespace-pre-wrap text-sm">{e.summary}</div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        {/* Right: case facts */}
        <div className="space-y-6">
          <section className="card">
            <h2 className="h2 mb-3">Fee math</h2>
            {fin ? (
              <dl className="space-y-1.5 text-sm">
                <Row k="Surplus" v={money(fin.surplus_amount)} />
                <Row k="Fee %" v={c.fee_percent === null ? "Not set" : `${Number(c.fee_percent)}%`} />
                <Row k="Claimed share" v={`${Number(fin.claimed_share_percent)}% · ${money(fin.claimed_amount)}`} />
                <Row k="FJAG fee" v={money(fin.fee_amount)} strong />
                <Row k="Net to claimants" v={money(fin.net_to_claimants)} strong />
              </dl>
            ) : (
              <p className="text-sm text-muted">You don&apos;t have access to the fee math.</p>
            )}
            <p className="mt-3 text-xs text-muted">Calculated by the app from the surplus, each claimant&apos;s share and the fee %. Nobody types these amounts.</p>
          </section>

          <section className="card">
            <h2 className="h2 mb-3">Case details</h2>
            <ActionForm action={updateCase}>
              <input type="hidden" name="case_id" value={id} />
              <div className="space-y-3">
                <Field label="Stage"><Select name="stage_key" options={stageOptions} defaultValue={c.stage_key} /></Field>
                <Field label="Next step"><input name="next_action" defaultValue={c.next_action ?? ""} className="input" /></Field>
                <Field label="Next step date"><input name="next_action_date" type="date" defaultValue={c.next_action_date ?? ""} className="input" /></Field>
                <Field label="Assigned to"><Select name="assigned_to" options={teamOptions} defaultValue={c.assigned_to ?? ""} /></Field>
                <Field label="Forfeiture deadline"><input name="forfeiture_deadline" type="date" defaultValue={c.forfeiture_deadline ?? ""} className="input" /></Field>
                {canFee ? (
                  <Field label="Fee %"><input name="fee_percent" defaultValue={c.fee_percent ?? ""} inputMode="decimal" className="input" /></Field>
                ) : null}
                <Field label="Agreement signed on"><input name="agreement_signed_on" type="date" defaultValue={c.agreement_signed_on ?? ""} className="input" /></Field>
                <Field label="Funds route"><Select name="funds_route" options={FUNDS_ROUTES} defaultValue={c.funds_route} /></Field>
                <Field label="Attorney (optional)"><input name="attorney_name" defaultValue={c.attorney_name ?? ""} className="input" /></Field>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="attorney_needed" defaultChecked={c.attorney_needed} /> Needs attorney or reviewer
                </label>
                <Field label="Notes"><textarea name="notes" rows={3} defaultValue={c.notes ?? ""} className="input" /></Field>
              </div>
            </ActionForm>
          </section>
        </div>
      </div>

      <section className="card">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="h2">Claimants</h2>
          <span className={`text-sm ${shareTotal === 100 ? "text-muted" : "text-amber-700"}`}>Shares total {shareTotal}%</span>
        </div>
        <div className="divide-y divide-line">
          {claimantList.map((cl) => {
            const f = finByClaimant.get(cl.id);
            return (
              <details key={cl.id} className="py-3">
                <summary className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="font-semibold">{cl.full_name}</span>
                  <span className="text-sm text-muted">
                    {label(CAPACITIES, cl.capacity)}{cl.on_behalf_of ? ` for ${cl.on_behalf_of}` : ""} · {Number(cl.share_percent)}%
                  </span>
                  {cl.is_primary && <span className="chip bg-gold/15 text-gold">Primary</span>}
                  {f && (
                    <span className="ml-auto text-sm">
                      Share {money(f.share_amount)} · Fee {money(f.fee_amount)} · Net <strong>{money(f.net_to_claimant)}</strong>
                    </span>
                  )}
                </summary>
                <div className="mt-3 text-sm text-muted">
                  {[cl.phone, cl.email, cl.mailing_address].filter(Boolean).join(" · ") || "No contact info yet"}
                </div>
                <ClaimantForm caseId={id} c={cl} />
                <form action={removeClaimant} className="mt-2">
                  <input type="hidden" name="case_id" value={id} />
                  <input type="hidden" name="claimant_id" value={cl.id} />
                  <button className="text-xs text-red-700 underline">Remove this claimant</button>
                </form>
              </details>
            );
          })}
        </div>
        <details className="mt-4">
          <summary className="btn-secondary cursor-pointer">+ Add a claimant</summary>
          <ClaimantForm caseId={id} />
        </details>
      </section>

      <section className="card">
        <h2 className="h2 mb-3">Property and sale</h2>
        <ActionForm action={updateProperty}>
          <input type="hidden" name="case_id" value={id} />
          <input type="hidden" name="property_id" value={p.id} />
          <div className="grid gap-3 md:grid-cols-4">
            <div className="md:col-span-2"><Field label="Street address"><input name="street_address" defaultValue={p.street_address} className="input" /></Field></div>
            <Field label="City"><input name="city" defaultValue={p.city ?? ""} className="input" /></Field>
            <Field label="ZIP"><input name="postal_code" defaultValue={p.postal_code ?? ""} className="input" /></Field>
            <Field label="Parcel number"><input name="parcel_number" defaultValue={p.parcel_number ?? ""} className="input" /></Field>
            <Field label="Court case number"><input name="court_case_number" defaultValue={p.court_case_number ?? ""} className="input" /></Field>
            <Field label="Sale type"><Select name="sale_type" options={SALE_TYPES} defaultValue={p.sale_type} /></Field>
            <Field label="Who holds the money"><Select name="fund_pool" options={FUND_POOLS} defaultValue={p.fund_pool} /></Field>
            <Field label="Sale date"><input name="sale_date" type="date" defaultValue={p.sale_date ?? ""} className="input" /></Field>
            <Field label="Surplus amount"><input name="surplus_amount" defaultValue={p.surplus_amount ?? ""} inputMode="decimal" className="input" /></Field>
            <div className="md:col-span-2"><Field label="Where the amount came from"><input name="surplus_source" defaultValue={p.surplus_source ?? ""} className="input" placeholder="County excess funds list, Dec 2026" /></Field></div>
          </div>
        </ActionForm>
      </section>

      {can(me, "cases.delete") && (
        <form action={deleteCase} className="text-right">
          <input type="hidden" name="case_id" value={id} />
          <button className="btn-danger">Delete this case</button>
        </form>
      )}
    </div>
  );
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted">{k}</dt>
      <dd className={strong ? "font-semibold text-forest" : ""}>{v}</dd>
    </div>
  );
}

function ClaimantForm({ caseId, c }: { caseId: string; c?: Claimant }) {
  return (
    <ActionForm action={saveClaimant} submit={c ? "Save claimant" : "Add claimant"} className="mt-3">
      <input type="hidden" name="case_id" value={caseId} />
      {c && <input type="hidden" name="claimant_id" value={c.id} />}
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="Full name"><input name="full_name" defaultValue={c?.full_name} className="input" required /></Field>
        <Field label="Signs as"><Select name="capacity" options={CAPACITIES} defaultValue={c?.capacity ?? "former_owner"} /></Field>
        <Field label="On behalf of"><input name="on_behalf_of" defaultValue={c?.on_behalf_of ?? ""} className="input" /></Field>
        <Field label="Share %"><input name="share_percent" defaultValue={c?.share_percent ?? 100} inputMode="decimal" className="input" /></Field>
        <Field label="Phone"><input name="phone" defaultValue={c?.phone ?? ""} className="input" /></Field>
        <Field label="Email"><input name="email" defaultValue={c?.email ?? ""} className="input" /></Field>
        <div className="md:col-span-2"><Field label="Mailing address"><input name="mailing_address" defaultValue={c?.mailing_address ?? ""} className="input" /></Field></div>
        <label className="flex items-end gap-2 pb-2 text-sm">
          <input type="checkbox" name="is_primary" defaultChecked={c?.is_primary ?? false} /> Primary contact
        </label>
      </div>
    </ActionForm>
  );
}
