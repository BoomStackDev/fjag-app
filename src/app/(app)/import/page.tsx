import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireMe, can } from "@/lib/session";
import { Importer } from "./importer";

export default async function ImportPage() {
  const me = await requireMe();
  if (!can(me, "imports.run")) redirect("/today");
  const supabase = await createClient();
  const [{ data: stages }, { data: batches }] = await Promise.all([
    supabase.from("case_stages").select("key, label").order("sort_order"),
    supabase.from("import_batches").select("*").order("created_at", { ascending: false }).limit(10),
  ]);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="h1">Import cases</h1>
        <p className="mt-1 text-sm text-muted">Bring Patrick&apos;s active cases in from a spreadsheet, so the hub doesn&apos;t start empty. Each row becomes one case with its property and claimant.</p>
      </div>
      <Importer stages={stages ?? []} canEditFee={can(me, "financials.edit")} />
      {(batches ?? []).length > 0 && (
        <section className="card">
          <h2 className="h2 mb-3">Past imports</h2>
          <ul className="divide-y divide-line text-sm">
            {batches!.map((b) => (
              <li key={b.id} className="flex justify-between py-2">
                <span>{b.file_name}{b.source_note ? ` · ${b.source_note}` : ""}</span>
                <span className="text-muted">{b.created_count} imported, {b.skipped_count} failed · {new Date(b.created_at).toLocaleDateString()}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
