"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { str } from "@/lib/forms";

export async function setPassword(_prev: string | null, f: FormData) {
  const password = str(f, "password");
  if (!password || password.length < 10) return "Use at least 10 characters.";
  if (password !== str(f, "confirm")) return "The two passwords don't match.";
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return error.message;
  redirect("/today");
}
