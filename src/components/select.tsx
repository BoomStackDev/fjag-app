export function Select({
  name, options, defaultValue, id,
}: { name: string; options: Record<string, string>; defaultValue?: string; id?: string }) {
  return (
    <select name={name} id={id ?? name} defaultValue={defaultValue} className="input">
      {Object.entries(options).map(([k, v]) => (
        <option key={k} value={k}>{v}</option>
      ))}
    </select>
  );
}

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}
