"use client";

import Link from "next/link";
import { useActionState } from "react";
import { sendReset } from "./actions";

export default function ForgotPasswordPage() {
  const [msg, action, pending] = useActionState(sendReset, null);
  return (
    <main className="flex min-h-screen items-center justify-center bg-forest p-6">
      <form action={action} className="w-full max-w-sm space-y-4 rounded-2xl bg-paper p-8 shadow-xl">
        <h1 className="h2">Reset your password</h1>
        <input className="input" name="email" type="email" placeholder="Email" required />
        {msg && <p className="text-sm text-muted">{msg}</p>}
        <button className="btn-primary w-full justify-center" disabled={pending}>Send reset link</button>
        <Link href="/login" className="block text-center text-sm text-muted underline">Back to sign in</Link>
      </form>
    </main>
  );
}
