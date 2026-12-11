import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireMe } from "@/lib/session";
import { money, shortDate, daysUntil, label, FUND_POOLS } from "@/lib/labels";
import { StageChip, DaysChip } from "@/components/stage-chip";

type Item = {
  case_id: string;
  case_number: string;
  stage_key: string;
  stage_label: string;
  next_action: string | null;
  next_action_date: string | null;
  forfeiture_deadline: string | null;
  attorney_needed: boolean;
  assigned_to: string | null;
  state: string;
  county_name: string;
  street_address: string;
  surplus_amount: number | null;
  fund_pool: string;
  primary_claimant: string | null;
  bucket: "deadline" | "overdue" | "due_today" | "no_next_step" | "upcoming";
};

export default async function TodayPage() {
  const me = await requireMe();
  const supabase = await createClient();
  const { data, error } = await supabase.from("today_items").select("*");
  const items = (data ?? []) as Item[];

  const deadlines = items
    .filter((i) => i.bucket === "deadline")
    .sort((a, b) => (a.forfeiture_deadline ?? "").localeCompare(b.forfeiture_deadline ?? ""));
  const due = items
    .filter((i) => i.bucket === "overdue" || i.bucket === "due_today")
    .sort((a, b) => (a.next_action_date ?? "").localeCompare(b.next_action_date ?? ""));
  const noNext = items.filter((i) => i.bucket === "no_next_step");
  const attorney = items.filter((i) => i.attorney_needed);
  const mine = items.filter((i) => i.assigned_to === me.id).length;

  const today = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="h1">Today</h1>
          <p className="mt-1 text-sm text-muted">{today}</p>
        </div>
        <Link href="/cases/new" className="btn-primary">+ Add case</Link>
      </div>

      {error && <p className="card text-red-700">Couldn&apos;t load today&apos;s list: {error.message}</p>}

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Tile label="Open cases" value={items.length} />
        <Tile label="Due or overdue" value={due.length} tone={due.length ? "amber" : undefined} />
        <Tile label="Forfeit within 30 days" value={deadlines.length} tone={deadlines.length ? "red" : undefined} />
        <Tile label="Assigned to you" value={mine} />
      </div>

      <Section title="Forfeiture deadlines, next 30 days" empty="No cases forfeit in the next 30 days.">
        {deadlines.map((i) => (
          <Row key={i.case_id} i={i} right={<DaysChip days={daysUntil(i.forfeiture_deadline)} />} sub={`Forfeits ${shortDate(i.forfeiture_deadline)}`} />
        ))}
      </Section>

      <Section title="Next steps due" empty="Nothing due today. Nice.">
        {due.map((i) => (
          <Row
            key={i.case_id}
            i={i}
            sub={`${i.next_action ?? "Next step"} · ${i.bucket === "overdue" ? "was due" : "due"} ${shortDate(i.next_action_date)}`}
            right={<DaysChip days={daysUntil(i.next_action_date)} />}
          />
        ))}
      </Section>

      <div className="grid gap-6 md:grid-cols-2">
        <Section title="Attorney or reviewer needed" empty="No cases flagged.">
          {attorney.map((i) => (
            <Row key={i.case_id} i={i} sub={i.next_action ?? ""} />
          ))}
        </Section>
        <Section title="Open cases with no next step" empty="Every open case has a next step.">
          {noNext.map((i) => (
            <Row key={i.case_id} i={i} sub="Set a next step so this case doesn't stall" />
          ))}
        </Section>
      </div>
    </div>
  );
}

function Tile({ label, value, tone }: { label: string; value: number; tone?: "red" | "amber" }) {
  const color = tone === "red" ? "text-red-700" : tone === "amber" ? "text-amber-700" : "text-forest";
  return (
    <div className="card">
      <div className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</div>
      <div className={`mt-1 font-serif text-4xl font-bold ${color}`}>{value}</div>
    </div>
  );
}

function Section({ title, empty, children }: { title: string; empty: string; children: React.ReactNode[] }) {
  return (
    <section className="card">
      <h2 className="h2 mb-3">{title}</h2>
      {children.length === 0 ? <p className="text-sm text-muted">{empty}</p> : <div className="divide-y divide-line">{children}</div>}
    </section>
  );
}

function Row({ i, sub, right }: { i: Item; sub: string; right?: React.ReactNode }) {
  return (
    <Link href={`/cases/${i.case_id}`} className="flex items-center gap-4 py-3 hover:bg-cream/60">
      <div className="min-w-0 flex-1">
        <div className="font-semibold">{i.primary_claimant ?? i.street_address}</div>
        <div className="truncate text-sm text-muted">
          {i.county_name}, {i.state} · {label(FUND_POOLS, i.fund_pool)} · {money(i.surplus_amount)}
          {sub ? ` · ${sub}` : ""}
        </div>
      </div>
      <StageChip stageKey={i.stage_key} label={i.stage_label} />
      {right}
    </Link>
  );
}
