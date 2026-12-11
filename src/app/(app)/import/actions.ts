"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createCase, type NewCaseInput } from "@/lib/cases";

export type ImportResult = { row: number; ok: boolean; message: string; caseId?: string };

export async function importCases(fileName: string, sourceNote: string, rows: { row: number; input: NewCaseInput }[]) {
  const supabase = await createClient();
  const { data: batch, error } = await supabase
    .from("import_batches")
    .insert({ file_name: fileName, source_note: sourceNote || null, row_count: rows.length })
    .select("id")
    .single();
  if (error) return { error: `Couldn't start the import: ${error.message}`, results: [] as ImportResult[] };

  const results: ImportResult[] = [];
  for (const r of rows) {
    try {
      const caseId = await createCase(supabase, { ...r.input, import_batch_id: batch.id });
      results.push({ row: r.row, ok: true, message: "Imported", caseId });
    } catch (e) {
      results.push({ row: r.row, ok: false, message: (e as Error).message });
    }
  }
  const created = results.filter((r) => r.ok).length;
  await supabase
    .from("import_batches")
    .update({ created_count: created, skipped_count: results.length - created })
    .eq("id", batch.id);

  revalidatePath("/cases");
  revalidatePath("/today");
  return { error: null, results };
}
