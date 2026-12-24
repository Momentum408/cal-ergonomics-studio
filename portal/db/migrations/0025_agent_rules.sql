-- What each planned assistant may do, written by Cal in plain words and kept as Cal's own records, with every earlier
-- version. Nothing reads these yet: no assistant or AI service is connected. What an assistant can never do is in the
-- code (server/agents.mjs), so no setting here can lift it.
create table portal.agent_rules (
  agent text primary key check (agent in ('email', 'quotes', 'leads', 'catalogs')),
  allowed boolean not null default false,
  tone text not null default 'plain' check (tone in ('plain', 'warm', 'formal')),
  instructions text not null check (length(instructions) <= 6000),
  avoid text not null default '' check (length(avoid) <= 2000),
  day_limit integer not null default 25 check (day_limit between 0 and 1000),
  version integer not null default 1,
  updated_by uuid references auth.users,
  updated_name text not null default '',
  updated_at timestamptz not null default now()
);
create table portal.agent_rule_versions (
  agent text not null references portal.agent_rules, version integer not null,
  allowed boolean not null, tone text not null, instructions text not null, avoid text not null, day_limit integer not null, by_name text not null, at timestamptz not null default now(),
  primary key (agent, version)
);
insert into portal.agent_rules (agent, instructions, avoid) values
  ('email', E'Say what the person needs in one sentence.\nPut a deadline first if they give one.\nSuggest one next step the rep can do today.', E'Never promise a price, a discount or a delivery date.\nNever mention commission.'),
  ('quotes', E'Start from what Cal quoted before for the same product and a similar quantity.\nLeave the price empty when there is no earlier quote to go by.\nSay which earlier quote each price comes from.', E'Never go below a price Cal has given before without saying so.'),
  ('leads', E'Prefer Bay Area projects that are likely to buy furniture in the next six months.\nSay in one line why a project fits what Cal represents.', E'Never write to or call anyone.'),
  ('catalogs', E'Take only what the catalog says. Leave out what it does not say.\nKeep the manufacturer’s own product and model names.', E'Never copy a price onto the website.');
insert into portal.agent_rule_versions (agent, version, allowed, tone, instructions, avoid, day_limit, by_name) select agent, version, allowed, tone, instructions, avoid, day_limit, 'Suggested to start with' from portal.agent_rules;

create function portal.save_agent_rules(p_agent text, p_version integer, p_allowed boolean, p_tone text, p_instructions text, p_avoid text, p_day_limit integer) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); a portal.agent_rules;
begin
  if not portal_private.is_staff('admin') then perform portal_private.deny(); end if;
  select * into a from portal.agent_rules where agent = p_agent for update;
  if a.agent is null then perform portal_private.deny(); end if;
  if a.version is distinct from p_version then raise sqlstate 'PT409' using message = 'Someone else changed these rules after you opened them. Check them and save again.'; end if;
  if btrim(coalesce(p_instructions, '')) = '' then raise sqlstate 'PT422' using message = 'Write at least one instruction.'; end if;
  if length(p_instructions) > 6000 or length(p_avoid) > 2000 then raise sqlstate 'PT422' using message = 'That is too long. Keep the rules short enough to read in a minute.'; end if;
  if p_allowed is null or p_tone is null or p_tone not in ('plain', 'warm', 'formal') then raise sqlstate 'PT422' using message = 'Choose a tone, and whether it may work.'; end if;
  if p_day_limit is null or p_day_limit not between 0 and 1000 then raise sqlstate 'PT422' using message = 'Enter a daily limit from 0 to 1,000.'; end if;
  if (a.allowed, a.tone, a.instructions, a.avoid, a.day_limit) is not distinct from (p_allowed, p_tone, btrim(p_instructions), btrim(coalesce(p_avoid, '')), p_day_limit) then return; end if;
  update portal.agent_rules set allowed = p_allowed, tone = p_tone, instructions = btrim(p_instructions), avoid = btrim(coalesce(p_avoid, '')), day_limit = p_day_limit, version = version + 1, updated_by = me, updated_name = portal_private.my_name(), updated_at = now() where agent = p_agent returning * into a;
  insert into portal.agent_rule_versions (agent, version, allowed, tone, instructions, avoid, day_limit, by_name) values (a.agent, a.version, a.allowed, a.tone, a.instructions, a.avoid, a.day_limit, a.updated_name);
  perform portal_private.audit('agent.changed', null, null, jsonb_build_object('agent', a.agent, 'version', a.version, 'allowed', a.allowed));
end $$;

alter table portal.agent_rules enable row level security; alter table portal.agent_rule_versions enable row level security;
revoke all on portal.agent_rules, portal.agent_rule_versions from public, anon, authenticated;
grant select on portal.agent_rules, portal.agent_rule_versions to authenticated;
create policy read on portal.agent_rules for select to authenticated using ((select portal_private.is_staff('admin')));
create policy read on portal.agent_rule_versions for select to authenticated using ((select portal_private.is_staff('admin')));
revoke all on function portal.save_agent_rules(text, integer, boolean, text, text, text, integer) from public, anon;
grant execute on function portal.save_agent_rules(text, integer, boolean, text, text, text, integer) to authenticated;
