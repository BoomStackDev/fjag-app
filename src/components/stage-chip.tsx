const COLORS: Record<string, string> = {
  held: "bg-stone-200 text-stone-700",
  callable: "bg-sky-100 text-sky-800",
  contacted: "bg-amber-100 text-amber-800",
  agreement_out: "bg-indigo-100 text-indigo-800",
  agreement_signed: "bg-violet-100 text-violet-800",
  claim_filed: "bg-teal-100 text-teal-800",
  paid: "bg-green-100 text-green-800",
  closed: "bg-stone-100 text-stone-500",
};

export function StageChip({ stageKey, label }: { stageKey: string; label: string }) {
  return <span className={`chip ${COLORS[stageKey] ?? "bg-stone-100 text-stone-700"}`}>{label}</span>;
}

export function DaysChip({ days }: { days: number | null }) {
  if (days === null) return <span className="text-muted">—</span>;
  const cls =
    days < 0 ? "bg-red-100 text-red-800" : days <= 14 ? "bg-red-50 text-red-700" : days <= 30 ? "bg-amber-50 text-amber-800" : "bg-green-50 text-green-800";
  const text = days < 0 ? `${-days} days ago` : days === 0 ? "Today" : `${days} days`;
  return <span className={`chip ${cls}`}>{text}</span>;
}
