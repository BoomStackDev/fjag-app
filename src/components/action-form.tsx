"use client";

import { useActionState } from "react";

type Result = { ok: boolean; message: string } | null;

// A form that runs a Server Action and shows "Saved" or the error underneath.
export function ActionForm({
  action, children, submit = "Save", className = "",
}: {
  action: (prev: Result, f: FormData) => Promise<Result>;
  children: React.ReactNode;
  submit?: string;
  className?: string;
}) {
  const [result, run, pending] = useActionState(action, null);
  return (
    <form action={run} className={className}>
      {children}
      <div className="mt-4 flex items-center gap-3">
        <button className="btn-primary" disabled={pending}>{pending ? "Saving…" : submit}</button>
        {result && (
          <span className={`text-sm ${result.ok ? "text-green-700" : "text-red-700"}`}>{result.message}</span>
        )}
      </div>
    </form>
  );
}
