"use server";

import { revalidatePath } from "next/cache";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { requireMe, can } from "@/lib/session";
import { str } from "@/lib/forms";

type Result = { ok: boolean; message: string } | null;

export async function inviteUser(_prev: Result, f: FormData): Promise<Result> {
  const me = await requireMe();
  if (!can(me, "users.manage")) return { ok: false, message: "Only an admin can invite people" };
  const email = str(f, "email");
  const fullName = str(f, "full_name") ?? "";
  if (!email) return { ok: false, message: "Enter an email" };

  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName },
    redirectTo: `${site}/auth/confirm?next=/set-password`,
  });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/team");
  return { ok: true, message: `Invite sent to ${email}. They join as Staff.` };
}

export async function updateMember(_prev: Result, f: FormData): Promise<Result> {
  const id = str(f, "id")!;
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: str(f, "full_name") ?? "", role_key: str(f, "role_key"), is_active: f.get("is_active") === "on" })
    .eq("id", id);
  if (error) return { ok: false, message: error.message };
  revalidatePath("/team");
  return { ok: true, message: "Saved" };
}
