"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import Papa from "papaparse";
import {
  IMPORT_FIELDS, guessMapping, type ImportFieldKey,
  normalizeSaleType, normalizeFundPool, normalizeCapacity, normalizeFundsRoute,
  normalizeStage, normalizeDate, normalizeNumber,
} from "@/lib/import-fields";
import type { NewCaseInput } from "@/lib/cases";
import type { SaleType, FundPool, Capacity, FundsRoute } from "@/lib/labels";
import { importCases, type ImportResult } from "./actions";

type Stage = { key: string; label: string };
type Checked = { row: number; input: NewCaseInput | null; problems: string[]; preview: Record<string, string> };

export function Importer({ stages, canEditFee }: { stages: Stage[]; canEditFee: boolean }) {
  const [fileName, setFileName] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = useState<Record<string, ImportFieldKey | "">>({});
  const [sourceNote, setSourceNote] = useState("");
  const [results, setResults] = useState<ImportResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onFile(file: File) {
    setResults(null);
    setError(null);
    setFileName(file.name);
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: "greedy",
      complete: (res) => {
        const hs = (res.meta.fields ?? []).filter((h) => h.trim() !== "");
        setHeaders(hs);
        setRows(res.data);
        setMapping(guessMapping(hs));
      },
      error: (e) => setError(`Couldn't read that file: ${e.message}`),
    });
  }

  const checked: Checked[] = useMemo(() => {
    const colFor = (k: ImportFieldKey) => Object.keys(mapping).find((h) => mapping[h] === k);
    const get = (r: Record<string, string>, k: ImportFieldKey) => {
      const h = colFor(k);
      return h ? String(r[h] ?? "").trim() : "";
    };
    return rows.map((r, i) => {
      const problems: string[] = [];
      for (const f of IMPORT_FIELDS) if ("required" in f && f.required && !get(r, f.key)) problems.push(`${f.label} is empty`);
      const state = get(r, "state").toUpperCase();
      if (state && !/^[A-Z]{2}$/.test(state)) problems.push(`State "${state}" should be two letters, like OH`);

      const amount = normalizeNumber(get(r, "surplus_amount"));
      if (amount === "bad") problems.push("Surplus amount isn't a number");
      const fee = normalizeNumber(get(r, "fee_percent"));
      if (fee === "bad") problems.push("Fee % isn't a number");
      if (fee !== null && fee !== "bad" && !canEditFee) problems.push("Only an admin can import a fee %");
      const dates = (["sale_date", "forfeiture_deadline", "next_action_date"] as const).map((k) => {
        const d = normalizeDate(get(r, k));
        if (d === "bad") problems.push(`${IMPORT_FIELDS.find((f) => f.key === k)!.label} isn't a date`);
        return d === "bad" ? null : d;
      });
      const stage = normalizeStage(get(r, "stage"), stages);
      if (stage === null) problems.push(`Stage "${get(r, "stage")}" isn't one of: ${stages.map((s) => s.label).join(", ")}`);

      const input: NewCaseInput = {
        state,
        county: get(r, "county"),
        street_address: get(r, "street_address"),
        city: get(r, "city") || null,
        postal_code: get(r, "postal_code") || null,
        parcel_number: get(r, "parcel_number") || null,
        court_case_number: get(r, "court_case_number") || null,
        sale_type: normalizeSaleType(get(r, "sale_type")) as SaleType,
        fund_pool: normalizeFundPool(get(r, "fund_pool")) as FundPool,
        sale_date: dates[0],
        surplus_amount: amount === "bad" ? null : amount,
        stage_key: stage ?? "held",
        fee_percent: fee === "bad" ? null : fee,
        funds_route: normalizeFundsRoute(get(r, "funds_route")) as FundsRoute,
        attorney_name: get(r, "attorney_name") || null,
        forfeiture_deadline: dates[1],
        next_action: get(r, "next_action") || null,
        next_action_date: dates[2],
        notes: get(r, "notes") || null,
        external_ref: get(r, "external_ref") || null,
        claimant: {
          full_name: get(r, "claimant_name"),
          capacity: normalizeCapacity(get(r, "capacity")) as Capacity,
          on_behalf_of: get(r, "on_behalf_of") || null,
          phone: get(r, "phone") || null,
          email: get(r, "email") || null,
          mailing_address: get(r, "mailing_address") || null,
        },
      };
      return {
        row: i + 2, // spreadsheet row number (row 1 is the header)
        input: problems.length ? null : input,
        problems,
        preview: {
          Claimant: get(r, "claimant_name"),
          County: `${get(r, "county")}, ${state}`,
          Address: get(r, "street_address"),
          Surplus: get(r, "surplus_amount"),
          Stage: stages.find((s) => s.key === (stage ?? "held"))?.label ?? "",
        },
      };
    });
  }, [rows, mapping, stages, canEditFee]);

  const good = checked.filter((c) => c.input);
  const bad = checked.filter((c) => !c.input);

  function runImport() {
    startTransition(async () => {
      const res = await importCases(fileName, sourceNote, good.map((c) => ({ row: c.row, input: c.input! })));
      if (res.error) setError(res.error);
      setResults(res.results);
    });
  }

  if (results) {
    const ok = results.filter((r) => r.ok).length;
    return (
      <div className="card space-y-3">
        <h2 className="h2">Import finished</h2>
        <p>{ok} of {results.length} cases imported{bad.length ? `, and ${bad.length} rows were skipped before import because of problems` : ""}.</p>
        <ul className="space-y-1 text-sm">
          {results.filter((r) => !r.ok).map((r) => (
            <li key={r.row} className="text-red-700">Row {r.row}: {r.message}</li>
          ))}
        </ul>
        <div className="flex gap-3">
          <Link href="/cases" className="btn-primary">See the cases</Link>
          <button className="btn-secondary" onClick={() => { setRows([]); setHeaders([]); setResults(null); }}>Import another file</button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="card space-y-3">
        <h2 className="h2">1. Choose the spreadsheet</h2>
        <p className="text-sm text-muted">
          Save Patrick&apos;s case list as a CSV file (in Excel or Google Sheets: File → Download / Save as → CSV). The first row should be the column names.
        </p>
        <input type="file" accept=".csv,text/csv" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        {error && <p className="text-sm text-red-700">{error}</p>}
      </section>

      {headers.length > 0 && (
        <section className="card space-y-3">
          <h2 className="h2">2. Match the columns</h2>
          <p className="text-sm text-muted">The app guessed where it could. Fix any that are wrong. Columns set to &quot;Skip&quot; aren&apos;t imported.</p>
          <div className="grid gap-2 md:grid-cols-2">
            {headers.map((h) => (
              <label key={h} className="flex items-center gap-3 text-sm">
                <span className="w-1/2 truncate font-medium" title={h}>{h}</span>
                <select
                  className="input"
                  value={mapping[h] ?? ""}
                  onChange={(e) => setMapping({ ...mapping, [h]: e.target.value as ImportFieldKey | "" })}
                >
                  <option value="">Skip</option>
                  {IMPORT_FIELDS.map((f) => (
                    <option key={f.key} value={f.key}>{f.label}{"required" in f && f.required ? " *" : ""}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </section>
      )}

      {rows.length > 0 && (
        <section className="card space-y-3">
          <h2 className="h2">3. Check before saving</h2>
          <p className="text-sm">
            <strong>{good.length}</strong> rows are ready. {bad.length > 0 && <span className="text-red-700"><strong>{bad.length}</strong> have problems and will be skipped. Fix them in the spreadsheet and import them again later.</span>}
          </p>
          <div className="max-h-96 overflow-auto rounded-lg border border-line">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-cream">
                <tr>
                  <th className="th">Row</th>
                  {["Claimant", "County", "Address", "Surplus", "Stage"].map((h) => <th key={h} className="th">{h}</th>)}
                  <th className="th">Problems</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {checked.map((c) => (
                  <tr key={c.row} className={c.input ? "" : "bg-red-50"}>
                    <td className="td text-muted">{c.row}</td>
                    {Object.values(c.preview).map((v, i) => <td key={i} className="td">{v}</td>)}
                    <td className="td text-red-700">{c.problems.join("; ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <label className="block">
            <span className="field-label">Where this list came from (optional)</span>
            <input className="input" value={sourceNote} onChange={(e) => setSourceNote(e.target.value)} placeholder="Patrick's active cases sheet, December 2026" />
          </label>
          <button className="btn-primary" disabled={pending || good.length === 0} onClick={runImport}>
            {pending ? "Importing…" : `Import ${good.length} cases`}
          </button>
        </section>
      )}
    </div>
  );
}
