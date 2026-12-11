# FJAG Case Hub

The case-management app for Foreclosure Justice Advocacy Group (FJAG). This is **Milestone 1** (decision B9 in the FJAG Decisions Log):

- **Logins** for Patrick (Admin) and his assistant (Staff), with permissions enforced by the database itself (Supabase row level security).
- **Cases, claimants and properties.** A case can have several claimants (heir, trustee, estate representative…), each with a share. The app calculates each claimant's share, FJAG's fee and the net amount. Nobody types those numbers.
- **Import** of Patrick's active cases from a spreadsheet (CSV).
- **Today** screen: forfeiture deadlines in the next 30 days, next steps that are due, cases flagged for an attorney or reviewer, and open cases with no next step.
- **Case timeline and audit trail.** Every case has a timeline (calls, notarizations, filings, notes, stage changes). Every change to any record is also written to an audit log that nobody can edit.

Built with Next.js 16, Supabase and Tailwind. Hosted on Vercel when it goes live. The look follows the Oct 2026 mockup at fjag.netlify.app.

## What's where

| Folder | What it holds |
|---|---|
| `supabase/migrations/` | The database design, as one SQL file. Running it creates every table, rule and calculation. |
| `supabase/tests/` | Checks that prove the security rules and fee math work (see "Testing" below). |
| `src/app/(app)/today` | The Today screen |
| `src/app/(app)/cases` | Case list, Add case, and the Case detail page |
| `src/app/(app)/import` | The spreadsheet importer |
| `src/app/(app)/team` | Admin page: invite people, change roles, turn accounts off |
| `src/app/login`, `set-password`, `forgot-password`, `auth/` | Sign-in and password pages |
| `src/lib/` | Shared code: the Supabase connection, labels, the case-creation logic |
| `src/proxy.ts` | Sends anyone who isn't signed in to the login page |

## Roles

| | Admin (Patrick) | Staff (assistant) |
|---|---|---|
| See and work cases, add notes, import | ✓ | ✓ |
| See the fee math | ✓ | ✓ |
| Change a case's fee % | ✓ | — |
| Delete cases | ✓ | — |
| Invite people, change roles | ✓ | — |
| Read the audit log | ✓ | — |

Staff permissions are a starting guess. Change them by editing rows in the `role_permissions` table; no code change needed. The first person to sign up becomes Admin automatically. Everyone after that starts as Staff.

## Setting it up (when we're ready for a real database)

1. **Create a Supabase project** (decision A7: on the separate FJAG Supabase account; upgrade to Pro before real case data goes in, because free projects pause and have no backups).
2. **Create the tables.** In the Supabase dashboard, open SQL Editor, paste the whole file `supabase/migrations/20261211000001_milestone1_base.sql`, and click Run. (Or with the Supabase CLI: `npx supabase link` then `npx supabase db push`.)
3. **Turn off public sign-ups.** Authentication → Sign In / Providers → turn off "Allow new users to sign up". People join only by invite.
4. **Fix the email links.** Authentication → Emails → in the "Invite user" and "Reset password" templates, change the link to:
   `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/set-password`
   (use `type=recovery` in the Reset password template). Set Authentication → URL Configuration → Site URL to the app's address.
5. **Create Patrick's account first** (Authentication → Users → Invite user). He becomes Admin. He can invite his assistant from the Team page.
6. **Set the environment variables.** Copy `.env.example` to `.env.local` and fill in the values from Project Settings → API Keys. On Vercel, add the same four values under Project → Settings → Environment Variables.

## Running it on your computer

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run dev                  # open http://localhost:3000
```

## Importing Patrick's active cases

Save his spreadsheet as CSV (first row = column names) and open **Import**. The app guesses which column is which, lets you fix the matches, shows every row with any problems in red, and only saves the rows that are clean. Required columns: claimant name, state, county, property address. Everything else is optional. Each import is recorded, and every imported case gets an "Imported" entry on its timeline.

## Testing

`supabase/tests/milestone1_checks.sql` runs against a scratch copy of the database and checks:

- the first user becomes Admin and the next becomes Staff,
- the fee math on Patrick's real Austin example ($36,640.08 at 35% → fee $12,824.03, net $23,816.05) and on a split between two heirs,
- claimant shares can't add up to more than 100%,
- Staff can't change the fee %, promote themselves, delete cases, read the audit log, or fake a system timeline entry,
- deactivated and signed-out users see nothing,
- deletes are recorded in the audit log.

## Not in Milestone 1

County rules table, lead sourcing and fetch jobs, TLO import, email drafts, call records, documents and templates, the fee ledger and payments, and the public website. See the Full Project Scope, section 7, for the order these come in.

## Open questions for Patrick

- **Stage names.** The app uses Held, Callable, Contacted, Agreement out, Agreement signed, Claim filed, Paid, Closed. They live in the `case_stages` table, so renaming them is easy.
- **What Staff should and shouldn't see.**
- **The columns in his active-cases spreadsheet**, so the importer's guesses match on the first try.
