"use client";

import { useActionState } from "react";
import { setPassword } from "./actions";

export default function SetPasswordPage() {
  const [error, action, pending] = useActionState(setPassword, null);
  return (
    <main className="flex min-h-screen items-center justify-center bg-forest p-6">
      <form action={action} className="w-full max-w-sm space-y-4 rounded-2xl bg-paper p-8 shadow-xl">
        <h1 className="h2">Choose your password</h1>
        <input className="input" name="password" type="password" placeholder="New password" autoComplete="new-password" required />
        <input className="input" name="confirm" type="password" placeholder="Type it again" autoComplete="new-password" required />
        {error && <p className="text-sm text-red-700">{error}</p>}
        <button className="btn-primary w-full justify-center" disabled={pending}>{pending ? "Saving…" : "Save password"}</button>
      </form>
    </main>
  );
}
