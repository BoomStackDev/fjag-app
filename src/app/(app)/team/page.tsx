import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireMe, can } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { Field, Select } from "@/components/select";
import { inviteUser, updateMember } from "./actions";

export default async function TeamPage() {
  const me = await requireMe();
  if (!can(me, "users.manage")) redirect("/today");
  const supabase = await createClient();
  const [{ data: people }, { data: roles }, { data: perms }] = await Promise.all([
    supabase.from("profiles").select("*").order("created_at"),
    supabase.from("roles").select("key, label, description"),
    supabase.from("role_permissions").select("role_key, permissions(description)"),
  ]);
  const roleOptions = Object.fromEntries((roles ?? []).map((r) => [r.key, r.label]));

  return (
    <div className="space-y-6">
      <h1 className="h1">Team</h1>

      <section className="card">
        <h2 className="h2 mb-3">Invite someone</h2>
        <ActionForm action={inviteUser} submit="Send invite">
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Name"><input name="full_name" className="input" /></Field>
            <Field label="Email"><input name="email" type="email" className="input" required /></Field>
          </div>
        </ActionForm>
      </section>

      <section className="card">
        <h2 className="h2 mb-3">People</h2>
        <div className="divide-y divide-line">
          {(people ?? []).map((p) => (
            <ActionForm key={p.id} action={updateMember} className="py-4">
              <input type="hidden" name="id" value={p.id} />
              <div className="grid items-end gap-3 md:grid-cols-4">
                <Field label="Name"><input name="full_name" defaultValue={p.full_name} className="input" /></Field>
                <div className="text-sm text-muted">{p.email}{p.id === me.id ? " (you)" : ""}</div>
                <Field label="Role"><Select name="role_key" options={roleOptions} defaultValue={p.role_key} /></Field>
                <label className="flex items-center gap-2 pb-2 text-sm">
                  <input type="checkbox" name="is_active" defaultChecked={p.is_active} disabled={p.id === me.id} />
                  Can sign in
                  {p.id === me.id && <input type="hidden" name="is_active" value="on" />}
                </label>
              </div>
            </ActionForm>
          ))}
        </div>
      </section>

      <section className="card">
        <h2 className="h2 mb-3">What each role can do</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {(roles ?? []).map((r) => (
            <div key={r.key}>
              <div className="font-semibold">{r.label}</div>
              <ul className="mt-1 list-disc pl-5 text-sm text-muted">
                {(perms ?? [])
                  .filter((x) => x.role_key === r.key)
                  .map((x, i) => <li key={i}>{(x.permissions as unknown as { description: string }).description}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
