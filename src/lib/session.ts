import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Me = {
  id: string;
  full_name: string;
  email: string | null;
  role_key: string;
  is_active: boolean;
  permissions: Set<string>;
};

// The logged-in person, with their role and permissions. Sends them to /login
// if they are not logged in or have been deactivated.
export async function requireMe(): Promise<Me> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, email, role_key, is_active")
    .eq("id", userId)
    .single();
  if (!profile || !profile.is_active) redirect("/login?inactive=1");

  const { data: perms } = await supabase
    .from("role_permissions")
    .select("permission_key")
    .eq("role_key", profile.role_key);

  return { ...profile, permissions: new Set((perms ?? []).map((p) => p.permission_key)) };
}

export function can(me: Me, permission: string) {
  return me.permissions.has(permission);
}
