-- The email log: one line per email conversation a rep has to deal with, and one line about each working day. A person
-- writes it. No mailbox, assistant or outside service is connected, and the text of an email is never stored.
-- A rep sees their own log. Executives see everyone's, except private entries, which they only see counted.
create table portal.email_log (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users,
  received_on date not null,
  sender text not null check (length(btrim(sender)) between 1 and 160),
  company text not null default '' check (length(company) <= 160),
  project text not null default '' check (length(project) <= 160),
  maker text not null default '' check (length(maker) <= 120),
  kind text not null check (kind in ('quote', 'sample', 'leadtime', 'order', 'service', 'product', 'project', 'meeting', 'other')),
  need text not null check (length(btrim(need)) between 1 and 1000),
  next_step text not null default '' check (length(next_step) <= 300),
  due_on date,
  priority text not null check (priority in ('high', 'normal', 'low')),
  handling text not null check (handling in ('normal', 'care', 'private')),
  status text not null default 'open' check (status in ('open', 'waiting', 'done')), -- open: Cal owes the next step
  answer text not null default '' check (length(answer) <= 1000), -- how it was answered
  request_key uuid not null unique,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  done_at timestamptz,
  check ((status = 'done') = (done_at is not null))
);
create index on portal.email_log (owner_id, status);
create table portal.email_days (
  owner_id uuid not null references auth.users,
  day date not null,
  reviewed integer not null check (reviewed between 0 and 2000),
  summary text not null check (length(btrim(summary)) between 1 and 1000),
  attention text not null default '' check (length(attention) <= 1000),
  updated_at timestamptz not null default now(),
  primary key (owner_id, day)
);
alter table portal.email_log enable row level security;
alter table portal.email_days enable row level security;
revoke all on portal.email_log, portal.email_days from public, anon, authenticated;
grant select on portal.email_log, portal.email_days to authenticated;
create policy read on portal.email_log for select to authenticated
  using (portal_private.is_staff('rep') and owner_id = portal_private.uid() or portal_private.is_staff('executive') and handling <> 'private');
create policy read on portal.email_days for select to authenticated
  using (portal_private.is_staff('rep') and owner_id = portal_private.uid() or portal_private.is_staff('executive'));

-- p_id empty: a new line. p_key makes a form sent twice one line.
create function portal.save_email(p_id uuid, p_version integer, p_key uuid, p_received date, p_sender text, p_company text, p_project text, p_maker text, p_kind text, p_need text, p_next_step text, p_due date, p_priority text, p_handling text, p_status text, p_answer text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); e portal.email_log;
begin
  if not portal_private.is_staff('rep') then perform portal_private.deny(); end if;
  if btrim(coalesce(p_sender, '')) = '' then raise sqlstate 'PT422' using message = 'Say who the email is from.'; end if;
  if btrim(coalesce(p_need, '')) = '' then raise sqlstate 'PT422' using message = 'Say what they need.'; end if;
  if p_received is null or p_received > portal_private.today() then raise sqlstate 'PT422' using message = 'Choose the day it arrived, today or earlier.'; end if;
  if p_kind is null or p_priority is null or p_handling is null or p_status is null or p_kind not in ('quote', 'sample', 'leadtime', 'order', 'service', 'product', 'project', 'meeting', 'other') or p_priority not in ('high', 'normal', 'low') or p_handling not in ('normal', 'care', 'private') or p_status not in ('open', 'waiting', 'done') then
    raise sqlstate 'PT422' using message = 'Choose a type, a priority, how to handle it and a status.'; end if;
  if p_status <> 'done' and btrim(coalesce(p_next_step, '')) = '' then raise sqlstate 'PT422' using message = 'Say what happens next.'; end if;
  if p_id is null then
    if p_key is null then raise sqlstate 'PT422' using message = 'Open the form again to continue.'; end if;
    select * into e from portal.email_log where request_key = p_key;
    if e.id is not null then
      if e.owner_id <> me then perform portal_private.deny(); end if;
      return e.id;
    end if;
    insert into portal.email_log (owner_id, received_on, sender, company, project, maker, kind, need, next_step, due_on, priority, handling, status, answer, request_key, done_at)
      values (me, p_received, btrim(p_sender), btrim(coalesce(p_company, '')), btrim(coalesce(p_project, '')), btrim(coalesce(p_maker, '')), p_kind, btrim(p_need), btrim(coalesce(p_next_step, '')), p_due, p_priority, p_handling, p_status, btrim(coalesce(p_answer, '')), p_key, case when p_status = 'done' then now() end) returning * into e;
    return e.id;
  end if;
  select * into e from portal.email_log where id = p_id for update;
  if e.id is null or e.owner_id <> me then perform portal_private.deny(); end if;
  if e.version is distinct from p_version then raise sqlstate 'PT409' using message = 'This changed in another window. Check it and save again.'; end if;
  update portal.email_log set received_on = p_received, sender = btrim(p_sender), company = btrim(coalesce(p_company, '')), project = btrim(coalesce(p_project, '')), maker = btrim(coalesce(p_maker, '')), kind = p_kind, need = btrim(p_need),
    next_step = btrim(coalesce(p_next_step, '')), due_on = p_due, priority = p_priority, handling = p_handling, status = p_status, answer = btrim(coalesce(p_answer, '')),
    done_at = case when p_status = 'done' then coalesce(done_at, now()) end, version = version + 1, updated_at = now() where id = e.id;
  return e.id;
end $$;

-- today's line, written or corrected by the rep whose day it is
create function portal.save_email_day(p_reviewed integer, p_summary text, p_attention text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid();
begin
  if not portal_private.is_staff('rep') then perform portal_private.deny(); end if;
  if p_reviewed is null or p_reviewed not between 0 and 2000 then raise sqlstate 'PT422' using message = 'Enter how many emails you went through.'; end if;
  if btrim(coalesce(p_summary, '')) = '' then raise sqlstate 'PT422' using message = 'Write a line about the day.'; end if;
  insert into portal.email_days (owner_id, day, reviewed, summary, attention) values (me, portal_private.today(), p_reviewed, btrim(p_summary), btrim(coalesce(p_attention, '')))
    on conflict (owner_id, day) do update set reviewed = excluded.reviewed, summary = excluded.summary, attention = excluded.attention, updated_at = now();
end $$;

-- numbers for the executive page; private entries are counted here and shown nowhere else
create function portal.email_counts() returns table (owner_id uuid, open bigint, waiting bigint, late bigint, high bigint, private bigint, added bigint, finished bigint)
language plpgsql stable security definer set search_path = '' as $$
declare t date := portal_private.today();
begin
  perform portal_private.require_uid();
  if not portal_private.is_staff('executive') then perform portal_private.deny(); end if;
  return query select e.owner_id, count(*) filter (where e.status = 'open'), count(*) filter (where e.status = 'waiting'), count(*) filter (where e.status <> 'done' and e.due_on < t), count(*) filter (where e.status <> 'done' and e.priority = 'high'),
    count(*) filter (where e.status <> 'done' and e.handling = 'private'), count(*) filter (where (e.created_at at time zone 'America/Los_Angeles')::date = t), count(*) filter (where (e.done_at at time zone 'America/Los_Angeles')::date = t)
    from portal.email_log e group by e.owner_id;
end $$;

revoke all on function portal.save_email(uuid, integer, uuid, date, text, text, text, text, text, text, text, date, text, text, text, text), portal.save_email_day(integer, text, text), portal.email_counts() from public, anon;
grant execute on function portal.save_email(uuid, integer, uuid, date, text, text, text, text, text, text, text, date, text, text, text, text), portal.save_email_day(integer, text, text), portal.email_counts() to authenticated;
