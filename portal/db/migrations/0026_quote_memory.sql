-- Quote memory: what Cal really quoted. Each proposal that is sent leaves a record of its prices, what the rep changed on
-- the way, and why, if the rep says so. Quotes from before this system can be brought in from a spreadsheet and are kept
-- only after a rep has checked them. Existing functions are untouched: triggers on proposals do the noting.

-- ---------- from proposals ----------
create table portal_private.first_drafts (proposal_id uuid primary key references portal.proposals on delete cascade, lines jsonb not null);
create table portal.quote_memory (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null unique references portal.proposals on delete cascade,
  request_id uuid not null references portal.quote_requests on delete cascade,
  number bigint not null,
  revision integer not null,
  sent_at timestamptz not null,
  lines jsonb not null, -- [{product, spec, title, qty, list, first, before, price, note}]: the client's estimate, the first draft, the revision before, what was sent
  lesson text not null default '' check (length(lesson) <= 1000),
  settled boolean not null default false, -- the rep wrote why, or said there is nothing to learn
  version integer not null default 1
);
create index on portal.quote_memory (request_id);
create index on portal.quote_memory (sent_at desc);

create function portal_private.priced_lines(p_proposal uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('k', portal_private.price_key(i.product_id, i.spec, i.cfg), 'price', x.unit_net) order by i.line_no), '[]') from portal.proposal_items x join portal.request_items i on i.id = x.request_item_id where x.proposal_id = p_proposal
$$;
create function portal_private.remember_quote(p_proposal uuid) returns void
language sql security definer set search_path = '' as $$
  insert into portal.quote_memory (proposal_id, request_id, number, revision, sent_at, lines)
  select p.id, p.request_id, q.number, p.revision, p.sent_at, (select coalesce(jsonb_agg(jsonb_build_object('product', i.product_id, 'spec', i.spec, 'title', i.cfg ->> 'title', 'qty', i.qty, 'list', i.unit_list, 'price', x.unit_net, 'note', x.note,
      'first', (select l -> 'price' from portal_private.first_drafts f, jsonb_array_elements(f.lines) l where f.proposal_id = p.id and l ->> 'k' = portal_private.price_key(i.product_id, i.spec, i.cfg) limit 1),
      'before', (select l -> 'price' from (select b.id from portal.proposals b where b.request_id = p.request_id and b.revision < p.revision and b.sent_at is not null order by b.revision desc limit 1) b, jsonb_array_elements(portal_private.priced_lines(b.id)) l where l ->> 'k' = portal_private.price_key(i.product_id, i.spec, i.cfg) limit 1)) order by i.line_no), '[]')
      from portal.proposal_items x join portal.request_items i on i.id = x.request_item_id where x.proposal_id = p.id)
  from portal.proposals p join portal.quote_requests q on q.id = p.request_id where p.id = p_proposal and p.sent_at is not null
  on conflict (proposal_id) do nothing
$$;
create function portal_private.note_quote() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'sent' and old.status = 'draft' then perform portal_private.remember_quote(new.id);
  elsif new.status = 'draft' and new.version > old.version then -- the rep saves over the draft: its old prices are still there at this moment
    insert into portal_private.first_drafts (proposal_id, lines) select new.id, l from (select portal_private.priced_lines(new.id) l) x where exists (select 1 from jsonb_array_elements(l) e where e -> 'price' <> 'null') on conflict do nothing;
  end if;
  return null;
end $$;
create trigger note_quote after update on portal.proposals for each row execute function portal_private.note_quote();
select portal_private.remember_quote(id) from portal.proposals where sent_at is not null; -- what was sent before today

create function portal.save_lesson(p_id uuid, p_version integer, p_lesson text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); q portal.quote_memory;
begin
  select * into q from portal.quote_memory where id = p_id for update;
  if q.id is null or not portal_private.is_staff('rep') or not exists (select 1 from portal.opportunities where request_id = q.request_id and assigned_to = me) then perform portal_private.deny(); end if;
  if q.version is distinct from p_version then raise sqlstate 'PT409' using message = 'This changed in another window. Check it and save again.'; end if;
  if length(p_lesson) > 1000 then raise sqlstate 'PT422' using message = 'Keep the lesson under 1,000 characters.'; end if;
  update portal.quote_memory set lesson = btrim(coalesce(p_lesson, '')), settled = true, version = version + 1 where id = q.id;
end $$;

-- ---------- from before this system ----------
create table portal.past_imports (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users,
  title text not null check (length(btrim(title)) between 1 and 160),
  status text not null default 'review' check (status in ('review', 'kept')),
  notices jsonb not null default '[]',
  request_key uuid not null unique,
  created_at timestamptz not null default now(),
  kept_at timestamptz,
  check ((status = 'kept') = (kept_at is not null))
);
create table portal.past_quotes (
  id uuid primary key default gen_random_uuid(),
  import_id uuid not null references portal.past_imports on delete cascade,
  owner_id uuid not null references auth.users,
  position integer not null,
  number text not null default '' check (length(number) <= 80),
  quoted_on date,
  client text not null default '' check (length(client) <= 160),
  project text not null default '' check (length(project) <= 160),
  result text not null default 'unknown' check (result in ('won', 'lost', 'open', 'unknown')),
  lines jsonb not null, -- [{text, product, spec, qty, price}]
  decision text not null default 'open' check (decision in ('open', 'keep', 'skip')),
  version integer not null default 1
);
create index on portal.past_quotes (import_id, position);
create index on portal.past_quotes (owner_id);

create function portal_private.write_past_quote(p_id uuid, p_import uuid, p_owner uuid, p_position integer, q jsonb, p_decision text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; l jsonb; kept jsonb := '[]';
begin
  if jsonb_typeof(q -> 'lines') is distinct from 'array' or jsonb_array_length(q -> 'lines') not between 1 and 300 then raise sqlstate 'PT422' using message = 'A quote needs between 1 and 300 lines.'; end if;
  if (q ->> 'quoted_on')::date > portal_private.today() then raise sqlstate 'PT422' using message = 'A past quote can’t have a date in the future.'; end if;
  for l in select * from jsonb_array_elements(q -> 'lines') loop
    if btrim(coalesce(l ->> 'text', '')) = '' then raise sqlstate 'PT422' using message = 'Every line needs a product name.'; end if;
    if (l ->> 'qty')::numeric not between 1 and 99999 or (l ->> 'qty')::numeric % 1 <> 0 then raise sqlstate 'PT422' using message = 'Quantities are whole numbers from 1 to 99,999.'; end if;
    if (l ->> 'price')::numeric not between 0 and 9999999 then raise sqlstate 'PT422' using message = 'Prices go from 0 to 9,999,999.'; end if;
    kept := kept || jsonb_build_object('text', left(btrim(l ->> 'text'), 240), 'product', nullif(left(l ->> 'product', 80), ''), 'spec', left(btrim(coalesce(l ->> 'spec', '')), 120), 'qty', (l ->> 'qty')::integer, 'price', round((l ->> 'price')::numeric, 2));
  end loop;
  if p_decision = 'keep' and exists (select 1 from jsonb_array_elements(kept) x where x -> 'price' = 'null' or x -> 'qty' = 'null') then raise sqlstate 'PT422' using message = 'Add the missing price or quantity first, or skip this quote.'; end if;
  if p_decision = 'keep' and q ->> 'quoted_on' is null then raise sqlstate 'PT422' using message = 'Add the date of the quote first, or skip it. An old price means little without its date.'; end if;
  if p_id is null then
    insert into portal.past_quotes (import_id, owner_id, position, number, quoted_on, client, project, result, lines, decision)
      values (p_import, p_owner, p_position, left(btrim(coalesce(q ->> 'number', '')), 80), (q ->> 'quoted_on')::date, left(btrim(coalesce(q ->> 'client', '')), 160), left(btrim(coalesce(q ->> 'project', '')), 160), coalesce(q ->> 'result', 'unknown'), kept, p_decision) returning id into v;
  else
    update portal.past_quotes set number = left(btrim(coalesce(q ->> 'number', '')), 80), quoted_on = (q ->> 'quoted_on')::date, client = left(btrim(coalesce(q ->> 'client', '')), 160), project = left(btrim(coalesce(q ->> 'project', '')), 160), result = coalesce(q ->> 'result', 'unknown'), lines = kept, decision = p_decision, version = version + 1 where id = p_id returning id into v;
  end if;
  return v;
exception when invalid_text_representation or check_violation or datetime_field_overflow or invalid_datetime_format or numeric_value_out_of_range then raise sqlstate 'PT422' using message = 'Check the dates, quantities and prices of this quote.';
end $$;
create function portal_private.my_import(p_import uuid) returns portal.past_imports
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); i portal.past_imports;
begin
  select * into i from portal.past_imports where id = p_import for update;
  if i.id is null or i.owner_id <> me or not portal_private.is_staff('rep') then perform portal_private.deny(); end if;
  return i;
end $$;

create function portal.start_past_import(p_key uuid, p_title text, p_notices jsonb, p_quotes jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); i portal.past_imports; q jsonb; n integer := 0;
begin
  if not portal_private.is_staff('rep') then perform portal_private.deny(); end if;
  if p_key is null then raise sqlstate 'PT422' using message = 'Open the form again to continue.'; end if;
  select * into i from portal.past_imports where request_key = p_key;
  if i.id is not null then if i.owner_id <> me then perform portal_private.deny(); end if; return i.id; end if; -- the same form sent twice
  if btrim(coalesce(p_title, '')) = '' then raise sqlstate 'PT422' using message = 'Give this list a name.'; end if;
  if jsonb_typeof(p_quotes) is distinct from 'array' or jsonb_array_length(p_quotes) not between 1 and 500 then raise sqlstate 'PT422' using message = 'Bring in between 1 and 500 quotes at a time.'; end if;
  insert into portal.past_imports (owner_id, title, notices, request_key) values (me, left(btrim(p_title), 160), coalesce(p_notices, '[]'), p_key) returning * into i;
  for q in select * from jsonb_array_elements(p_quotes) loop n := n + 1; perform portal_private.write_past_quote(null, i.id, me, n, q, 'open'); end loop;
  return i.id;
end $$;
create function portal.save_past_quote(p_id uuid, p_version integer, p_quote jsonb, p_decision text) returns void
language plpgsql security definer set search_path = '' as $$
declare q portal.past_quotes; i portal.past_imports;
begin
  select * into q from portal.past_quotes where id = p_id;
  if q.id is null then perform portal_private.require_uid(); perform portal_private.deny(); end if;
  i := portal_private.my_import(q.import_id);
  select * into q from portal.past_quotes where id = p_id for update;
  if i.status = 'kept' and p_decision is distinct from 'keep' then raise sqlstate 'PT409' using message = 'This list is already kept. Correct the quote, or remove the whole list.'; end if;
  if q.version is distinct from p_version then raise sqlstate 'PT409' using message = 'This quote changed in another window. Check it and save again.'; end if;
  if p_decision is null or p_decision not in ('open', 'keep', 'skip') then raise sqlstate 'PT422' using message = 'Choose keep or skip.'; end if;
  perform portal_private.write_past_quote(q.id, q.import_id, q.owner_id, q.position, p_quote, p_decision);
end $$;
-- p_items: {quote id: the version on the screen}
create function portal.answer_past_quotes(p_import uuid, p_items jsonb, p_decision text) returns void
language plpgsql security definer set search_path = '' as $$
declare i portal.past_imports := portal_private.my_import(p_import); q portal.past_quotes; n integer := 0;
begin
  if p_decision is null or p_decision not in ('keep', 'skip') then raise sqlstate 'PT422' using message = 'Choose keep or skip.'; end if;
  if i.status = 'kept' then raise sqlstate 'PT409' using message = 'This list is already kept. Correct a quote by opening it, or remove the whole list.'; end if;
  for q in select * from portal.past_quotes where import_id = i.id and p_items ? id::text for update loop
    if q.version::text is distinct from p_items ->> q.id::text then raise sqlstate 'PT409' using message = 'One of these quotes changed in another window. Check the list and try again.'; end if;
    perform portal_private.write_past_quote(q.id, i.id, i.owner_id, q.position, to_jsonb(q), p_decision); n := n + 1;
  end loop;
  if n = 0 then raise sqlstate 'PT422' using message = 'Select at least one quote.'; end if;
end $$;
create function portal.keep_past_import(p_import uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare i portal.past_imports := portal_private.my_import(p_import);
begin
  if i.status = 'kept' then return; end if;
  if exists (select 1 from portal.past_quotes where import_id = i.id and decision = 'open') then raise sqlstate 'PT409' using message = 'Some quotes still need an answer.'; end if;
  if not exists (select 1 from portal.past_quotes where import_id = i.id and decision = 'keep') then raise sqlstate 'PT422' using message = 'Keep at least one quote, or throw the list away.'; end if;
  delete from portal.past_quotes where import_id = i.id and decision = 'skip';
  update portal.past_imports set status = 'kept', kept_at = now() where id = i.id;
  perform portal_private.audit('past_quotes.kept', null, i.id, jsonb_build_object('quotes', (select count(*) from portal.past_quotes where import_id = i.id)));
end $$;
create function portal.remove_past_import(p_import uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare i portal.past_imports := portal_private.my_import(p_import);
begin
  if i.status = 'kept' then perform portal_private.audit('past_quotes.removed', null, i.id); end if;
  delete from portal.past_imports where id = i.id;
end $$;

alter table portal.quote_memory enable row level security; alter table portal.past_imports enable row level security; alter table portal.past_quotes enable row level security;
revoke all on portal.quote_memory, portal.past_imports, portal.past_quotes, portal_private.first_drafts from public, anon, authenticated;
grant select on portal.quote_memory, portal.past_imports, portal.past_quotes to authenticated;
create policy read on portal.quote_memory for select to authenticated using (request_id in (select portal_private.staff_requests()));
create policy read on portal.past_imports for select to authenticated using ((select portal_private.is_staff('rep')) and owner_id = (select portal_private.uid()) or (select portal_private.is_staff('executive')) and status = 'kept');
create policy read on portal.past_quotes for select to authenticated using ((select portal_private.is_staff('rep')) and owner_id = (select portal_private.uid()) or (select portal_private.is_staff('executive')) and import_id in (select i.id from portal.past_imports i where i.status = 'kept'));

revoke all on function portal_private.priced_lines(uuid), portal_private.remember_quote(uuid), portal_private.note_quote(), portal_private.write_past_quote(uuid, uuid, uuid, integer, jsonb, text), portal_private.my_import(uuid),
  portal.save_lesson(uuid, integer, text), portal.start_past_import(uuid, text, jsonb, jsonb), portal.save_past_quote(uuid, integer, jsonb, text), portal.answer_past_quotes(uuid, jsonb, text), portal.keep_past_import(uuid), portal.remove_past_import(uuid) from public, anon, authenticated;
grant execute on function portal.save_lesson(uuid, integer, text), portal.start_past_import(uuid, text, jsonb, jsonb), portal.save_past_quote(uuid, integer, jsonb, text), portal.answer_past_quotes(uuid, jsonb, text), portal.keep_past_import(uuid), portal.remove_past_import(uuid) to authenticated;
