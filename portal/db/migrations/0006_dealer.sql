-- The approved dealer's workspace: authorized prices for that company only, quotes with frozen revisions, coordination
-- with the dealer's Cal rep, and a customer copy that is built without ever reading a confidential column.
--
-- What each side can know:
--   the dealer's own people: their authorized prices, their quotes, their margin
--   the dealer's assigned rep: price schedules, and what the dealer chose to share, never the customer or selling prices
--   an admin: who the rep is, and schedules waiting for approval
--   the customer: only what portal.customer_proposal() returns

create table portal.dealer_accounts (
  company_id uuid primary key references portal.companies on delete cascade,
  rep_id uuid references auth.users
);
create function portal_private.is_account_rep(p_company uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select portal_private.is_staff('rep') and exists (select 1 from portal.dealer_accounts a join portal.companies c on c.id = a.company_id
    where a.company_id = p_company and a.rep_id = portal_private.uid() and c.kind = 'dealer')
$$;
-- the business day prices and dates are judged by
create function portal_private.today() returns date language sql stable set search_path = '' as $$ select (now() at time zone 'America/Los_Angeles')::date $$;

create table portal.dealer_quotes (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity (start with 7001) unique,
  company_id uuid not null references portal.companies on delete cascade,
  project_id uuid,
  name text not null check (length(btrim(name)) between 1 and 120),
  customer_name text not null default '' check (length(customer_name) <= 160),
  customer_contact text not null default '' check (length(customer_contact) <= 400),
  outcome text not null default 'open' check (outcome in ('open', 'won', 'lost')),
  shared_at timestamptz,          -- when the dealer first asked Cal about it; the rep sees nothing before
  save_key uuid not null,
  created_by uuid not null references auth.users,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (project_id, company_id) references portal.projects (id, company_id),
  unique (company_id, save_key),
  unique (id, company_id)
);

-- Prices Cal authorizes for one dealer, for a period, prepared by its rep and approved by an admin. Never edited once approved.
create table portal.price_schedules (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references portal.companies on delete cascade,
  quote_id uuid,                  -- set: project pricing that counts for this one quote only
  name text not null check (length(btrim(name)) between 1 and 120),
  effective_from date not null,
  effective_to date,
  status text not null default 'draft' check (status in ('draft', 'submitted', 'active', 'declined', 'withdrawn')),
  version integer not null default 1,
  review_note text check (length(review_note) <= 1000),
  created_by uuid not null references auth.users,
  created_at timestamptz not null default now(),
  approved_by uuid references auth.users,
  approved_at timestamptz,
  foreign key (quote_id, company_id) references portal.dealer_quotes (id, company_id),
  check (effective_to is null or effective_to >= effective_from),
  check (approved_by is null or approved_by <> created_by)
);
create index on portal.price_schedules (company_id, status);
create table portal.price_rates (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid not null references portal.price_schedules on delete cascade,
  position integer not null,
  product_id text not null check (product_id ~ '^[a-z0-9][a-z0-9-]{0,80}$'),
  spec text check (length(btrim(spec)) between 1 and 600), -- null: the rep authorized one price for any configuration
  unit_net numeric(12,2) check (unit_net >= 0),            -- null only while the schedule is a draft
  unique nulls not distinct (schedule_id, product_id, spec)
);

create table portal.dealer_quote_revisions (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references portal.dealer_quotes on delete cascade,
  revision integer not null,
  status text not null default 'draft' check (status in ('draft', 'issued', 'superseded')),
  version integer not null default 1,
  intro text not null default '' check (length(intro) <= 3000),
  terms text not null default '' check (length(terms) <= 3000),
  valid_until date,
  priced_on date not null,
  updated_at timestamptz not null default now(),
  issued_at timestamptz,
  -- the customer's name as it was when this revision was issued
  issued_name text, issued_customer text, issued_contact text,
  unique (quote_id, revision),
  check ((status = 'draft') = (issued_at is null))
);
create unique index one_draft_per_quote on portal.dealer_quote_revisions (quote_id) where status = 'draft';
create unique index one_issued_per_quote on portal.dealer_quote_revisions (quote_id) where status = 'issued';
create table portal.dealer_quote_lines (
  id uuid primary key default gen_random_uuid(),
  revision_id uuid not null references portal.dealer_quote_revisions on delete cascade,
  position integer not null,
  room text not null default '' check (length(room) <= 120),
  product_id text not null,
  spec text,
  cfg jsonb,
  qty integer not null check (qty between 1 and 99999),
  unit_net numeric(12,2),         -- confidential: the authorized price, copied when saved; null when there is none
  schedule_id uuid references portal.price_schedules, -- confidential: where it came from
  unit_sell numeric(12,2) check (unit_sell >= 0),     -- what the customer pays; null reads "to be confirmed"
  note text not null default '',  -- the customer sees this
  memo text not null default '' check (length(memo) <= 2000), -- confidential
  unique (revision_id, position)
);
create table portal.dealer_quote_messages (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references portal.dealer_quotes on delete cascade,
  author_name text not null,
  from_staff boolean not null,
  body text not null check (length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default clock_timestamp()
);
create index on portal.dealer_quote_messages (quote_id, created_at);
create function portal_private.issued_is_final() returns trigger
language plpgsql set search_path = '' as $$
declare s text;
begin
  if tg_table_name = 'dealer_quote_revisions' then
    if old.status <> 'draft' and (to_jsonb(new) - 'status') is distinct from (to_jsonb(old) - 'status') then raise exception 'An issued revision cannot change.'; end if;
    return new;
  end if;
  select status into s from portal.dealer_quote_revisions where id = old.revision_id;
  if s <> 'draft' then raise exception 'An issued revision cannot change.'; end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger issued_is_final before update on portal.dealer_quote_revisions for each row execute function portal_private.issued_is_final();
create trigger issued_is_final before update or delete on portal.dealer_quote_lines for each row execute function portal_private.issued_is_final();

-- ---------- who can read ----------
create function portal_private.schedule_can_read(p_company uuid, p_status text) returns boolean
language sql stable security definer set search_path = '' as $$
  select (p_status = 'active' and portal_private.is_trade(p_company, 'dealer')) or portal_private.is_account_rep(p_company) or (p_status <> 'draft' and portal_private.is_staff('admin'))
$$;
create function portal_private.message_can_read(p_quote uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from portal.dealer_quotes q where q.id = p_quote and (portal_private.is_trade(q.company_id, 'dealer') or (q.shared_at is not null and portal_private.is_account_rep(q.company_id))))
$$;
do $$ declare t text; begin
  foreach t in array array['dealer_accounts', 'dealer_quotes', 'price_schedules', 'price_rates', 'dealer_quote_revisions', 'dealer_quote_lines', 'dealer_quote_messages'] loop
    execute format('alter table portal.%I enable row level security', t);
    execute format('revoke all on portal.%I from public, anon, authenticated', t);
    execute format('grant select on portal.%I to authenticated', t);
  end loop;
end $$;
create policy read on portal.dealer_accounts for select to authenticated using (rep_id = portal_private.uid() and portal_private.is_account_rep(company_id) or portal_private.is_staff('admin'));
create policy read_account on portal.companies for select to authenticated using (portal_private.is_account_rep(id));
create policy read on portal.dealer_quotes for select to authenticated using (portal_private.is_trade(company_id, 'dealer'));
create policy read on portal.dealer_quote_revisions for select to authenticated using (exists (select 1 from portal.dealer_quotes q where q.id = quote_id));
create policy read on portal.dealer_quote_lines for select to authenticated using (exists (select 1 from portal.dealer_quote_revisions r where r.id = revision_id));
create policy read on portal.dealer_quote_messages for select to authenticated using (portal_private.message_can_read(quote_id));
create policy read on portal.price_schedules for select to authenticated using (portal_private.schedule_can_read(company_id, status));
create policy read on portal.price_rates for select to authenticated using (exists (select 1 from portal.price_schedules s where s.id = schedule_id));
revoke select on portal.price_schedules from authenticated;
grant select (id, company_id, quote_id, name, effective_from, effective_to, status, version, review_note, created_at, approved_at) on portal.price_schedules to authenticated;

-- The authorized price for one configuration on one day. Project pricing beats the company's, an exact configuration beats
-- "any configuration", and the newest schedule wins. No row: there is no authorized price, and nobody guesses one.
create function portal_private.authorized_price(p_company uuid, p_quote uuid, p_product text, p_spec text, p_on date) returns table (unit_net numeric, schedule_id uuid)
language sql stable security definer set search_path = '' as $$
  select r.unit_net, s.id from portal.price_schedules s join portal.price_rates r on r.schedule_id = s.id
  where s.company_id = p_company and s.status = 'active' and p_on >= s.effective_from and (s.effective_to is null or p_on <= s.effective_to)
    and (s.quote_id is null or s.quote_id = p_quote) and r.product_id = p_product and (r.spec is null or r.spec = p_spec)
  order by s.quote_id is null, r.spec is null, s.effective_from desc, s.approved_at desc limit 1
$$;

-- ---------- admin and rep: accounts and price schedules ----------
create function portal.set_dealer_rep(p_company uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform portal_private.require_uid();
  if not portal_private.is_staff('admin') then perform portal_private.deny(); end if;
  if not exists (select 1 from portal.companies where id = p_company and kind = 'dealer') then raise sqlstate 'PT409' using message = 'This company is not an approved dealer.'; end if;
  if p_user is not null and not exists (select 1 from portal.staff_roles where user_id = p_user and role = 'rep') then raise sqlstate 'PT422' using message = 'Choose someone with the rep role.'; end if;
  if exists (select 1 from portal.memberships where company_id = p_company and user_id in (p_user, portal_private.uid())) then raise sqlstate 'PT403' using message = 'Someone in the company cannot be its rep or choose it.'; end if;
  insert into portal.dealer_accounts values (p_company, p_user) on conflict (company_id) do update set rep_id = excluded.rep_id;
  perform portal_private.audit('dealer.rep', p_company, p_user);
end $$;
create function portal_private.release_dealer_accounts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'rep' then update portal.dealer_accounts set rep_id = null where rep_id = old.user_id; end if;
  return old;
end $$;
create trigger release_dealer_accounts after delete on portal.staff_roles for each row execute function portal_private.release_dealer_accounts();

-- p_rates: [{product, spec, unit}]
create function portal.save_price_schedule(p_company uuid, p_schedule uuid, p_quote uuid, p_name text, p_from date, p_to date, p_rates jsonb, p_expected_version integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); s portal.price_schedules;
begin
  if not portal_private.is_account_rep(p_company) then perform portal_private.deny(); end if;
  if p_from is null then raise sqlstate 'PT422' using message = 'Choose the first day these prices count.'; end if;
  if p_to < p_from then raise sqlstate 'PT422' using message = 'The last day is before the first day.'; end if;
  if jsonb_typeof(p_rates) is distinct from 'array' or jsonb_array_length(p_rates) > 500 then raise sqlstate 'PT422' using message = 'A schedule can hold up to 500 prices.'; end if;
  if p_quote is not null and not exists (select 1 from portal.dealer_quotes where id = p_quote and company_id = p_company and shared_at is not null) then perform portal_private.deny(); end if;
  if p_schedule is null then
    insert into portal.price_schedules (company_id, quote_id, name, effective_from, effective_to, created_by) values (p_company, p_quote, btrim(p_name), p_from, p_to, me) returning * into s;
  else
    select * into s from portal.price_schedules where id = p_schedule and company_id = p_company for update;
    if s.id is null then perform portal_private.deny(); end if;
    if s.status <> 'draft' then raise sqlstate 'PT409' using message = 'This schedule is no longer a draft. Copy it to make a change.'; end if;
    if s.version is distinct from p_expected_version then raise sqlstate 'PT409' using message = 'This draft changed in another window. Reload before saving.'; end if;
    -- whoever edits it last prepared it, so they can't be the one who approves it
    update portal.price_schedules set name = btrim(p_name), effective_from = p_from, effective_to = p_to, version = version + 1, created_by = me where id = s.id;
    delete from portal.price_rates where schedule_id = s.id;
  end if;
  insert into portal.price_rates (schedule_id, position, product_id, spec, unit_net)
    select s.id, n, r ->> 'product', nullif(btrim(coalesce(r ->> 'spec', '')), ''), (r ->> 'unit')::numeric from jsonb_array_elements(p_rates) with ordinality t(r, n);
  perform portal_private.audit('prices.saved', p_company, s.id, jsonb_build_object('count', jsonb_array_length(p_rates)));
  return s.id;
exception when unique_violation then raise sqlstate 'PT422' using message = 'The same product and configuration is listed twice.';
end $$;
create function portal.submit_price_schedule(p_schedule uuid, p_expected_version integer) returns void
language plpgsql security definer set search_path = '' as $$
declare s portal.price_schedules;
begin
  perform portal_private.require_uid();
  select * into s from portal.price_schedules where id = p_schedule for update;
  if s.id is null or not portal_private.is_account_rep(s.company_id) then perform portal_private.deny(); end if;
  if s.status <> 'draft' or s.version is distinct from p_expected_version then raise sqlstate 'PT409' using message = 'This draft changed. Reload it before sending.'; end if;
  if not exists (select 1 from portal.price_rates where schedule_id = s.id) then raise sqlstate 'PT422' using message = 'Add at least one price first.'; end if;
  if exists (select 1 from portal.price_rates where schedule_id = s.id and unit_net is null) then raise sqlstate 'PT422' using message = 'Every listed product needs a price. Remove the ones you cannot price.'; end if;
  update portal.price_schedules set status = 'submitted' where id = s.id;
  perform portal_private.audit('prices.submitted', s.company_id, s.id);
end $$;
create function portal.review_price_schedule(p_schedule uuid, p_approve boolean, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); s portal.price_schedules;
begin
  if not portal_private.is_staff('admin') then perform portal_private.deny(); end if;
  select * into s from portal.price_schedules where id = p_schedule for update;
  if s.id is null or s.status = 'draft' then perform portal_private.deny(); end if;
  if p_approve is null then raise sqlstate 'PT422' using message = 'Choose approve or return.'; end if;
  if s.status <> 'submitted' then raise sqlstate 'PT409' using message = 'This schedule was already reviewed.'; end if;
  if s.created_by = me then raise sqlstate 'PT403' using message = 'Someone else has to approve prices you prepared.'; end if;
  if portal_private.is_member(s.company_id) then raise sqlstate 'PT403' using message = 'You cannot approve prices for your own company.'; end if;
  if not exists (select 1 from portal.companies where id = s.company_id and kind = 'dealer') then raise sqlstate 'PT409' using message = 'This company is no longer an approved dealer.'; end if;
  update portal.price_schedules set status = case when p_approve then 'active' else 'declined' end, approved_by = case when p_approve then me end, approved_at = case when p_approve then now() end, review_note = nullif(btrim(coalesce(p_note, '')), '') where id = s.id;
  perform portal_private.audit(case when p_approve then 'prices.approved' else 'prices.returned' end, s.company_id, s.id);
end $$;
-- Stops counting at once. Issued quotes keep the numbers they were issued with.
create function portal.withdraw_price_schedule(p_schedule uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare s portal.price_schedules;
begin
  perform portal_private.require_uid();
  select * into s from portal.price_schedules where id = p_schedule for update;
  if s.id is null or not (portal_private.is_account_rep(s.company_id) or (s.status <> 'draft' and portal_private.is_staff('admin'))) then perform portal_private.deny(); end if;
  if s.status in ('declined', 'withdrawn') then raise sqlstate 'PT409' using message = 'This schedule is already out of use.'; end if;
  update portal.price_schedules set status = 'withdrawn', review_note = nullif(btrim(coalesce(p_note, '')), '') where id = s.id;
  perform portal_private.audit('prices.withdrawn', s.company_id, s.id);
end $$;

-- ---------- dealer: quotes ----------
-- p_doc: {name, customer, contact, intro, terms, valid_until, lines: [{id, cfg, qty, room, note, memo, sell}]}
-- Authorized prices are looked up here. Whatever price a caller sends is not read.
create function portal.save_dealer_quote(p_company uuid, p_quote uuid, p_project uuid, p_doc jsonb, p_expected_version integer, p_key uuid)
returns table (quote_id uuid, revision integer, version integer) language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_trade(p_company, 'dealer'); q portal.dealer_quotes; v portal.dealer_quote_revisions; l jsonb; i jsonb; n bigint; a record; day date := portal_private.today();
begin
  if jsonb_typeof(p_doc -> 'lines') is distinct from 'array' or jsonb_array_length(p_doc -> 'lines') > 300 then raise sqlstate 'PT422' using message = 'A quote can hold up to 300 lines.'; end if;
  if p_quote is null then
    if p_key is null then raise sqlstate 'PT422' using message = 'Missing save key.'; end if;
    if p_project is not null and not exists (select 1 from portal.projects where id = p_project and company_id = p_company) then perform portal_private.deny(); end if;
    insert into portal.dealer_quotes (company_id, project_id, name, customer_name, customer_contact, save_key, created_by)
      values (p_company, p_project, btrim(p_doc ->> 'name'), btrim(coalesce(p_doc ->> 'customer', '')), btrim(coalesce(p_doc ->> 'contact', '')), p_key, me) on conflict (company_id, save_key) do nothing returning * into q;
    if q.id is null then
      return query select x.id, r.revision, r.version from portal.dealer_quotes x join portal.dealer_quote_revisions r on r.quote_id = x.id where x.company_id = p_company and x.save_key = p_key order by r.revision limit 1; return;
    end if;
    perform portal_private.audit('quote.created', p_company, q.id, jsonb_build_object('number', q.number));
  else
    select * into q from portal.dealer_quotes x where x.id = p_quote and x.company_id = p_company for update;
    if q.id is null then perform portal_private.deny(); end if;
    if q.outcome <> 'open' then raise sqlstate 'PT409' using message = 'This quote is closed. Reopen it to make a new revision.'; end if;
    update portal.dealer_quotes x set name = btrim(p_doc ->> 'name'), customer_name = btrim(coalesce(p_doc ->> 'customer', '')), customer_contact = btrim(coalesce(p_doc ->> 'contact', '')), updated_at = now() where x.id = q.id;
  end if;
  select * into v from portal.dealer_quote_revisions r where r.quote_id = q.id and r.status = 'draft' for update;
  if v.id is null then
    if p_expected_version is not null then raise sqlstate 'PT409' using message = 'This draft was already issued or replaced. Reload the quote.'; end if;
    insert into portal.dealer_quote_revisions (quote_id, revision, intro, terms, valid_until, priced_on)
      values (q.id, (select coalesce(max(r.revision), 0) + 1 from portal.dealer_quote_revisions r where r.quote_id = q.id), btrim(coalesce(p_doc ->> 'intro', '')), btrim(coalesce(p_doc ->> 'terms', '')), (p_doc ->> 'valid_until')::date, day) returning * into v;
  else
    if v.version is distinct from p_expected_version then raise sqlstate 'PT409' using message = 'A colleague changed this quote since you opened it. Your changes were not saved. Review the latest version, then make them again.'; end if;
    update portal.dealer_quote_revisions r set intro = btrim(coalesce(p_doc ->> 'intro', '')), terms = btrim(coalesce(p_doc ->> 'terms', '')), valid_until = (p_doc ->> 'valid_until')::date, priced_on = day, version = r.version + 1, updated_at = now() where r.id = v.id returning * into v;
    delete from portal.dealer_quote_lines x where x.revision_id = v.id;
  end if;
  for l, n in select value, ordinality from jsonb_array_elements(p_doc -> 'lines') with ordinality loop
    i := portal_private.clean_items(jsonb_build_array(l)) -> 0;
    select * into a from portal_private.authorized_price(p_company, q.id, i ->> 'id', i -> 'cfg' ->> 'spec', day);
    insert into portal.dealer_quote_lines (revision_id, position, room, product_id, spec, cfg, qty, unit_net, schedule_id, unit_sell, note, memo)
      values (v.id, n, btrim(coalesce(l ->> 'room', '')), i ->> 'id', i -> 'cfg' ->> 'spec', portal_private.design_cfg(l), (i ->> 'qty')::integer, a.unit_net, a.schedule_id, (l ->> 'sell')::numeric, btrim(i ->> 'note'), btrim(coalesce(l ->> 'memo', '')));
  end loop;
  return query select q.id, v.revision, v.version;
end $$;

create function portal_private.my_dealer_quote(p_quote uuid) returns portal.dealer_quotes
language plpgsql security definer set search_path = '' as $$
declare q portal.dealer_quotes;
begin
  perform portal_private.require_uid();
  select * into q from portal.dealer_quotes where id = p_quote for update;
  if q.id is null or not portal_private.is_trade(q.company_id, 'dealer') then perform portal_private.deny(); end if;
  return q;
end $$;
-- Which draft lines no longer match today's authorized price
create function portal_private.stale_lines(p_revision uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select count(*) from portal.dealer_quote_lines l join portal.dealer_quote_revisions r on r.id = l.revision_id join portal.dealer_quotes q on q.id = r.quote_id
    left join lateral portal_private.authorized_price(q.company_id, q.id, l.product_id, l.spec, portal_private.today()) a on true
  where l.revision_id = p_revision and (l.unit_net is distinct from a.unit_net)
$$;
create function portal.dealer_draft_check(p_quote uuid) returns bigint
language plpgsql security definer set search_path = '' as $$
begin
  perform portal_private.my_dealer_quote(p_quote);
  return (select coalesce(sum(portal_private.stale_lines(id)), 0) from portal.dealer_quote_revisions where quote_id = p_quote and status = 'draft');
end $$;
-- Freezes the revision. Every number in it stays as it is, whatever happens to prices or access later.
create function portal.issue_dealer_quote(p_quote uuid, p_expected_version integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare q portal.dealer_quotes := portal_private.my_dealer_quote(p_quote); v portal.dealer_quote_revisions;
begin
  select * into v from portal.dealer_quote_revisions where quote_id = q.id and status = 'draft' for update;
  if v.id is null or v.version is distinct from p_expected_version then raise sqlstate 'PT409' using message = 'This draft changed since you opened it. Review it again before issuing.'; end if;
  if q.outcome <> 'open' then raise sqlstate 'PT409' using message = 'This quote is closed.'; end if;
  if q.customer_name = '' then raise sqlstate 'PT422' using message = 'Add the customer’s name before issuing.'; end if;
  if not exists (select 1 from portal.dealer_quote_lines where revision_id = v.id) then raise sqlstate 'PT422' using message = 'Add at least one product before issuing.'; end if;
  if v.valid_until < portal_private.today() then raise sqlstate 'PT422' using message = 'The valid-until date has passed.'; end if;
  if portal_private.stale_lines(v.id) > 0 then raise sqlstate 'PT409' using message = 'An authorized price changed since this draft was saved. Save it again to see the new price, then issue it.'; end if;
  update portal.dealer_quote_revisions set status = 'superseded' where quote_id = q.id and status = 'issued';
  update portal.dealer_quote_revisions set status = 'issued', issued_at = now(), issued_name = q.name, issued_customer = q.customer_name, issued_contact = q.customer_contact where id = v.id;
  update portal.dealer_quotes set updated_at = now() where id = q.id;
  perform portal_private.audit('quote.issued', q.company_id, q.id, jsonb_build_object('number', q.number, 'revision', v.revision));
  return v.revision;
end $$;
create function portal.close_dealer_quote(p_quote uuid, p_outcome text) returns void
language plpgsql security definer set search_path = '' as $$
declare q portal.dealer_quotes := portal_private.my_dealer_quote(p_quote);
begin
  if p_outcome is null or p_outcome not in ('open', 'won', 'lost') then raise sqlstate 'PT422' using message = 'Choose won, lost or open.'; end if;
  if p_outcome = 'won' and not exists (select 1 from portal.dealer_quote_revisions where quote_id = q.id and status = 'issued') then raise sqlstate 'PT409' using message = 'Issue the quote before marking it won.'; end if;
  update portal.dealer_quotes set outcome = p_outcome, updated_at = now() where id = q.id;
  perform portal_private.audit('quote.' || p_outcome, q.company_id, q.id, jsonb_build_object('number', q.number));
end $$;

-- Everything a customer may see, and the only source of the customer page. No cost, schedule, margin or private note is
-- selected here, so none can reach a preview, a print or a PDF by mistake.
create function portal.customer_proposal(p_quote uuid, p_revision integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare q portal.dealer_quotes; r portal.dealer_quote_revisions;
begin
  perform portal_private.require_uid();
  select * into q from portal.dealer_quotes where id = p_quote;
  if q.id is null or not portal_private.is_trade(q.company_id, 'dealer') then perform portal_private.deny(); end if;
  select * into r from portal.dealer_quote_revisions where quote_id = q.id and revision = p_revision;
  if r.id is null then perform portal_private.deny(); end if;
  return jsonb_build_object('number', q.number, 'name', coalesce(r.issued_name, q.name), 'customer', coalesce(r.issued_customer, q.customer_name), 'contact', coalesce(r.issued_contact, q.customer_contact),
    'revision', r.revision, 'status', r.status, 'issued_at', r.issued_at, 'valid_until', r.valid_until, 'intro', r.intro, 'terms', r.terms,
    'lines', coalesce((select jsonb_agg(jsonb_build_object('room', l.room, 'product', l.product_id, 'spec', l.spec, 'cfg', l.cfg - 'link', 'qty', l.qty, 'price', l.unit_sell, 'note', l.note) order by l.position) from portal.dealer_quote_lines l where l.revision_id = r.id), '[]'));
end $$;

-- ---------- coordination ----------
create function portal.post_dealer_message(p_quote uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare q portal.dealer_quotes; staff boolean;
begin
  perform portal_private.require_uid();
  select * into q from portal.dealer_quotes where id = p_quote for update;
  if q.id is null or not portal_private.message_can_read(q.id) then perform portal_private.deny(); end if;
  staff := not portal_private.is_trade(q.company_id, 'dealer');
  if btrim(coalesce(p_body, '')) = '' then raise sqlstate 'PT422' using message = 'Write a message first.'; end if;
  insert into portal.dealer_quote_messages (quote_id, author_name, from_staff, body) values (q.id, portal_private.my_name(), staff, btrim(p_body));
  if q.shared_at is null then update portal.dealer_quotes set shared_at = now() where id = q.id; perform portal_private.audit('quote.shared', q.company_id, q.id, jsonb_build_object('number', q.number)); end if;
end $$;
-- What the rep sees of a shared quote: products, quantities and authorized prices. Not the customer, the selling prices or private notes.
create function portal.rep_dealer_quotes() returns table (id uuid, number bigint, company_id uuid, outcome text, shared_at timestamptz, lines bigint, unpriced bigint, waiting boolean)
language sql stable security definer set search_path = '' as $$
  select q.id, q.number, q.company_id, q.outcome, q.shared_at, count(l.id), count(l.id) filter (where l.unit_net is null),
    coalesce((select not m.from_staff from portal.dealer_quote_messages m where m.quote_id = q.id order by m.created_at desc limit 1), false)
  from portal.dealer_quotes q left join lateral (select x.id from portal.dealer_quote_revisions x where x.quote_id = q.id order by x.revision desc limit 1) r on true left join portal.dealer_quote_lines l on l.revision_id = r.id
  where q.shared_at is not null and portal_private.is_account_rep(q.company_id) group by q.id order by q.shared_at desc
$$;
create function portal.rep_dealer_quote(p_quote uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare q portal.dealer_quotes; r portal.dealer_quote_revisions;
begin
  perform portal_private.require_uid();
  select * into q from portal.dealer_quotes where id = p_quote and shared_at is not null;
  if q.id is null or not portal_private.is_account_rep(q.company_id) then perform portal_private.deny(); end if;
  select * into r from portal.dealer_quote_revisions where quote_id = q.id order by revision desc limit 1;
  return jsonb_build_object('id', q.id, 'number', q.number, 'company', q.company_id, 'outcome', q.outcome, 'revision', r.revision, 'status', r.status, 'priced_on', r.priced_on,
    'lines', coalesce((select jsonb_agg(jsonb_build_object('product_id', l.product_id, 'spec', l.spec, 'cfg', l.cfg, 'qty', l.qty, 'unit_net', l.unit_net) order by l.position) from portal.dealer_quote_lines l where l.revision_id = r.id), '[]'));
end $$;

revoke all on all functions in schema portal, portal_private from public, anon;
grant execute on function portal.is_instance(text) to anon;
grant execute on all functions in schema portal to authenticated;
grant execute on function portal_private.is_account_rep(uuid), portal_private.schedule_can_read(uuid, text), portal_private.message_can_read(uuid) to authenticated;
