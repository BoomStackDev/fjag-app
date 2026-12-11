"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { str } from "@/lib/forms";

export async function signIn(_prev: string | null, formData: FormData) {
  const email = str(formData, "email");
  const password = str(formData, "password");
  if (!email || !password) return "Enter your email and password.";

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return "That email and password didn't match. Try again.";
  redirect("/today");
}
