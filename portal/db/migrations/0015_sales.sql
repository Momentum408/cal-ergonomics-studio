-- One pipeline for all work, whether it came through the website or by phone, email or a lead; check-ins with designers
-- and dealers; commission expected against commission paid; and the steps of an order the client can follow.
-- (0012 to 0014 belong to the online test: sign-in switch and lead tools.)

-- ---------- Cal's own rules, set by an admin ----------
create table portal.sales_rules (
  only_row boolean primary key default true check (only_row),
  reply_days integer not null default 1 check (reply_days between 1 and 10),        -- working days to a first reply
  checkin_days integer not null default 30 check (checkin_days between 1 and 365),  -- usual gap between check-ins
  chance_new integer not null default 10 check (chance_new between 0 and 100),
  chance_talking integer not null default 25 check (chance_talking between 0 and 100),
  chance_specified integer not null default 40 check (chance_specified between 0 and 100),
  chance_quoted integer not null default 50 check (chance_quoted between 0 and 100),
  chance_approved integer not null default 90 check (chance_approved between 0 and 100),
  week_quotes integer check (week_quotes between 1 and 999),     -- goals for each rep; empty until Cal sets them
  week_checkins integer check (week_checkins between 1 and 999),
  confirmed boolean not null default false,                      -- false while these are starting values nobody at Cal chose
  version integer not null default 1,
  updated_at timestamptz not null default now()
);
insert into portal.sales_rules default values;

-- ---------- relationships with designers, dealers and repeat clients ----------
create table portal.accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  kind text not null check (kind in ('design', 'dealer', 'client')),
  contact text not null default '' check (length(contact) <= 120),
  email text not null default '' check (length(email) <= 254),
  phone text not null default '' check (length(phone) <= 40),
  city text not null default '' check (length(city) <= 80),
  about text not null default '' check (length(about) <= 2000),
  every_days integer check (every_days between 1 and 365), -- empty: Cal's usual gap
  next_on date,
  owner_id uuid references auth.users,
  archived_at timestamptz,
  request_key uuid not null unique,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index one_live_account_per_name on portal.accounts (lower(btrim(name))) where archived_at is null;

-- ---------- work that did not come through the website ----------
create table portal.deals (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity (start with 3001) unique,
  name text not null check (length(btrim(name)) between 1 and 160),
  company_name text not null default '' check (length(company_name) <= 160),
  contact text not null default '' check (length(contact) <= 300),
  source text not null check (source in ('phone', 'email', 'walkin', 'referral', 'lead', 'account', 'other')),
  details text not null default '' check (length(details) <= 4000),
  stage text not null default 'new' check (stage in ('new', 'talking', 'specified', 'quoted', 'won', 'lost', 'moved')),
  value numeric(12,2) check (value >= 0),   -- what the rep expects it to be worth; empty until known
  expected_close date,
  chance integer check (chance between 0 and 100), -- empty: Cal's usual chance for the stage
  next_step text not null default '' check (length(next_step) <= 300),
  next_on date,
  account_id uuid references portal.accounts,
  lead_id uuid,                             -- a lead can be reloaded or dropped by the finder, so no reference
  request_id uuid unique references portal.quote_requests on delete set null, -- the client went on to ask through the website
  owner_id uuid references auth.users,
  owned_at timestamptz,
  replied_at timestamptz,
  stage_at timestamptz not null default now(),
  quoted_at timestamptz,                    -- the first time a price went out
  outcome_note text not null default '' check (length(outcome_note) <= 1000),
  request_key uuid not null unique,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on portal.deals (owner_id, stage);
create unique index one_open_deal_per_lead on portal.deals (lead_id) where stage not in ('lost', 'moved');

-- every call, email, visit and change, for a deal or an account; staff only
create table portal.contact_log (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid references portal.deals on delete cascade,
  account_id uuid references portal.accounts on delete cascade,
  author_id uuid not null references auth.users,
  author_name text not null,
  how text not null check (how in ('call', 'email', 'visit', 'meeting', 'note', 'change')),
  body text not null check (length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default clock_timestamp(),
  check (num_nonnulls(deal_id, account_id) = 1)
);
create index on portal.contact_log (deal_id, created_at);
create index on portal.contact_log (account_id, created_at);
create index on portal.contact_log (created_at);

-- the same three facts for a request that came through the website; its next step is the follow-up it already has
alter table portal.opportunities
  add column value_estimate numeric(12,2) check (value_estimate >= 0),
  add column expected_close date,
  add column chance integer check (chance between 0 and 100);

-- ---------- commission ----------
create table portal.commission_rates (
  maker text not null check (length(btrim(maker)) between 1 and 120),
  effective_from date not null,
  percent numeric(5,2) not null check (percent > 0 and percent <= 100),
  pays_after_days integer check (pays_after_days between 0 and 365), -- after delivery; empty when the agreement does not say
  set_name text not null,
  updated_at timestamptz not null default now(),
  primary key (maker, effective_from)
);
create table portal.commission_payments (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references portal.quote_requests on delete cascade,
  maker text not null check (length(btrim(maker)) between 1 and 120),
  amount numeric(12,2) not null check (amount <> 0), -- a maker can take money back
  paid_on date not null,
  statement text not null default '' check (length(statement) <= 120),
  note text not null default '' check (length(note) <= 1000),
  recorded_name text not null,
  voided_at timestamptz,
  void_note text check (length(void_note) <= 1000),
  request_key uuid not null unique,
  created_at timestamptz not null default now()
);
create index on portal.commission_payments (request_id);

-- ---------- the steps of an order ----------
alter table portal.orders
  add column confirmed_on date,                                                       -- the maker accepted it
  add column shipped_on date,
  add column tracking text not null default '' check (length(tracking) <= 200),
  add constraint confirmed_after_placed check (confirmed_on >= placed_on),
  add constraint shipped_after_placed check (shipped_on >= placed_on),
  add constraint delivered_after_shipped check (delivered_on >= shipped_on);
create table portal.order_events ( -- the client reads these
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references portal.quote_requests on delete cascade,
  step text not null check (step in ('placed', 'confirmed', 'moved', 'shipped', 'delivered', 'corrected')),
  on_date date,
  was_date date,
  author_name text not null,
  created_at timestamptz not null default clock_timestamp()
);
create index on portal.order_events (request_id, created_at);
insert into portal.order_events (request_id, step, on_date, author_name, created_at) select request_id, 'placed', placed_on, recorded_name, updated_at from portal.orders;
insert into portal.order_events (request_id, step, on_date, author_name, created_at) select request_id, 'delivered', delivered_on, recorded_name, updated_at from portal.orders where delivered_on is not null;

-- ---------- who may read what ----------
create function portal_private.deal_can_read(p_owner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select portal_private.is_staff('executive') or portal_private.is_staff('rep') and (p_owner is null or p_owner = portal_private.uid())
$$;
create function portal_private.log_can_read(p_deal uuid, p_account uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select portal_private.is_staff('executive') or exists (select 1 from portal.deals d where d.id = p_deal and portal_private.deal_can_read(d.owner_id))
    or exists (select 1 from portal.accounts a where a.id = p_account and portal_private.deal_can_read(a.owner_id))
$$;
do $$ declare t text; begin
  foreach t in array array['sales_rules', 'accounts', 'deals', 'contact_log', 'commission_rates', 'commission_payments', 'order_events'] loop
    execute format('alter table portal.%I enable row level security', t);
    execute format('revoke all on portal.%I from public, anon, authenticated', t);
    execute format('grant select on portal.%I to authenticated', t);
  end loop;
end $$;
create policy read on portal.sales_rules for select to authenticated using (portal_private.is_staff('rep', 'executive', 'admin'));
create policy read on portal.accounts for select to authenticated using (portal_private.deal_can_read(owner_id));
create policy read on portal.deals for select to authenticated using (portal_private.deal_can_read(owner_id));
create policy read on portal.contact_log for select to authenticated using (portal_private.log_can_read(deal_id, account_id));
create policy read on portal.commission_rates for select to authenticated using (portal_private.is_staff('executive', 'admin'));
create policy read on portal.commission_payments for select to authenticated using (portal_private.is_staff('executive', 'admin'));
create policy read on portal.order_events for select to authenticated using (portal_private.client_can_read(request_id) or portal_private.staff_can_read(request_id));

-- ---------- deals ----------
create function portal_private.my_deal(p_deal uuid) returns portal.deals
language plpgsql security definer set search_path = '' as $$
declare d portal.deals;
begin
  perform portal_private.require_uid();
  if not portal_private.is_staff('rep') then perform portal_private.deny(); end if;
  select * into d from portal.deals where id = p_deal for update;
  if d.id is null or d.owner_id is distinct from portal_private.uid() then perform portal_private.deny(); end if;
  return d;
end $$;
create function portal_private.check_account(p_account uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_account is not null and not exists (select 1 from portal.accounts a where a.id = p_account and a.archived_at is null and (a.owner_id is null or a.owner_id = portal_private.uid())) then
    raise sqlstate 'PT422' using message = 'Choose a designer or dealer from your own list.';
  end if;
end $$;

create function portal.add_deal(p_name text, p_company_name text, p_contact text, p_source text, p_details text, p_value numeric, p_close date, p_next_step text, p_next_on date, p_account uuid, p_lead uuid, p_mine boolean, p_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); d portal.deals; mine boolean := coalesce(p_mine, false);
begin
  if not portal_private.is_staff('rep') then perform portal_private.deny(); end if;
  select * into d from portal.deals where request_key = p_key;
  if d.id is not null then
    if portal_private.deal_can_read(d.owner_id) then return d.id; end if;
    perform portal_private.deny();
  end if;
  if btrim(coalesce(p_name, '')) = '' then raise sqlstate 'PT422' using message = 'Give the project a name.'; end if;
  if p_source is null or p_source not in ('phone', 'email', 'walkin', 'referral', 'lead', 'account', 'other') then raise sqlstate 'PT422' using message = 'Choose how it came in.'; end if;
  if not mine and btrim(coalesce(p_details, '')) = '' then raise sqlstate 'PT422' using message = 'Say what they need, so whoever takes it can reply.'; end if;
  if p_value < 0 then raise sqlstate 'PT422' using message = 'The value must be zero or more.'; end if;
  if p_next_on < portal_private.today() then raise sqlstate 'PT422' using message = 'Choose today or a later day for the next step.'; end if;
  perform portal_private.check_account(p_account);
  if p_lead is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_lead::text, 0));
    if exists (select 1 from portal.deals where lead_id = p_lead and stage not in ('lost', 'moved')) then raise sqlstate 'PT409' using message = 'This lead is already in the pipeline.'; end if;
  end if;
  -- work a rep brings in needs no first reply; a message somebody else has to answer does
  insert into portal.deals (name, company_name, contact, source, details, value, expected_close, next_step, next_on, account_id, lead_id, owner_id, owned_at, replied_at, stage, request_key)
    values (btrim(p_name), btrim(coalesce(p_company_name, '')), btrim(coalesce(p_contact, '')), p_source, btrim(coalesce(p_details, '')), p_value, p_close, btrim(coalesce(p_next_step, '')), p_next_on, p_account, p_lead,
      case when mine then me end, case when mine then now() end, case when mine and p_source in ('lead', 'account') then now() end, 'new', p_key) returning * into d;
  insert into portal.contact_log (deal_id, author_id, author_name, how, body) values (d.id, me, portal_private.my_name(), 'change', case when mine then 'Added to the pipeline.' else 'Logged for the team to answer.' end);
  perform portal_private.audit('deal.added', null, d.id, jsonb_build_object('number', d.number, 'source', d.source));
  return d.id;
end $$;

create function portal.claim_deal(p_deal uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); d portal.deals;
begin
  if not portal_private.is_staff('rep') then perform portal_private.deny(); end if;
  select * into d from portal.deals where id = p_deal for update;
  if d.id is null then perform portal_private.deny(); end if;
  if d.owner_id = me then return; end if;
  if d.owner_id is not null then raise sqlstate 'PT409' using message = 'Another rep has just taken this.'; end if;
  update portal.deals set owner_id = me, owned_at = now(), version = version + 1, updated_at = now() where id = d.id;
  insert into portal.contact_log (deal_id, author_id, author_name, how, body) values (d.id, me, portal_private.my_name(), 'change', 'Took it.');
end $$;

create function portal.save_deal(p_deal uuid, p_name text, p_company_name text, p_contact text, p_stage text, p_value numeric, p_close date, p_chance integer, p_next_step text, p_next_on date, p_account uuid, p_note text, p_expected_version integer) returns void
language plpgsql security definer set search_path = '' as $$
declare d portal.deals := portal_private.my_deal(p_deal); said text[] := '{}'; names jsonb := '{"new":"New","talking":"Talking","specified":"Specified","quoted":"Quoted","won":"Won","lost":"Lost"}'; done boolean := p_stage in ('won', 'lost');
begin
  if d.version is distinct from p_expected_version then raise sqlstate 'PT409' using message = 'This project changed since you opened it. Review it, then try again.'; end if;
  if d.stage = 'moved' then raise sqlstate 'PT409' using message = 'This project continues as a website request.'; end if;
  if btrim(coalesce(p_name, '')) = '' then raise sqlstate 'PT422' using message = 'Give the project a name.'; end if;
  if p_stage is null or not names ? p_stage then raise sqlstate 'PT422' using message = 'Choose a stage.'; end if;
  if p_value < 0 then raise sqlstate 'PT422' using message = 'The value must be zero or more.'; end if;
  if p_chance not between 0 and 100 then raise sqlstate 'PT422' using message = 'The chance is a number from 0 to 100.'; end if;
  if p_next_on < portal_private.today() and p_next_on is distinct from d.next_on then raise sqlstate 'PT422' using message = 'Choose today or a later day for the next step.'; end if;
  if not done and (p_next_on is null or btrim(coalesce(p_next_step, '')) = '') then raise sqlstate 'PT422' using message = 'Every open project needs a next step and a date.'; end if;
  if p_stage = 'lost' and btrim(coalesce(p_note, '')) = '' then raise sqlstate 'PT422' using message = 'Say why it was lost.'; end if;
  if p_stage = 'won' and p_value is null then raise sqlstate 'PT422' using message = 'Add what it is worth before you mark it won.'; end if;
  if p_account is distinct from d.account_id then perform portal_private.check_account(p_account); end if;
  if p_stage <> d.stage then said := said || format('%s to %s.', names ->> d.stage, names ->> p_stage); end if;
  if p_value is distinct from d.value then said := said || format('Value %s to %s.', coalesce('$' || to_char(d.value, 'FM999,999,990'), 'not set'), coalesce('$' || to_char(p_value, 'FM999,999,990'), 'not set')); end if;
  if p_close is distinct from d.expected_close then said := said || format('Expected decision %s to %s.', coalesce(to_char(d.expected_close, 'FMMon FMDD, YYYY'), 'not set'), coalesce(to_char(p_close, 'FMMon FMDD, YYYY'), 'not set')); end if;
  if not done and (p_next_on is distinct from d.next_on or btrim(p_next_step) <> d.next_step) then said := said || format('Next: %s, %s.', btrim(p_next_step), to_char(p_next_on, 'FMMon FMDD')); end if;
  if btrim(coalesce(p_note, '')) <> '' then said := said || btrim(p_note); end if;
  update portal.deals set name = btrim(p_name), company_name = btrim(coalesce(p_company_name, '')), contact = btrim(coalesce(p_contact, '')), stage = p_stage, value = p_value, expected_close = p_close, chance = p_chance,
    next_step = case when done then '' else btrim(p_next_step) end, next_on = case when done then null else p_next_on end, account_id = p_account,
    stage_at = case when p_stage <> d.stage then now() else stage_at end, quoted_at = case when p_stage = 'quoted' then coalesce(quoted_at, now()) else quoted_at end, outcome_note = case when done then left(btrim(coalesce(p_note, '')), 1000) else '' end, version = version + 1, updated_at = now() where id = d.id;
  if cardinality(said) > 0 then insert into portal.contact_log (deal_id, author_id, author_name, how, body) values (d.id, portal_private.uid(), portal_private.my_name(), 'change', left(array_to_string(said, ' '), 4000)); end if;
  if p_stage <> d.stage and done then perform portal_private.audit('deal.' || p_stage, null, d.id, jsonb_build_object('number', d.number)); end if;
end $$;

create function portal_private.check_contact(p_how text, p_body text, p_next_on date) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_how is null or p_how not in ('call', 'email', 'visit', 'meeting', 'note') then raise sqlstate 'PT422' using message = 'Choose how you were in touch.'; end if;
  if btrim(coalesce(p_body, '')) = '' then raise sqlstate 'PT422' using message = 'Write a line about what was said.'; end if;
  if p_next_on < portal_private.today() then raise sqlstate 'PT422' using message = 'Choose today or a later day for the next step.'; end if;
end $$;
create function portal.log_deal(p_deal uuid, p_how text, p_body text, p_next_step text, p_next_on date) returns void
language plpgsql security definer set search_path = '' as $$
declare d portal.deals := portal_private.my_deal(p_deal);
begin
  perform portal_private.check_contact(p_how, p_body, p_next_on);
  if (p_next_on is null) <> (btrim(coalesce(p_next_step, '')) = '') then raise sqlstate 'PT422' using message = 'A next step needs both a description and a date.'; end if;
  insert into portal.contact_log (deal_id, author_id, author_name, how, body) values (d.id, portal_private.uid(), portal_private.my_name(), p_how, btrim(p_body));
  update portal.deals set replied_at = case when p_how = 'note' then replied_at else coalesce(replied_at, now()) end,
    stage = case when stage = 'new' and p_how <> 'note' then 'talking' else stage end, stage_at = case when stage = 'new' and p_how <> 'note' then now() else stage_at end,
    next_step = case when p_next_on is null then next_step else btrim(p_next_step) end, next_on = coalesce(p_next_on, next_on), version = version + 1, updated_at = now() where id = d.id;
end $$;
create function portal.hand_over_deal(p_deal uuid, p_to uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare d portal.deals := portal_private.my_deal(p_deal); t text := btrim(coalesce(p_note, ''));
begin
  if d.stage in ('won', 'lost', 'moved') then raise sqlstate 'PT409' using message = 'This project is closed.'; end if;
  if t = '' then raise sqlstate 'PT422' using message = 'Say where things stand, so the next person can continue.'; end if;
  if p_to = portal_private.uid() then raise sqlstate 'PT422' using message = 'You already have this project.'; end if;
  if p_to is not null and not exists (select 1 from portal.staff_roles where user_id = p_to and role = 'rep') then raise sqlstate 'PT422' using message = 'Choose a rep.'; end if;
  insert into portal.contact_log (deal_id, author_id, author_name, how, body) values (d.id, portal_private.uid(), portal_private.my_name(), 'change', left(format('Handed over%s. %s', case when p_to is null then ' to the inbox' else '' end, t), 4000));
  -- the relationship stays with whoever looks after it, so a project that moves to someone else leaves it
  update portal.deals set owner_id = p_to, owned_at = case when p_to is not null then now() end, account_id = null, version = version + 1, updated_at = now() where id = d.id;
end $$;
-- the client went on to ask through the website: carry on there, so the project is counted once
create function portal.move_deal_to_request(p_deal uuid, p_number bigint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare d portal.deals := portal_private.my_deal(p_deal); q uuid; o portal.opportunities;
begin
  if d.stage in ('won', 'lost', 'moved') then raise sqlstate 'PT409' using message = 'This project is closed.'; end if;
  select id into q from portal.quote_requests where number = p_number;
  select * into o from portal.opportunities where request_id = q for update;
  if o.request_id is null or o.assigned_to is distinct from portal_private.uid() then raise sqlstate 'PT422' using message = 'Use the number of a website request that you have.'; end if;
  if exists (select 1 from portal.deals where request_id = q) then raise sqlstate 'PT409' using message = 'Another project already continues as that request.'; end if;
  update portal.opportunities set value_estimate = coalesce(value_estimate, d.value), expected_close = coalesce(expected_close, d.expected_close), chance = coalesce(chance, d.chance),
    follow_up_on = coalesce(follow_up_on, d.next_on), follow_up_note = case when follow_up_on is null then d.next_step else follow_up_note end, updated_at = now() where request_id = q;
  update portal.deals set stage = 'moved', stage_at = now(), request_id = q, next_step = '', next_on = null, version = version + 1, updated_at = now() where id = d.id;
  insert into portal.contact_log (deal_id, author_id, author_name, how, body) values (d.id, portal_private.uid(), portal_private.my_name(), 'change', format('Continues as website request %s.', p_number));
  return q;
end $$;
create function portal.set_forecast(p_request uuid, p_value numeric, p_close date, p_chance integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform portal_private.my_open_opportunity(p_request);
  if p_value < 0 then raise sqlstate 'PT422' using message = 'The value must be zero or more.'; end if;
  if p_chance not between 0 and 100 then raise sqlstate 'PT422' using message = 'The chance is a number from 0 to 100.'; end if;
  update portal.opportunities set value_estimate = p_value, expected_close = p_close, chance = p_chance, updated_at = now() where request_id = p_request;
end $$;

-- ---------- relationships ----------
create function portal_private.my_account(p_account uuid) returns portal.accounts
language plpgsql security definer set search_path = '' as $$
declare a portal.accounts;
begin
  perform portal_private.require_uid();
  if not portal_private.is_staff('rep') then perform portal_private.deny(); end if;
  select * into a from portal.accounts where id = p_account for update;
  if a.id is null or a.owner_id is distinct from portal_private.uid() then perform portal_private.deny(); end if;
  return a;
end $$;
create function portal.save_account(p_account uuid, p_name text, p_kind text, p_contact text, p_email text, p_phone text, p_city text, p_about text, p_every integer, p_next_on date, p_expected_version integer, p_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); a portal.accounts; other portal.accounts;
begin
  if not portal_private.is_staff('rep') then perform portal_private.deny(); end if;
  if p_account is not null then
    a := portal_private.my_account(p_account);
    if a.version is distinct from p_expected_version then raise sqlstate 'PT409' using message = 'This changed since you opened it. Review it, then try again.'; end if;
  else
    select * into a from portal.accounts where request_key = p_key and owner_id = me;
    if a.id is not null then return a.id; end if;
  end if;
  if btrim(coalesce(p_name, '')) = '' then raise sqlstate 'PT422' using message = 'Add the name of the firm.'; end if;
  if p_kind is null or p_kind not in ('design', 'dealer', 'client') then raise sqlstate 'PT422' using message = 'Choose designer, dealer or client.'; end if;
  if p_every not between 1 and 365 then raise sqlstate 'PT422' using message = 'The gap between check-ins is 1 to 365 days.'; end if;
  if btrim(coalesce(p_email, '')) <> '' and btrim(p_email) !~ '^[^@\s]+@[^@\s]+$' then raise sqlstate 'PT422' using message = 'Check the email address.'; end if;
  if p_next_on < portal_private.today() and p_next_on is distinct from a.next_on then raise sqlstate 'PT422' using message = 'Choose today or a later day for the next check-in.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('account:' || lower(btrim(p_name)), 0));
  select * into other from portal.accounts where lower(btrim(name)) = lower(btrim(p_name)) and archived_at is null and id is distinct from a.id;
  if other.id is not null then
    raise sqlstate 'PT409' using message = case when other.owner_id = me then 'You already have this firm on your list.' when other.owner_id is null then 'This firm is on the list without a rep. Take it from there.'
      else coalesce((select full_name from portal.profiles where id = other.owner_id), 'Another rep') || ' already looks after this firm.' end;
  end if;
  if a.id is null then
    insert into portal.accounts (name, kind, contact, email, phone, city, about, every_days, next_on, owner_id, request_key)
      values (btrim(p_name), p_kind, btrim(coalesce(p_contact, '')), btrim(coalesce(p_email, '')), btrim(coalesce(p_phone, '')), btrim(coalesce(p_city, '')), btrim(coalesce(p_about, '')), p_every, coalesce(p_next_on, portal_private.today()), me, p_key) returning * into a;
    perform portal_private.audit('account.added', null, a.id, jsonb_build_object('kind', a.kind));
  else
    update portal.accounts set name = btrim(p_name), kind = p_kind, contact = btrim(coalesce(p_contact, '')), email = btrim(coalesce(p_email, '')), phone = btrim(coalesce(p_phone, '')), city = btrim(coalesce(p_city, '')), about = btrim(coalesce(p_about, '')),
      every_days = p_every, next_on = coalesce(p_next_on, next_on), version = version + 1, updated_at = now() where id = a.id;
  end if;
  return a.id;
end $$;
create function portal.log_check_in(p_account uuid, p_how text, p_body text, p_next_on date) returns void
language plpgsql security definer set search_path = '' as $$
declare a portal.accounts := portal_private.my_account(p_account);
begin
  if a.archived_at is not null then raise sqlstate 'PT409' using message = 'This firm is no longer on the list. Bring it back first.'; end if;
  perform portal_private.check_contact(p_how, p_body, p_next_on);
  insert into portal.contact_log (account_id, author_id, author_name, how, body) values (a.id, portal_private.uid(), portal_private.my_name(), p_how, btrim(p_body));
  -- a note to yourself is not a check-in, so it does not move the date
  update portal.accounts set next_on = coalesce(p_next_on, case when p_how = 'note' then next_on else portal_private.today() + coalesce(every_days, (select checkin_days from portal.sales_rules)) end), version = version + 1, updated_at = now() where id = a.id;
end $$;
create function portal.move_account(p_account uuid, p_action text, p_to uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); a portal.accounts;
begin
  if not portal_private.is_staff('rep') then perform portal_private.deny(); end if;
  if p_action = 'take' then
    select * into a from portal.accounts where id = p_account for update;
    if a.id is null or a.owner_id is not null and a.owner_id <> me then perform portal_private.deny(); end if;
    update portal.accounts set owner_id = me, version = version + 1, updated_at = now() where id = a.id;
    return;
  end if;
  a := portal_private.my_account(p_account);
  if p_action = 'give' then
    if p_to is not null and not exists (select 1 from portal.staff_roles where user_id = p_to and role = 'rep') then raise sqlstate 'PT422' using message = 'Choose a rep.'; end if;
    update portal.accounts set owner_id = p_to, version = version + 1, updated_at = now() where id = a.id;
    if p_to is distinct from me then update portal.deals set account_id = null where account_id = a.id and owner_id = me; end if;
  elsif p_action = 'archive' then update portal.accounts set archived_at = now(), version = version + 1, updated_at = now() where id = a.id;
  elsif p_action = 'restore' then
    if exists (select 1 from portal.accounts where lower(btrim(name)) = lower(btrim(a.name)) and archived_at is null and id <> a.id) then raise sqlstate 'PT409' using message = 'A firm with this name is already on the list.'; end if;
    update portal.accounts set archived_at = null, version = version + 1, updated_at = now() where id = a.id;
  else raise sqlstate 'PT422' using message = 'Choose an action.'; end if;
end $$;

-- when someone stops being a rep, their open work goes back to everyone
create function portal_private.release_sales_work() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'rep' then
    update portal.deals set owner_id = null, owned_at = null, version = version + 1 where owner_id = old.user_id and stage not in ('won', 'lost', 'moved');
    update portal.accounts set owner_id = null, version = version + 1 where owner_id = old.user_id;
  end if;
  return old;
end $$;
create trigger release_sales_work after delete on portal.staff_roles for each row execute function portal_private.release_sales_work();

-- ---------- rules and commission: an admin keeps them, an executive reads them ----------
create function portal.save_sales_rules(p_reply integer, p_checkin integer, p_new integer, p_talking integer, p_specified integer, p_quoted integer, p_approved integer, p_quotes integer, p_checkins integer, p_expected_version integer) returns void
language plpgsql security definer set search_path = '' as $$
declare s portal.sales_rules;
begin
  perform portal_private.require_uid();
  if not portal_private.is_staff('admin') then perform portal_private.deny(); end if;
  select * into s from portal.sales_rules for update;
  if s.version is distinct from p_expected_version then raise sqlstate 'PT409' using message = 'The rules changed since you opened them. Review them, then try again.'; end if;
  if p_reply is null or p_reply not between 1 and 10 or p_checkin is null or p_checkin not between 1 and 365 then raise sqlstate 'PT422' using message = 'A reply is due in 1 to 10 working days, and a check-in every 1 to 365 days.'; end if;
  if num_nulls(p_new, p_talking, p_specified, p_quoted, p_approved) > 0 or least(p_new, p_talking, p_specified, p_quoted, p_approved) < 0 or greatest(p_new, p_talking, p_specified, p_quoted, p_approved) > 100 then raise sqlstate 'PT422' using message = 'Each chance is a number from 0 to 100.'; end if;
  if p_quotes not between 1 and 999 or p_checkins not between 1 and 999 then raise sqlstate 'PT422' using message = 'A weekly goal is 1 to 999. Leave it empty for no goal.'; end if;
  update portal.sales_rules set reply_days = p_reply, checkin_days = p_checkin, chance_new = p_new, chance_talking = p_talking, chance_specified = p_specified, chance_quoted = p_quoted, chance_approved = p_approved, week_quotes = p_quotes, week_checkins = p_checkins, confirmed = true, version = version + 1, updated_at = now() where only_row;
  perform portal_private.audit('sales_rules.changed', null, null, jsonb_build_object('version', s.version + 1));
end $$;
create function portal.save_commission_rate(p_maker text, p_from date, p_percent numeric, p_pays_after integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform portal_private.require_uid();
  if not portal_private.is_staff('admin') then perform portal_private.deny(); end if;
  if btrim(coalesce(p_maker, '')) = '' then raise sqlstate 'PT422' using message = 'Choose a manufacturer.'; end if;
  if p_from is null then raise sqlstate 'PT422' using message = 'Add the day this rate starts.'; end if;
  if p_percent is null or p_percent <= 0 or p_percent > 100 then raise sqlstate 'PT422' using message = 'The rate is a percentage above 0, up to 100.'; end if;
  if p_pays_after not between 0 and 365 then raise sqlstate 'PT422' using message = 'The maker pays 0 to 365 days after delivery.'; end if;
  insert into portal.commission_rates values (btrim(p_maker), p_from, p_percent, p_pays_after, portal_private.my_name())
    on conflict (maker, effective_from) do update set percent = excluded.percent, pays_after_days = excluded.pays_after_days, set_name = excluded.set_name, updated_at = now();
  perform portal_private.audit('commission.rate', null, null, jsonb_build_object('maker', btrim(p_maker), 'from', p_from, 'percent', p_percent));
end $$;
-- an admin records payments without seeing who the client is: the order number and the products are enough
create function portal.commission_orders() returns table (request_id uuid, number bigint, reference text, placed_on date, delivered_on date, product_id text, qty integer, unit_net numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform portal_private.require_uid();
  if not portal_private.is_staff('executive', 'admin') then perform portal_private.deny(); end if;
  return query select q.id, q.number, o.reference, o.placed_on, o.delivered_on, i.product_id, i.qty, x.unit_net
    from portal.orders o join portal.quote_requests q on q.id = o.request_id join portal.proposal_items x on x.proposal_id = o.proposal_id join portal.request_items i on i.id = x.request_item_id
    order by o.placed_on desc, q.number desc, i.line_no;
end $$;
create function portal.record_commission(p_request uuid, p_maker text, p_amount numeric, p_paid_on date, p_statement text, p_note text, p_key uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare n bigint;
begin
  perform portal_private.require_uid();
  if not portal_private.is_staff('admin') then perform portal_private.deny(); end if;
  if exists (select 1 from portal.commission_payments where request_key = p_key) then return; end if;
  select q.number into n from portal.quote_requests q join portal.orders o on o.request_id = q.id where q.id = p_request;
  if n is null then perform portal_private.deny(); end if;
  if btrim(coalesce(p_maker, '')) = '' then raise sqlstate 'PT422' using message = 'Choose a manufacturer.'; end if;
  if p_amount is null or p_amount = 0 then raise sqlstate 'PT422' using message = 'Add the amount the maker paid. Use a minus for money it took back.'; end if;
  if p_paid_on is null or p_paid_on > portal_private.today() then raise sqlstate 'PT422' using message = 'Add the day it was paid. It cannot be in the future.'; end if;
  insert into portal.commission_payments (request_id, maker, amount, paid_on, statement, note, recorded_name, request_key) values (p_request, btrim(p_maker), p_amount, p_paid_on, btrim(coalesce(p_statement, '')), btrim(coalesce(p_note, '')), portal_private.my_name(), p_key);
  perform portal_private.audit('commission.paid', null, p_request, jsonb_build_object('number', n, 'maker', btrim(p_maker), 'amount', p_amount));
end $$;
create function portal.void_commission(p_payment uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare c portal.commission_payments;
begin
  perform portal_private.require_uid();
  if not portal_private.is_staff('admin') then perform portal_private.deny(); end if;
  select * into c from portal.commission_payments where id = p_payment for update;
  if c.id is null then perform portal_private.deny(); end if;
  if c.voided_at is not null then return; end if;
  if btrim(coalesce(p_reason, '')) = '' then raise sqlstate 'PT422' using message = 'Say why this entry is wrong.'; end if;
  update portal.commission_payments set voided_at = now(), void_note = btrim(p_reason) where id = c.id;
  perform portal_private.audit('commission.voided', null, c.request_id, jsonb_build_object('maker', c.maker, 'amount', c.amount));
end $$;

-- ---------- orders: the same function with the maker's steps, and a history the client can read ----------
drop function portal.record_order(uuid, text, date, date, date, text, integer);
create function portal.record_order(p_request uuid, p_reference text, p_placed_on date, p_expected_on date, p_delivered_on date, p_note text, p_expected_version integer, p_confirmed_on date default null, p_shipped_on date default null, p_tracking text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); o portal.opportunities; r portal.orders; p uuid; who text := portal_private.my_name();
begin
  -- also after the opportunity is closed as won: deliveries come later
  if not portal_private.is_staff('rep') then perform portal_private.deny(); end if;
  select * into o from portal.opportunities where request_id = p_request for update;
  if o.request_id is null or o.assigned_to is distinct from me then perform portal_private.deny(); end if;
  if o.stage = 'lost' then raise sqlstate 'PT409' using message = 'This opportunity was lost.'; end if;
  select * into r from portal.orders where request_id = p_request;
  select x.id into p from portal.proposals x join portal.proposal_decisions d on d.proposal_id = x.id and d.decision = 'approved' where x.request_id = p_request order by x.revision desc limit 1;
  if p is null then raise sqlstate 'PT409' using message = 'The client has not approved a proposal yet.'; end if;
  if r.version is distinct from p_expected_version then raise sqlstate 'PT409' using message = 'This order changed since you opened it. Review it, then try again.'; end if;
  if btrim(coalesce(p_reference, '')) = '' then raise sqlstate 'PT422' using message = 'Add the order number the maker or dealer gave you.'; end if;
  if p_placed_on is null or p_placed_on > portal_private.today() then raise sqlstate 'PT422' using message = 'Add the day the order was placed. It cannot be in the future.'; end if;
  if p_expected_on < p_placed_on or p_delivered_on < p_placed_on then raise sqlstate 'PT422' using message = 'Delivery cannot come before the order.'; end if;
  if p_confirmed_on < p_placed_on or p_shipped_on < p_placed_on then raise sqlstate 'PT422' using message = 'The maker cannot confirm or ship before the order.'; end if;
  if p_delivered_on < p_shipped_on then raise sqlstate 'PT422' using message = 'Delivery cannot come before shipping.'; end if;
  if p_delivered_on > portal_private.today() then raise sqlstate 'PT422' using message = 'The delivery day cannot be in the future. Use the expected date.'; end if;
  if p_confirmed_on > portal_private.today() or p_shipped_on > portal_private.today() then raise sqlstate 'PT422' using message = 'Record a step on the day it happens, not before.'; end if;
  insert into portal.orders (request_id, proposal_id, reference, placed_on, expected_on, delivered_on, note, recorded_name, confirmed_on, shipped_on, tracking)
    values (p_request, p, btrim(p_reference), p_placed_on, p_expected_on, p_delivered_on, btrim(coalesce(p_note, '')), who, p_confirmed_on, p_shipped_on, btrim(coalesce(p_tracking, '')))
    on conflict (request_id) do update set proposal_id = p, reference = excluded.reference, placed_on = excluded.placed_on, expected_on = excluded.expected_on, delivered_on = excluded.delivered_on, note = excluded.note, recorded_name = excluded.recorded_name,
      confirmed_on = excluded.confirmed_on, shipped_on = excluded.shipped_on, tracking = excluded.tracking, version = portal.orders.version + 1, updated_at = now();
  if r.request_id is null then insert into portal.order_events (request_id, step, on_date, author_name) values (p_request, 'placed', p_placed_on, who);
  elsif p_expected_on is distinct from r.expected_on and p_expected_on is not null then insert into portal.order_events (request_id, step, on_date, was_date, author_name) values (p_request, 'moved', p_expected_on, r.expected_on, who); end if;
  if p_confirmed_on is distinct from r.confirmed_on and p_confirmed_on is not null then insert into portal.order_events (request_id, step, on_date, author_name) values (p_request, 'confirmed', p_confirmed_on, who); end if;
  if p_shipped_on is distinct from r.shipped_on and p_shipped_on is not null then insert into portal.order_events (request_id, step, on_date, author_name) values (p_request, 'shipped', p_shipped_on, who); end if;
  if p_delivered_on is distinct from r.delivered_on and p_delivered_on is not null then insert into portal.order_events (request_id, step, on_date, author_name) values (p_request, 'delivered', p_delivered_on, who); end if;
  if r.confirmed_on is not null and p_confirmed_on is null or r.shipped_on is not null and p_shipped_on is null or r.delivered_on is not null and p_delivered_on is null then
    insert into portal.order_events (request_id, step, author_name) values (p_request, 'corrected', who); end if;
  perform portal_private.audit(case when p_delivered_on is not null then 'order.delivered' when r.request_id is null then 'order.placed' else 'order.updated' end, (select company_id from portal.quote_requests where id = p_request), p_request, jsonb_build_object('reference', btrim(p_reference)));
end $$;

-- an open page about a deal or a firm closes as soon as it moves to someone else
create or replace function portal.access_mark(p_record uuid) returns text
language sql stable security definer set search_path = '' as $$
  select md5(concat_ws('|', me.id,
    (select string_agg(c.id || ':' || c.kind || ':' || m.role, ',' order by c.id) from portal.memberships m join portal.companies c on c.id = m.company_id where m.user_id = me.id),
    'staff', (select string_agg(r.role::text, ',' order by r.role) from portal.staff_roles r where r.user_id = me.id),
    'dealers', (select string_agg(a.company_id::text, ',' order by a.company_id) from portal.dealer_accounts a where a.rep_id = me.id),
    'record', case when portal_private.is_staff('rep') then concat((select o.assigned_to from portal.opportunities o where o.request_id = p_record), (select w.assigned_to from portal.design_request_work w where w.request_id = p_record), (select w.assigned_to from portal.service_work w where w.request_id = p_record),
      (select d.owner_id from portal.deals d where d.id = p_record), (select a.owner_id from portal.accounts a where a.id = p_record)) end))
  from (select portal_private.uid() as id) me where me.id is not null
$$;

revoke all on all functions in schema portal, portal_private from public, anon;
grant execute on function portal.is_instance(text) to anon;
grant execute on all functions in schema portal to authenticated;
grant execute on function portal_private.deal_can_read(uuid), portal_private.log_can_read(uuid, uuid) to authenticated;
