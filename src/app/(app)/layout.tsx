import { Suspense } from "react";
import { requireMe, can } from "@/lib/session";
import { NavLink } from "@/components/nav-link";

// Everything here depends on who is logged in, so it renders per request
// inside Suspense (Next.js shows the fallback for a moment while it loads).
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<div className="p-10 text-center text-muted">Loading…</div>}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: React.ReactNode }) {
  const me = await requireMe();
  const initials = (me.full_name || me.email || "?")
    .split(/[\s@]+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join("");

  return (
    <div className="min-h-screen">
      <header className="bg-forest">
        <div className="mx-auto flex max-w-7xl items-center gap-6 px-6 py-3">
          <div className="font-serif text-lg font-bold leading-tight text-cream">
            Foreclosure Justice
            <br />
            Advocacy Group
          </div>
          <nav className="flex flex-1 flex-wrap gap-1">
            <NavLink href="/today">Today</NavLink>
            <NavLink href="/cases">Cases</NavLink>
            {can(me, "imports.run") && <NavLink href="/import">Import</NavLink>}
            {can(me, "users.manage") && <NavLink href="/team">Team</NavLink>}
          </nav>
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gold text-xs font-bold text-forest">
              {initials}
            </div>
            <div className="text-right leading-tight">
              <div className="text-sm font-semibold text-cream">{me.full_name || me.email}</div>
              <div className="text-xs capitalize text-[#9FB48B]">{me.role_key}</div>
            </div>
            <form action="/auth/signout" method="post">
              <button className="ml-2 text-xs text-[#D8E3CE] underline hover:text-white">Sign out</button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-6 py-8">{children}</main>
    </div>
  );
}
