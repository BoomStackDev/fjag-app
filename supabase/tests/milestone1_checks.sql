-- Checks for the Milestone 1 schema. Run against a scratch database after the
-- migration. Each check raises an error if it fails; the last line prints
-- ALL CHECKS PASSED. Uses Patrick's real fee example (Austin) for the fee math.
\set ON_ERROR_STOP 1

-- Two users: the first becomes admin, the second staff.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'patrick@example.test', '{"full_name":"Patrick (test)"}'),
  ('00000000-0000-0000-0000-00000000000b', 'assistant@example.test', '{"full_name":"Assistant (test)"}');

do $$ begin
  assert (select role_key from profiles where email = 'patrick@example.test') = 'admin', 'first user should be admin';
  assert (select role_key from profiles where email = 'assistant@example.test') = 'staff', 'second user should be staff';
end $$;

-- ---------- act as the admin ----------
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);

insert into counties (id, state, name) values
  ('10000000-0000-0000-0000-000000000001', 'OH', 'Cuyahoga'),
  ('10000000-0000-0000-0000-000000000002', 'FL', 'Bay');

insert into properties (id, county_id, street_address, city, postal_code, sale_type, fund_pool, surplus_amount)
values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
        '100 Example St', 'Cleveland', '44128', 'tax_foreclosure', 'treasurer_tax_surplus', 36640.08);

insert into cases (id, property_id, fee_percent, funds_route, next_action_date)
values ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 35,
        'attorney_trust_account', current_date);

insert into claimants (case_id, full_name, capacity, on_behalf_of, share_percent, is_primary)
values ('30000000-0000-0000-0000-000000000001', 'Test Heir', 'heir', 'Estate of Test Owner', 100, true);

do $$ declare r record; begin
  select * into r from case_financials where case_id = '30000000-0000-0000-0000-000000000001';
  assert r.claimed_amount = 36640.08, 'claimed amount';
  assert r.fee_amount = 12824.03, format('fee should be 12824.03, got %s', r.fee_amount);
  assert r.net_to_claimants = 23816.05, format('net should be 23816.05, got %s', r.net_to_claimants);
  assert (select case_number from cases limit 1) like 'FJAG-%', 'case number assigned';
  assert (select count(*) from timeline_events where event_type = 'created') = 1, 'auto timeline: created';
  assert (select count(*) from audit_log where table_name = 'cases') = 1, 'audit row for case insert';
  assert (select count(*) from today_items where bucket = 'due_today') = 1, 'today: due today';
end $$;

-- Split shares: two heirs at 50% each -> each pays fee on their half.
insert into properties (id, county_id, street_address, sale_type, fund_pool, surplus_amount)
values ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002',
        '200 Sample Rd', 'tax_deed', 'clerk_held_surplus', 10000.01);
insert into cases (id, property_id, fee_percent) values
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 30);
insert into claimants (case_id, full_name, capacity, share_percent) values
  ('30000000-0000-0000-0000-000000000002', 'Heir One', 'heir', 50),
  ('30000000-0000-0000-0000-000000000002', 'Heir Two', 'heir', 50);
do $$ begin
  assert (select share_amount from claimant_financials where full_name = 'Heir One') = 5000.01, 'half share rounds to cents';
  assert (select fee_amount from claimant_financials where full_name = 'Heir One') = 1500.00, 'fee on half share';
end $$;

-- Shares over 100% are refused.
do $$ begin
  begin
    insert into claimants (case_id, full_name, share_percent)
    values ('30000000-0000-0000-0000-000000000002', 'Too Many', 10);
    set constraints all immediate;
    raise exception 'SHOULD_HAVE_FAILED';
  exception when others then
    if sqlerrm = 'SHOULD_HAVE_FAILED' then raise exception 'shares over 100 were accepted'; end if;
  end;
end $$;

-- Stage change writes a timeline entry.
update cases set stage_key = 'callable' where id = '30000000-0000-0000-0000-000000000001';
do $$ begin
  assert (select count(*) from timeline_events where event_type = 'stage_change') = 1, 'auto timeline: stage change';
end $$;

-- ---------- act as staff ----------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);

do $$ begin
  assert (select count(*) from cases) = 2, 'staff can see cases';
  assert (select count(*) from audit_log) = 0, 'staff cannot read the audit log';
end $$;

-- staff can add a note and edit a case
insert into timeline_events (case_id, event_type, summary)
values ('30000000-0000-0000-0000-000000000001', 'note', 'Left a voicemail');
update cases set next_action = 'Call back Friday' where id = '30000000-0000-0000-0000-000000000001';

-- staff cannot change the fee percent
do $$ begin
  begin
    update cases set fee_percent = 40 where id = '30000000-0000-0000-0000-000000000001';
    raise exception 'SHOULD_HAVE_FAILED';
  exception when others then
    if sqlerrm = 'SHOULD_HAVE_FAILED' then raise exception 'staff changed the fee percent'; end if;
  end;
end $$;

-- staff cannot make themselves admin
do $$ begin
  begin
    update profiles set role_key = 'admin' where id = '00000000-0000-0000-0000-00000000000b';
    raise exception 'SHOULD_HAVE_FAILED';
  exception when others then
    if sqlerrm = 'SHOULD_HAVE_FAILED' then raise exception 'staff promoted themselves'; end if;
  end;
end $$;

-- staff cannot delete a case (RLS silently matches zero rows)
delete from cases where id = '30000000-0000-0000-0000-000000000002';
do $$ begin
  assert (select count(*) from cases) = 2, 'staff should not be able to delete';
end $$;

-- staff cannot write a fake system timeline entry
do $$ begin
  begin
    insert into timeline_events (case_id, event_type, summary, is_system)
    values ('30000000-0000-0000-0000-000000000001', 'note', 'fake', true);
    raise exception 'SHOULD_HAVE_FAILED';
  exception when others then
    if sqlerrm = 'SHOULD_HAVE_FAILED' then raise exception 'staff wrote a system entry'; end if;
  end;
end $$;

-- staff cannot tamper with the audit log
do $$ begin
  begin
    insert into audit_log (table_name, action) values ('cases', 'DELETE');
    raise exception 'SHOULD_HAVE_FAILED';
  exception when others then
    if sqlerrm = 'SHOULD_HAVE_FAILED' then raise exception 'staff wrote to audit log'; end if;
  end;
end $$;

-- ---------- a deactivated user sees nothing ----------
reset role;
select set_config('request.jwt.claim.sub', '', false);
update profiles set is_active = false where id = '00000000-0000-0000-0000-00000000000b';
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$ begin
  assert (select count(*) from cases) = 0, 'deactivated user should see no cases';
end $$;

-- ---------- not logged in ----------
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  assert (select count(*) from cases) = 0, 'anonymous should see no cases';
end $$;

-- ---------- admin can delete ----------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
delete from cases where id = '30000000-0000-0000-0000-000000000002';
do $$ begin
  assert (select count(*) from cases) = 1, 'admin can delete';
  assert (select count(*) from audit_log where action = 'DELETE' and table_name = 'cases') = 1, 'delete was audited';
end $$;

reset role;
select 'ALL CHECKS PASSED' as result;
