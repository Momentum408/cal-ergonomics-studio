-- "Connect my email": a rep connects their own work mailbox, read-only, and emails with clients are filed under the right
-- request, project, firm or lead. Only who, when, the subject and a link are kept: never the text of an email or a file.
-- An email nobody filed, or a private one, is seen by its owner alone and is deleted after 30 days.
create table portal.mailboxes (
  user_id uuid primary key references auth.users on delete cascade,
  provider text not null check (provider in ('google', 'microsoft')),
  address text not null check (address = lower(address) and address ~ '^[^@\s]+@[^@\s]+$' and length(address) <= 254),
  connected_at timestamptz not null default now(),
  read_to timestamptz not null,          -- mail up to here has been read
  tried_at timestamptz,                  -- the last look, whatever came of it
  read_at timestamptz,                   -- the last look that worked
  problem text not null default '' check (problem in ('', 'reconnect', 'blocked', 'unreachable')),
  capped boolean not null default false  -- the last look found more mail than it reads at once
);
-- The key that opens the mailbox, already sealed by the portal server with a secret the database never has.
create table portal_private.mailbox_keys (
  user_id uuid primary key references portal.mailboxes on delete cascade,
  sealed text not null check (length(sealed) between 40 and 12000)
);
create table portal.emails (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  provider_id text not null check (length(provider_id) between 1 and 400),
  thread text not null check (length(thread) between 1 and 400),
  message_id text not null default '' check (length(message_id) <= 500), -- the same for everyone who got it
  sent boolean not null,                                                 -- the rep wrote it
  name text not null default '' check (length(name) <= 160),             -- the person outside Cal
  address text not null check (length(address) <= 254),
  subject text not null default '' check (length(subject) <= 300),
  at timestamptz not null,
  link text not null default '' check (link = '' or link ~ '^https://(mail\.google\.com|outlook\.(office|office365|live)\.com)/' and length(link) <= 1200),
  state text not null check (state in ('unfiled', 'filed', 'private')),
  request_id uuid references portal.quote_requests on delete set null,
  deal_id uuid references portal.deals on delete set null,
  account_id uuid references portal.accounts on delete set null,
  lead_id uuid,                                                          -- a lead can be reloaded, so no reference
  why text not null default '' check (length(why) <= 200),
  settled boolean not null default false,                                -- a person decided, so the rules leave it alone
  undo jsonb,                                                            -- what filing it changed elsewhere
  unique (owner_id, provider_id),
  check (state = 'filed' or num_nonnulls(request_id, deal_id, account_id, lead_id) = 0),
  check (num_nonnulls(request_id, deal_id, account_id, lead_id) <= 1)
);
create index on portal.emails (owner_id, state, at);
create index on portal.emails (owner_id, thread);
create index on portal.emails (request_id) where request_id is not null;
create index on portal.emails (deal_id) where deal_id is not null;
create index on portal.emails (account_id) where account_id is not null;
create index on portal.emails (lead_id) where lead_id is not null;
create table portal.mail_ignored (
  user_id uuid not null references auth.users on delete cascade,
  address text not null check (length(address) <= 254),
  primary key (user_id, address)
);
-- a sent email is a contact, so it appears in the history of the project or firm; taking the email away takes the line too
alter table portal.contact_log add column email_id uuid references portal.emails on delete cascade;
create index on portal.contact_log (email_id) where email_id is not null;

alter table portal.mailboxes enable row level security;
alter table portal_private.mailbox_keys enable row level security;
alter table portal.emails enable row level security;
alter table portal.mail_ignored enable row level security;
revoke all on portal.mailboxes, portal_private.mailbox_keys, portal.emails, portal.mail_ignored from public, anon, authenticated;
grant select on portal.mailboxes, portal.mail_ignored, portal.emails to authenticated;
-- an admin sees who is connected, and no email
create policy read on portal.mailboxes for select to authenticated
  using ((select portal_private.is_staff('rep')) and user_id = (select portal_private.uid()) or (select portal_private.is_staff('admin')));
create policy read on portal.mail_ignored for select to authenticated using ((select portal_private.is_staff('rep')) and user_id = (select portal_private.uid()));
-- a filed email is seen by whoever may open the record it is filed under; the inner reads follow those records' own rules
create policy read on portal.emails for select to authenticated using (
  (select portal_private.is_staff('rep')) and owner_id = (select portal_private.uid())
  or state = 'filed' and (request_id in (select portal_private.staff_requests()) or deal_id in (select d.id from portal.deals d) or account_id in (select a.id from portal.accounts a) or lead_id in (select l.id from portal.leads l)));

-- ---------- helpers ----------
create function portal_private.require_rep() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid();
begin
  if not portal_private.is_staff('rep') then perform portal_private.deny(); end if;
  return me;
end $$;
-- may this rep put an email there?
create function portal_private.mail_place(p_kind text, p_to uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case p_kind
    when 'request' then exists (select 1 from portal.opportunities o where o.request_id = p_to and (o.assigned_to is null or o.assigned_to = portal_private.uid()))
    when 'deal' then exists (select 1 from portal.deals d where d.id = p_to and (d.owner_id is null or d.owner_id = portal_private.uid()))
    when 'account' then exists (select 1 from portal.accounts a where a.id = p_to and (a.owner_id is null or a.owner_id = portal_private.uid()))
    when 'lead' then exists (select 1 from portal.leads l where l.id = p_to)
    else false end
$$;
-- Takes an email off its record, and puts back what filing it changed unless someone has changed that since.
create function portal_private.unfile_email(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare e portal.emails;
begin
  select * into e from portal.emails where id = p_id for update;
  delete from portal.contact_log where email_id = e.id;
  if e.undo ? 'replied_at' then update portal.deals set replied_at = null where id = e.deal_id and replied_at = (e.undo ->> 'replied_at')::timestamptz; end if;
  if e.undo ? 'next_on' then update portal.accounts set next_on = (e.undo ->> 'was')::date where id = e.account_id and next_on = (e.undo ->> 'next_on')::date; end if;
  update portal.emails set state = 'unfiled', request_id = null, deal_id = null, account_id = null, lead_id = null, why = '', undo = null where id = e.id;
end $$;
-- Files an email. One the rep sent counts as a reply to a project and as a check-in with a firm, once a day.
create function portal_private.file_email(p_id uuid, p_kind text, p_to uuid, p_why text) returns void
language plpgsql security definer set search_path = '' as $$
declare e portal.emails; d portal.deals; a portal.accounts; v_undo jsonb; v_day date; v_next date;
begin
  update portal.emails set state = 'filed', why = left(coalesce(p_why, ''), 200), request_id = case when p_kind = 'request' then p_to end, deal_id = case when p_kind = 'deal' then p_to end,
    account_id = case when p_kind = 'account' then p_to end, lead_id = case when p_kind = 'lead' then p_to end where id = p_id returning * into e;
  if not e.sent or p_kind not in ('deal', 'account') then return; end if;
  v_day := (e.at at time zone 'America/Los_Angeles')::date;
  if p_kind = 'deal' then
    select * into d from portal.deals where id = p_to for update;
    if d.owner_id is distinct from e.owner_id then return; end if;
    if d.replied_at is null and e.at >= d.created_at then
      update portal.deals set replied_at = e.at where id = d.id; v_undo := jsonb_build_object('replied_at', e.at);
    end if;
  else
    select * into a from portal.accounts where id = p_to for update;
    if a.owner_id is distinct from e.owner_id or a.archived_at is not null then return; end if;
    v_next := v_day + coalesce(a.every_days, (select checkin_days from portal.sales_rules));
    if e.at >= a.created_at and (a.next_on is null or v_next > a.next_on) then
      update portal.accounts set next_on = v_next where id = a.id; v_undo := jsonb_build_object('next_on', v_next, 'was', a.next_on);
    end if;
  end if;
  if v_undo is not null then update portal.emails set undo = v_undo where id = e.id; end if;
  if not exists (select 1 from portal.contact_log l where l.author_id = e.owner_id and l.email_id is not null and (l.deal_id = e.deal_id or l.account_id = e.account_id) and (l.created_at at time zone 'America/Los_Angeles')::date = v_day) then
    insert into portal.contact_log (deal_id, account_id, author_id, author_name, how, body, created_at, email_id)
      values (e.deal_id, e.account_id, e.owner_id, portal_private.my_name(), 'email', 'Emailed ' || coalesce(nullif(e.name, ''), e.address) || case when e.subject = '' then '.' else ': ' || e.subject end, e.at, e.id);
  end if;
end $$;

-- ---------- the connection ----------
create function portal.connect_mailbox(p_provider text, p_address text, p_sealed text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_rep(); old portal.mailboxes; v_address text := lower(btrim(p_address)); v_from timestamptz := now() - interval '14 days';
begin
  select * into old from portal.mailboxes where user_id = me for update;
  if old.address = v_address and old.provider = p_provider then v_from := greatest(old.read_to, v_from);
  elsif old.user_id is not null then delete from portal.emails where owner_id = me and state <> 'filed'; end if;
  insert into portal.mailboxes (user_id, provider, address, read_to) values (me, p_provider, v_address, v_from)
    on conflict (user_id) do update set provider = excluded.provider, address = excluded.address, read_to = excluded.read_to, connected_at = now(), tried_at = null, read_at = null, problem = '', capped = false;
  insert into portal_private.mailbox_keys (user_id, sealed) values (me, p_sealed) on conflict (user_id) do update set sealed = excluded.sealed;
  perform portal_private.audit('mailbox.connected', null, me, jsonb_build_object('provider', p_provider));
end $$;
-- The owner's own sealed key, at most once every p_wait seconds. Empty: not connected, or looked at just now.
create function portal.start_mail_read(p_wait integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_rep(); b portal.mailboxes;
begin
  update portal.mailboxes set tried_at = now() where user_id = me and problem <> 'reconnect' and (tried_at is null or tried_at < now() - make_interval(secs => greatest(coalesce(p_wait, 300), 15))) returning * into b;
  if b.user_id is null then return null; end if;
  return jsonb_build_object('provider', b.provider, 'address', b.address, 'read_to', b.read_to, 'connected_at', b.connected_at, 'sealed', (select sealed from portal_private.mailbox_keys where user_id = me));
end $$;
-- Microsoft hands out a new key with every use. p_connected keeps a slow read from writing over a newer connection.
create function portal.save_mailbox_key(p_connected timestamptz, p_sealed text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_rep();
begin
  update portal_private.mailbox_keys k set sealed = p_sealed from portal.mailboxes b where b.user_id = me and k.user_id = me and b.connected_at = p_connected;
end $$;
create function portal.mail_problem(p_connected timestamptz, p_problem text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_rep();
begin
  update portal.mailboxes set problem = p_problem where user_id = me and connected_at = p_connected;
end $$;
-- The key goes at once, with everything not filed. Filed emails belong to the client's record and stay.
create function portal_private.drop_mailbox(p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from portal.mailboxes where user_id = p_user;
  if not found then return false; end if;
  delete from portal.emails where owner_id = p_user and state <> 'filed';
  delete from portal.mail_ignored where user_id = p_user;
  return true;
end $$;
-- returns the sealed key one last time to its owner, so the portal can also give it back to Google
create function portal.disconnect_mailbox() returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_rep(); v text;
begin
  select sealed into v from portal_private.mailbox_keys where user_id = me;
  if portal_private.drop_mailbox(me) then perform portal_private.audit('mailbox.disconnected', null, me); end if;
  return v;
end $$;
create function portal.admin_disconnect_mailbox(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform portal_private.require_uid();
  if not portal_private.is_staff('admin') then perform portal_private.deny(); end if;
  if portal_private.drop_mailbox(p_user) then perform portal_private.audit('mailbox.disconnected', null, p_user, '{"by":"admin"}'); end if;
end $$;
create function portal_private.rep_left() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'rep' then perform portal_private.drop_mailbox(old.user_id); end if;
  return null;
end $$;
create trigger rep_left after delete on portal.staff_roles for each row execute function portal_private.rep_left();

-- ---------- what was read ----------
-- Each row: id, thread, message_id, sent, name, address, subject, at, link, private, and where it belongs: kind, to, why.
-- An email already here is only looked at again while nobody has filed it.
create function portal.save_mail(p_connected timestamptz, p_rows jsonb, p_read_to timestamptz, p_capped boolean) returns integer
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_rep(); b portal.mailboxes; r jsonb; e portal.emails; t portal.emails; n integer := 0;
begin
  select * into b from portal.mailboxes where user_id = me for update;
  if b.user_id is null or b.connected_at <> p_connected then return 0; end if; -- disconnected while it was reading
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 1000 then raise sqlstate 'PT422' using message = 'That mail could not be read.'; end if;
  for r in select x from jsonb_array_elements(p_rows) x order by (x ->> 'at')::timestamptz loop
    if exists (select 1 from portal.mail_ignored i where i.user_id = me and i.address = lower(r ->> 'address')) or (r ->> 'at')::timestamptz < now() - interval '30 days' then continue; end if;
    insert into portal.emails (owner_id, provider_id, thread, message_id, sent, name, address, subject, at, link, state)
      values (me, r ->> 'id', r ->> 'thread', left(coalesce(r ->> 'message_id', ''), 500), (r ->> 'sent')::boolean, left(coalesce(r ->> 'name', ''), 160), lower(r ->> 'address'), left(coalesce(r ->> 'subject', ''), 300), (r ->> 'at')::timestamptz, coalesce(r ->> 'link', ''),
        case when (r ->> 'private')::boolean then 'private' else 'unfiled' end)
      on conflict (owner_id, provider_id) do nothing returning * into e;
    if e.id is not null then n := n + 1; else select * into e from portal.emails where owner_id = me and provider_id = r ->> 'id'; end if;
    if e.state <> 'unfiled' or e.settled then continue; end if;
    -- the rest of a conversation follows the emails already filed
    select * into t from portal.emails where owner_id = me and thread = e.thread and state = 'filed' and num_nonnulls(request_id, deal_id, account_id, lead_id) = 1 order by settled desc, at desc limit 1;
    if t.id is not null and portal_private.mail_place(case when t.request_id is not null then 'request' when t.deal_id is not null then 'deal' when t.account_id is not null then 'account' else 'lead' end, coalesce(t.request_id, t.deal_id, t.account_id, t.lead_id)) then
      perform portal_private.file_email(e.id, case when t.request_id is not null then 'request' when t.deal_id is not null then 'deal' when t.account_id is not null then 'account' else 'lead' end, coalesce(t.request_id, t.deal_id, t.account_id, t.lead_id), 'Same conversation as an email filed here.');
    elsif r ->> 'to' is not null and portal_private.mail_place(r ->> 'kind', (r ->> 'to')::uuid) then
      perform portal_private.file_email(e.id, r ->> 'kind', (r ->> 'to')::uuid, r ->> 'why');
    end if;
  end loop;
  update portal.mailboxes set read_to = greatest(read_to, least(p_read_to, now())), read_at = now(), problem = '', capped = coalesce(p_capped, false) where user_id = me;
  delete from portal.emails where owner_id = me and state <> 'filed' and at < now() - interval '30 days';
  return n;
end $$;

-- ---------- what the rep decides ----------
-- p_do: request, deal, account or lead (with p_to), unfile, private, or ignore: gone, and nothing more from that address.
create function portal.settle_email(p_id uuid, p_do text, p_to uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_rep(); e portal.emails; o uuid;
begin
  select * into e from portal.emails where id = p_id for update;
  if e.id is null or e.owner_id <> me then perform portal_private.deny(); end if;
  if p_do is null or p_do not in ('request', 'deal', 'account', 'lead', 'unfile', 'private', 'ignore') then raise sqlstate 'PT422' using message = 'Choose where this email belongs.'; end if;
  if p_do in ('request', 'deal', 'account', 'lead') and not portal_private.mail_place(p_do, p_to) then raise sqlstate 'PT422' using message = 'Choose a record you can open yourself.'; end if;
  if e.state = 'filed' then perform portal_private.unfile_email(e.id); end if;
  if p_do = 'ignore' then
    insert into portal.mail_ignored (user_id, address) values (me, e.address) on conflict do nothing;
    delete from portal.emails where owner_id = me and address = e.address and (state <> 'filed' or id = e.id);
    return;
  end if;
  update portal.emails set settled = true, state = case when p_do = 'private' then 'private' else 'unfiled' end where id = e.id;
  if p_do in ('unfile', 'private') then return; end if;
  perform portal_private.file_email(e.id, p_do, p_to, 'You filed it here.');
  for o in select id from portal.emails where owner_id = me and thread = e.thread and state = 'unfiled' and not settled order by at loop
    perform portal_private.file_email(o, p_do, p_to, 'Same conversation as an email you filed here.');
  end loop;
end $$;
create function portal.stop_ignoring(p_address text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_rep();
begin
  delete from portal.mail_ignored where user_id = me and address = lower(p_address);
end $$;

revoke all on function portal_private.require_rep(), portal_private.mail_place(text, uuid), portal_private.unfile_email(uuid), portal_private.file_email(uuid, text, uuid, text), portal_private.drop_mailbox(uuid), portal_private.rep_left() from public, anon, authenticated;
revoke all on function portal.connect_mailbox(text, text, text), portal.start_mail_read(integer), portal.save_mailbox_key(timestamptz, text), portal.mail_problem(timestamptz, text), portal.disconnect_mailbox(), portal.admin_disconnect_mailbox(uuid),
  portal.save_mail(timestamptz, jsonb, timestamptz, boolean), portal.settle_email(uuid, text, uuid), portal.stop_ignoring(text) from public, anon;
grant execute on function portal.connect_mailbox(text, text, text), portal.start_mail_read(integer), portal.save_mailbox_key(timestamptz, text), portal.mail_problem(timestamptz, text), portal.disconnect_mailbox(), portal.admin_disconnect_mailbox(uuid),
  portal.save_mail(timestamptz, jsonb, timestamptz, boolean), portal.settle_email(uuid, text, uuid), portal.stop_ignoring(text) to authenticated;
