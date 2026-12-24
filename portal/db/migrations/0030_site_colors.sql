-- The website's colour template: one choice for the whole public site, made by an admin (Artur 2026-12-24: Greg picks).
-- The templates themselves are the site's own files (tools/theme/templates.py). Product and catalogue pages stay white in all of them.
create table portal.site_look (
  one boolean primary key default true check (one),
  template text not null default 'ocean' check (template in ('ocean', 'navy', 'evergreen', 'graphite', 'linen', 'cloud')),
  by_name text not null default '',
  updated_at timestamptz
);
insert into portal.site_look default values;
alter table portal.site_look enable row level security;
revoke all on portal.site_look from public, anon, authenticated;
grant select on portal.site_look to authenticated;
create policy read on portal.site_look for select to authenticated using ((select portal_private.is_staff('admin')));

create function portal.set_site_template(p_template text) returns void
language plpgsql security definer set search_path = '' as $$
declare old text;
begin
  perform portal_private.require_uid();
  if not portal_private.is_staff('admin') then perform portal_private.deny(); end if;
  if p_template is null or p_template not in ('ocean', 'navy', 'evergreen', 'graphite', 'linen', 'cloud') then raise sqlstate 'PT422' using message = 'Choose one of the color templates.'; end if;
  select template into old from portal.site_look for update;
  if old = p_template then return; end if;
  update portal.site_look set template = p_template, by_name = portal_private.my_name(), updated_at = now() where one;
  perform portal_private.site_audit('site.colors_changed', null, jsonb_build_object('from', old, 'to', p_template));
end $$;

-- What the website shows, for anyone.
create function portal.site_template() returns text
language sql stable security definer set search_path = '' as $$ select template from portal.site_look $$;

revoke all on function portal.set_site_template(text), portal.site_template() from public, anon;
grant execute on function portal.set_site_template(text) to authenticated;
grant execute on function portal.site_template() to anon, authenticated;
