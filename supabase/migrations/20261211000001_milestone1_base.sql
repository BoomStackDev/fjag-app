-- FJAG Operating Platform — Milestone 1 base schema
-- Scope: decision B9 (logins with Admin/Staff roles on RLS; case, claimant and
-- property records; import of active cases; basic Today screen) plus the audit
-- trail and case timeline in the base layer (Full Scope section 7, step 1).
-- Data-model needs come from Patrick's real paperwork (Decisions Log section H).
--
-- Plain-language summary:
--   * Every person who logs in has a profile with a role (admin or staff).
--   * A role is a bundle of permissions. New roles (reviewer, attorney-view)
--     can be added later by inserting rows, not by rewriting security rules.
--   * A case is one recovery effort for one property's surplus.
--   * A case can have several claimants (heir, trustee, estate...), each with
--     a share. The app calculates the money math; nobody types fee amounts.
--   * Every change to a record is written to an audit log automatically.
--   * The case timeline holds what happened on a case (calls, notes, actions).

-- ---------------------------------------------------------------------------
-- Extensions
-- ---------------------------------------------------------------------------
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Lookup types
-- ---------------------------------------------------------------------------
create type public.sale_type as enum (
  'tax_deed',                 -- Florida tax deed sale
  'tax_foreclosure',          -- Ohio treasurer / tax foreclosure
  'judicial_mortgage_foreclosure',
  'trustee_sale',             -- non-judicial trustee sale
  'other',
  'unknown'
);

create type public.fund_pool as enum (
  'treasurer_tax_surplus',    -- county treasurer / auditor held tax-foreclosure surplus
  'clerk_held_surplus',       -- clerk of courts held foreclosure surplus
  'state_unclaimed_funds',    -- escheated to the state
  'other',
  'unknown'
);

create type public.claimant_capacity as enum (
  'former_owner',
  'heir',
  'trustee',                  -- e.g. trustee of a revocable trust
  'personal_representative',  -- estate executor / administrator
  'lienholder',
  'other'
);

create type public.funds_route as enum (
  'direct_to_client',         -- county pays the claimant directly
  'attorney_trust_account',   -- proceeds go to an attorney's trust account for disbursement
  'other',
  'unknown'
);

-- ---------------------------------------------------------------------------
-- Roles and permissions
-- ---------------------------------------------------------------------------
create table public.roles (
  key         text primary key,           -- 'admin', 'staff'
  label       text not null,
  description text
);

create table public.permissions (
  key         text primary key,           -- 'cases.write', 'financials.view', ...
  description text not null
);

create table public.role_permissions (
  role_key       text references public.roles(key) on delete cascade,
  permission_key text references public.permissions(key) on delete cascade,
  primary key (role_key, permission_key)
);

insert into public.roles (key, label, description) values
  ('admin', 'Admin', 'Patrick. Full access, manages users and settings.'),
  ('staff', 'Staff', 'Assistant. Works cases day to day.');

insert into public.permissions (key, description) values
  ('cases.read',        'See cases, claimants, properties and the timeline'),
  ('cases.write',       'Create and edit cases, claimants, properties and timeline entries'),
  ('cases.delete',      'Delete cases and their records'),
  ('financials.view',   'See the fee math (share, fee and net amounts)'),
  ('financials.edit',   'Change the fee percent on a case'),
  ('imports.run',       'Import cases from a spreadsheet'),
  ('users.manage',      'Invite users, change roles, deactivate users'),
  ('audit.view',        'Read the full audit log');

-- Staff permissions are a starting assumption, to be confirmed with Patrick.
insert into public.role_permissions (role_key, permission_key)
select 'admin', key from public.permissions;

insert into public.role_permissions (role_key, permission_key) values
  ('staff', 'cases.read'),
  ('staff', 'cases.write'),
  ('staff', 'financials.view'),
  ('staff', 'imports.run');

-- One profile per login. Created automatically when a user is invited.
create table public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  full_name  text not null default '',
  email      text,
  role_key   text not null default 'staff' references public.roles(key),
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Helper: does the logged-in user have this permission?
-- security definer so it can read profiles/role_permissions without
-- tripping the RLS on those tables (avoids recursive policies).
create or replace function public.has_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles pr
    join public.role_permissions rp on rp.role_key = pr.role_key
    where pr.id = auth.uid()
      and pr.is_active
      and rp.permission_key = p_permission
  );
$$;

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and is_active);
$$;

-- New auth user -> profile. The first user ever becomes admin (Patrick);
-- everyone after starts as staff until an admin changes it.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role_key)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    case when exists (select 1 from public.profiles) then 'staff' else 'admin' end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Counties and properties
-- ---------------------------------------------------------------------------
create table public.counties (
  id         uuid primary key default gen_random_uuid(),
  state      char(2) not null check (state = upper(state)),
  name       text not null,             -- 'Cuyahoga', 'Bay'
  created_at timestamptz not null default now(),
  unique (state, name)
);

create table public.properties (
  id                 uuid primary key default gen_random_uuid(),
  county_id          uuid not null references public.counties(id),
  street_address     text not null,
  city               text,
  postal_code        text,
  parcel_number      text,
  court_case_number  text,               -- e.g. CV20-941650
  sale_type          public.sale_type not null default 'unknown',
  fund_pool          public.fund_pool not null default 'unknown',
  sale_date          date,
  surplus_amount     numeric(12,2) check (surplus_amount is null or surplus_amount >= 0),
  surplus_source     text,               -- where the amount came from (county list, court docket)
  created_by         uuid references public.profiles(id) default auth.uid(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index properties_county_idx on public.properties(county_id);
create index properties_court_case_idx on public.properties(court_case_number);

-- ---------------------------------------------------------------------------
-- Cases
-- ---------------------------------------------------------------------------
-- Stages are a table, not a fixed list, because Patrick has not confirmed
-- them yet. Proposed in the Oct 8 mockup.
create table public.case_stages (
  key        text primary key,
  label      text not null,
  sort_order int not null,
  is_closed  boolean not null default false
);

insert into public.case_stages (key, label, sort_order, is_closed) values
  ('held',            'Held',            10, false),
  ('callable',        'Callable',        20, false),
  ('contacted',       'Contacted',       30, false),
  ('agreement_out',   'Agreement out',   40, false),
  ('agreement_signed','Agreement signed',50, false),
  ('claim_filed',     'Claim filed',     60, false),
  ('paid',            'Paid',            70, false),
  ('closed',          'Closed',          80, true);

create sequence public.case_number_seq start 1001;

create table public.cases (
  id                 uuid primary key default gen_random_uuid(),
  case_number        text not null unique
                       default ('FJAG-' || nextval('public.case_number_seq')::text),
  property_id        uuid not null references public.properties(id),
  stage_key          text not null default 'held' references public.case_stages(key),
  fee_percent        numeric(5,2) check (fee_percent is null or (fee_percent >= 0 and fee_percent <= 100)),
  funds_route        public.funds_route not null default 'unknown',
  attorney_name      text,               -- optional: only when an attorney is involved
  attorney_needed    boolean not null default false,
  assigned_to        uuid references public.profiles(id),
  next_action        text,
  next_action_date   date,
  forfeiture_deadline date,              -- date the money is lost if unclaimed
  agreement_signed_on date,
  notes              text,
  import_batch_id    uuid,               -- set when the case came from an import
  external_ref       text,               -- Patrick's own id from his spreadsheet, if any
  created_by         uuid references public.profiles(id) default auth.uid(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index cases_property_idx on public.cases(property_id);
create index cases_stage_idx on public.cases(stage_key);
create index cases_next_action_idx on public.cases(next_action_date);
create index cases_deadline_idx on public.cases(forfeiture_deadline);

-- ---------------------------------------------------------------------------
-- Claimants
-- ---------------------------------------------------------------------------
create table public.claimants (
  id               uuid primary key default gen_random_uuid(),
  case_id          uuid not null references public.cases(id) on delete cascade,
  full_name        text not null,          -- the person who signs
  capacity         public.claimant_capacity not null default 'former_owner',
  on_behalf_of     text,                   -- trust or estate name, e.g. 'Estate of Midola B. Austin'
  share_percent    numeric(6,3) not null default 100
                     check (share_percent > 0 and share_percent <= 100),
  is_primary       boolean not null default false,
  phone            text,
  email            text,
  mailing_address  text,
  notes            text,
  created_by       uuid references public.profiles(id) default auth.uid(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index claimants_case_idx on public.claimants(case_id);

-- Shares on one case may not add up to more than 100%.
create or replace function public.check_claimant_shares()
returns trigger
language plpgsql
as $$
declare
  total numeric;
begin
  select coalesce(sum(share_percent), 0) into total
  from public.claimants
  where case_id = new.case_id;
  if total > 100 then
    raise exception 'Claimant shares on this case add up to % percent, which is more than 100', total;
  end if;
  return new;
end;
$$;

create constraint trigger claimants_share_total
  after insert or update on public.claimants
  deferrable initially deferred
  for each row execute function public.check_claimant_shares();

-- ---------------------------------------------------------------------------
-- Fee math (calculated, never typed)
-- ---------------------------------------------------------------------------
-- Per claimant: their share of the surplus, the fee on it, and what they net.
-- security_invoker means the view obeys the RLS of the tables underneath.
create view public.claimant_financials
with (security_invoker = true) as
select
  cl.id                                   as claimant_id,
  cl.case_id,
  cl.full_name,
  cl.share_percent,
  p.surplus_amount,
  c.fee_percent,
  round(p.surplus_amount * cl.share_percent / 100, 2)                       as share_amount,
  round(round(p.surplus_amount * cl.share_percent / 100, 2) * c.fee_percent / 100, 2) as fee_amount,
  round(p.surplus_amount * cl.share_percent / 100, 2)
    - round(round(p.surplus_amount * cl.share_percent / 100, 2) * c.fee_percent / 100, 2) as net_to_claimant
from public.claimants cl
join public.cases c       on c.id = cl.case_id
join public.properties p  on p.id = c.property_id
where public.has_permission('financials.view');

-- Per case totals.
create view public.case_financials
with (security_invoker = true) as
select
  c.id as case_id,
  p.surplus_amount,
  c.fee_percent,
  coalesce(sum(cf.share_percent), 0)  as claimed_share_percent,
  coalesce(sum(cf.share_amount), 0)   as claimed_amount,
  coalesce(sum(cf.fee_amount), 0)     as fee_amount,
  coalesce(sum(cf.net_to_claimant), 0) as net_to_claimants
from public.cases c
join public.properties p on p.id = c.property_id
left join public.claimant_financials cf on cf.case_id = c.id
where public.has_permission('financials.view')
group by c.id, p.surplus_amount, c.fee_percent;

-- ---------------------------------------------------------------------------
-- Case timeline (what happened on a case)
-- ---------------------------------------------------------------------------
create table public.timeline_events (
  id          uuid primary key default gen_random_uuid(),
  case_id     uuid not null references public.cases(id) on delete cascade,
  event_type  text not null check (event_type in (
                'note', 'call', 'email', 'letter', 'notarization', 'court_filing',
                'hearing', 'order', 'payment', 'stage_change', 'created', 'imported', 'other')),
  occurred_at timestamptz not null default now(),
  summary     text not null,
  details     jsonb not null default '{}'::jsonb,
  is_system   boolean not null default false,  -- written by the app, not a person
  created_by  uuid references public.profiles(id) default auth.uid(),
  created_at  timestamptz not null default now()
);
create index timeline_case_idx on public.timeline_events(case_id, occurred_at desc);

-- Automatic timeline entries: case created, stage changed.
create or replace function public.case_timeline_auto()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.timeline_events (case_id, event_type, summary, is_system, created_by)
    values (new.id,
            case when new.import_batch_id is null then 'created' else 'imported' end,
            case when new.import_batch_id is null then 'Case created' else 'Case imported' end,
            true, auth.uid());
  elsif tg_op = 'UPDATE' and new.stage_key is distinct from old.stage_key then
    insert into public.timeline_events (case_id, event_type, summary, details, is_system, created_by)
    values (new.id, 'stage_change',
            'Stage changed from ' || (select label from public.case_stages where key = old.stage_key)
              || ' to ' || (select label from public.case_stages where key = new.stage_key),
            jsonb_build_object('from', old.stage_key, 'to', new.stage_key),
            true, auth.uid());
  end if;
  return new;
end;
$$;

create trigger cases_timeline_auto
  after insert or update of stage_key on public.cases
  for each row execute function public.case_timeline_auto();

-- ---------------------------------------------------------------------------
-- Imports
-- ---------------------------------------------------------------------------
create table public.import_batches (
  id           uuid primary key default gen_random_uuid(),
  file_name    text not null,
  source_note  text,                    -- e.g. "Patrick's active cases sheet, Dec 2026"
  row_count    int not null default 0,
  created_count int not null default 0,
  skipped_count int not null default 0,
  imported_by  uuid references public.profiles(id) default auth.uid(),
  created_at   timestamptz not null default now()
);

alter table public.cases
  add constraint cases_import_batch_fk
  foreign key (import_batch_id) references public.import_batches(id);

-- ---------------------------------------------------------------------------
-- Audit log (every change, automatically; nobody can edit or delete it)
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id          bigint generated always as identity primary key,
  table_name  text not null,
  record_id   uuid,
  action      text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  old_data    jsonb,
  new_data    jsonb,
  changed_by  uuid default auth.uid(),
  changed_at  timestamptz not null default now()
);
create index audit_log_record_idx on public.audit_log(table_name, record_id, changed_at desc);

create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.audit_log (table_name, record_id, action, old_data, new_data, changed_by)
  values (
    tg_table_name,
    case when tg_op = 'DELETE' then old.id else new.id end,
    tg_op,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end,
    auth.uid()
  );
  return coalesce(new, old);
end;
$$;

-- updated_at upkeep
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['profiles', 'counties', 'properties', 'cases', 'claimants', 'timeline_events', 'import_batches']
  loop
    execute format(
      'create trigger %I after insert or update or delete on public.%I
         for each row execute function public.audit_row_change()',
      t || '_audit', t);
  end loop;
  foreach t in array array['profiles', 'properties', 'cases', 'claimants']
  loop
    execute format(
      'create trigger %I before update on public.%I
         for each row execute function public.touch_updated_at()',
      t || '_touch', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Today screen
-- ---------------------------------------------------------------------------
-- One row per open case with the date that matters most and why.
create view public.today_items
with (security_invoker = true) as
select
  c.id            as case_id,
  c.case_number,
  c.stage_key,
  s.label         as stage_label,
  c.next_action,
  c.next_action_date,
  c.forfeiture_deadline,
  c.attorney_needed,
  c.assigned_to,
  co.state,
  co.name         as county_name,
  p.street_address,
  p.surplus_amount,
  p.fund_pool,
  (select cl.full_name from public.claimants cl
     where cl.case_id = c.id
     order by cl.is_primary desc, cl.created_at
     limit 1)     as primary_claimant,
  case
    when c.forfeiture_deadline is not null and c.forfeiture_deadline <= current_date + 30 then 'deadline'
    when c.next_action_date is not null and c.next_action_date < current_date then 'overdue'
    when c.next_action_date = current_date then 'due_today'
    when c.next_action_date is null then 'no_next_step'
    else 'upcoming'
  end             as bucket
from public.cases c
join public.case_stages s on s.key = c.stage_key
join public.properties p  on p.id = c.property_id
join public.counties co   on co.id = p.county_id
where not s.is_closed;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.roles            enable row level security;
alter table public.permissions      enable row level security;
alter table public.role_permissions enable row level security;
alter table public.profiles         enable row level security;
alter table public.counties         enable row level security;
alter table public.properties       enable row level security;
alter table public.case_stages      enable row level security;
alter table public.cases            enable row level security;
alter table public.claimants        enable row level security;
alter table public.timeline_events  enable row level security;
alter table public.import_batches   enable row level security;
alter table public.audit_log        enable row level security;

-- Lookups: any active user can read; only admins change them.
create policy roles_read on public.roles for select to authenticated using (public.is_active_user());
create policy permissions_read on public.permissions for select to authenticated using (public.is_active_user());
create policy role_permissions_read on public.role_permissions for select to authenticated using (public.is_active_user());
create policy role_permissions_admin on public.role_permissions for all to authenticated
  using (public.has_permission('users.manage')) with check (public.has_permission('users.manage'));
create policy case_stages_read on public.case_stages for select to authenticated using (public.is_active_user());
create policy case_stages_admin on public.case_stages for all to authenticated
  using (public.has_permission('users.manage')) with check (public.has_permission('users.manage'));

-- Profiles: everyone sees the team list; you can edit your own name;
-- only admins change roles or deactivate.
create policy profiles_read on public.profiles for select to authenticated
  using (public.is_active_user() or id = auth.uid());
create policy profiles_admin_update on public.profiles for update to authenticated
  using (public.has_permission('users.manage')) with check (public.has_permission('users.manage'));
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Stop non-admins from changing their own role or active flag.
create or replace function public.guard_profile_changes()
returns trigger
language plpgsql
as $$
begin
  if (new.role_key is distinct from old.role_key or new.is_active is distinct from old.is_active)
     and auth.uid() is not null
     and not public.has_permission('users.manage') then
    raise exception 'Only an admin can change roles or deactivate users';
  end if;
  return new;
end;
$$;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile_changes();

-- Case data: read with cases.read, write with cases.write, delete with cases.delete.
do $$
declare
  t text;
begin
  foreach t in array array['counties', 'properties', 'cases', 'claimants']
  loop
    execute format('create policy %I on public.%I for select to authenticated using (public.has_permission(''cases.read''))', t || '_read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.has_permission(''cases.write''))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.has_permission(''cases.write'')) with check (public.has_permission(''cases.write''))', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.has_permission(''cases.delete''))', t || '_delete', t);
  end loop;
end;
$$;

-- The fee percent is a contract term: changing it needs financials.edit.
create or replace function public.guard_fee_percent()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null
     and ((tg_op = 'INSERT' and new.fee_percent is not null)
          or (tg_op = 'UPDATE' and new.fee_percent is distinct from old.fee_percent))
     and not public.has_permission('financials.edit') then
    raise exception 'You do not have permission to change the fee percent';
  end if;
  return new;
end;
$$;
create trigger cases_fee_guard before insert or update on public.cases
  for each row execute function public.guard_fee_percent();

-- Timeline: readable with cases.read; people add entries with cases.write;
-- entries are a record, so people can fix their own notes but not system ones,
-- and only admins delete.
create policy timeline_read on public.timeline_events for select to authenticated
  using (public.has_permission('cases.read'));
create policy timeline_insert on public.timeline_events for insert to authenticated
  with check (public.has_permission('cases.write') and not is_system and created_by = auth.uid());
create policy timeline_update_own on public.timeline_events for update to authenticated
  using (created_by = auth.uid() and not is_system and public.has_permission('cases.write'))
  with check (created_by = auth.uid() and not is_system);
create policy timeline_delete on public.timeline_events for delete to authenticated
  using (public.has_permission('cases.delete'));

-- Imports
create policy imports_read on public.import_batches for select to authenticated
  using (public.has_permission('cases.read'));
create policy imports_insert on public.import_batches for insert to authenticated
  with check (public.has_permission('imports.run'));
create policy imports_update on public.import_batches for update to authenticated
  using (public.has_permission('imports.run')) with check (public.has_permission('imports.run'));

-- Audit log: read-only, admins only. No insert/update/delete policies, so
-- nobody can write to it except the audit trigger.
create policy audit_read on public.audit_log for select to authenticated
  using (public.has_permission('audit.view'));

-- Views run as the caller (security_invoker), so they follow the rules above.
grant select on public.claimant_financials, public.case_financials, public.today_items to authenticated;
