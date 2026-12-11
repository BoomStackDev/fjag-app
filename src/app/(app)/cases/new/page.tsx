import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireMe, can } from "@/lib/session";
import { NewCaseForm } from "./new-case-form";

export default async function NewCasePage() {
  const me = await requireMe();
  const supabase = await createClient();
  const { data: stages } = await supabase.from("case_stages").select("key, label").order("sort_order");
  return (
    <div className="space-y-5">
      <Link href="/cases" className="text-sm text-muted hover:underline">← Cases</Link>
      <h1 className="h1">Add a case</h1>
      <NewCaseForm
        stages={Object.fromEntries((stages ?? []).map((s) => [s.key, s.label]))}
        canEditFee={can(me, "financials.edit")}
      />
    </div>
  );
}
