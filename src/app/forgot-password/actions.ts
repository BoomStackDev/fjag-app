"use server";

import { createClient } from "@/lib/supabase/server";
import { str } from "@/lib/forms";

export async function sendReset(_prev: string | null, f: FormData) {
  const email = str(f, "email");
  if (!email) return "Enter your email.";
  const supabase = await createClient();
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${site}/auth/confirm?next=/set-password` });
  // Same message either way, so the page doesn't reveal who has an account.
  return "If that email has an account, a reset link is on its way.";
}
