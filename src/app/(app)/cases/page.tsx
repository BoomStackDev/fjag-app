import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { money, shortDate, label, FUND_POOLS, SALE_TYPES } from "@/lib/labels";
import { StageChip } from "@/components/stage-chip";

type Row = {
  id: string;
  case_number: string;
  stage_key: string;
  attorney_needed: boolean;
  forfeiture_deadline: string | null;
  next_action_date: string | null;
  case_stages: { label: string; is_closed: boolean };
  properties: {
    street_address: string;
    court_case_number: string | null;
    surplus_amount: number | null;
    fund_pool: string;
    sale_type: string;
    counties: { state: string; name: string };
  };
  claimants: { full_name: string; is_primary: boolean }[];
};

export default async function CasesPage({ searchParams }: PageProps<"/cases">) {
  const sp = await searchParams;
  const stage = typeof sp.stage === "string" ? sp.stage : "open";
  const q = typeof sp.q === "string" ? sp.q.trim().toLowerCase() : "";

  const supabase = await createClient();
  const [{ data: stages }, { data, error }] = await Promise.all([
    supabase.from("case_stages").select("key, label, is_closed").order("sort_order"),
    supabase
      .from("cases")
      .select(
        "id, case_number, stage_key, attorney_needed, forfeiture_deadline, next_action_date, case_stages(label, is_closed), properties(street_address, court_case_number, surplus_amount, fund_pool, sale_type, counties(state, name)), claimants(full_name, is_primary)",
      )
      .order("created_at", { ascending: false }),
  ]);

  const all = (data ?? []) as unknown as Row[];
  const filtered = all.filter((c) => {
    if (stage === "open" && c.case_stages.is_closed) return false;
    if (stage === "attorney" && !c.attorney_needed) return false;
    if (stage !== "open" && stage !== "all" && stage !== "attorney" && c.stage_key !== stage) return false;
    if (q) {
      const hay = [
        c.case_number,
        c.properties.street_address,
        c.properties.court_case_number,
        c.properties.counties.name,
        ...c.claimants.map((x) => x.full_name),
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const count = (key: string) => all.filter((c) => c.stage_key === key).length;
  const tabs = [
    { key: "open", label: `Open (${all.filter((c) => !c.case_stages.is_closed).length})` },
    ...(stages ?? []).map((s) => ({ key: s.key, label: `${s.label} (${count(s.key)})` })),
    { key: "attorney", label: `Attorney needed (${all.filter((c) => c.attorney_needed).length})` },
    { key: "all", label: `All (${all.length})` },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="h1">Cases</h1>
          <p className="mt-1 text-sm text-muted">Every case in one place. Outside actions get recorded here.</p>
        </div>
        <Link href="/cases/new" className="btn-primary">+ Add case</Link>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={{ pathname: "/cases", query: { stage: t.key, ...(q ? { q } : {}) } }}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
              stage === t.key ? "bg-forest text-cream" : "border border-line bg-white text-muted hover:bg-cream"
            }`}
          >
            {t.label}
          </Link>
        ))}
        <form className="ml-auto" action="/cases">
          <input type="hidden" name="stage" value={stage} />
          <input name="q" defaultValue={q} placeholder="Search name, address, case #" className="input w-64" />
        </form>
      </div>

      {error && <p className="card text-red-700">Couldn&apos;t load cases: {error.message}</p>}

      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead className="border-b border-line">
            <tr>
              <th className="th">Claimant</th>
              <th className="th">County / pool</th>
              <th className="th">Sale</th>
              <th className="th text-right">Surplus</th>
              <th className="th">Stage</th>
              <th className="th">Next step</th>
              <th className="th">Forfeits</th>
              <th className="th">Flags</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {filtered.map((c) => {
              const primary = c.claimants.find((x) => x.is_primary) ?? c.claimants[0];
              const others = c.claimants.length - 1;
              return (
                <tr key={c.id} className="hover:bg-cream/60">
                  <td className="td">
                    <Link href={`/cases/${c.id}`} className="font-semibold text-ink hover:text-forest hover:underline">
                      {primary?.full_name ?? "(no claimant yet)"}
                    </Link>
                    {others > 0 && <span className="ml-1 text-xs text-muted">+{others}</span>}
                    <div className="text-xs text-muted">{c.case_number} · {c.properties.street_address}</div>
                  </td>
                  <td className="td">
                    {c.properties.counties.name}, {c.properties.counties.state}
                    <div className="text-xs text-muted">{label(FUND_POOLS, c.properties.fund_pool)}</div>
                  </td>
                  <td className="td text-xs">{label(SALE_TYPES, c.properties.sale_type)}</td>
                  <td className="td text-right font-semibold text-forest">{money(c.properties.surplus_amount)}</td>
                  <td className="td"><StageChip stageKey={c.stage_key} label={c.case_stages.label} /></td>
                  <td className="td text-xs">{shortDate(c.next_action_date)}</td>
                  <td className="td text-xs">{shortDate(c.forfeiture_deadline)}</td>
                  <td className="td">{c.attorney_needed && <span className="chip bg-red-50 text-red-700">Attorney</span>}</td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="td py-10 text-center text-muted">
                  No cases here yet. <Link href="/cases/new" className="underline">Add one</Link> or import Patrick&apos;s spreadsheet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
