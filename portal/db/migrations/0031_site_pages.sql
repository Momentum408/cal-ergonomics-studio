-- The words and photos on the website's own pages, changed by the website editors. A row holds only what differs from the
-- site's own files, piece by piece, so an empty one is the page as it was built. Drafts are private, every published
-- version is kept, and version 0 is the page as built.
create table portal.site_pages (
  id text primary key check (id ~ '^[a-z][a-z-]{1,39}$'),
  draft jsonb not null,
  live jsonb not null default '{}',
  published integer not null default 0, -- how many versions there have been
  version integer not null default 1,
  updated_by uuid not null references auth.users,
  updated_at timestamptz not null default now()
);
create table portal.site_page_versions (
  page_id text not null references portal.site_pages,
  version integer not null,
  data jsonb not null,
  by_name text not null default '',
  at timestamptz not null default now(),
  primary key (page_id, version)
);
alter table portal.site_pages enable row level security;
alter table portal.site_page_versions enable row level security;
revoke all on portal.site_pages, portal.site_page_versions from public, anon, authenticated;
grant select on portal.site_pages, portal.site_page_versions to authenticated;
create policy read on portal.site_pages for select to authenticated using ((select portal_private.is_site_editor()));
create policy read on portal.site_page_versions for select to authenticated using ((select portal_private.is_site_editor()));

-- d: {"<piece>": {was, text} or {was, img, w, h, alt}}
create function portal_private.check_page(d jsonb) returns void
language plpgsql stable security definer set search_path = '' as $$
declare k text; v jsonb;
begin
  if jsonb_typeof(d) is distinct from 'object' or octet_length(d::text) > 300000 then raise sqlstate 'PT422' using message = 'That page could not be read. Open it again.'; end if;
  if d::text ~ '[<>]' then raise sqlstate 'PT422' using message = 'Take out the characters < and >.'; end if;
  if (select count(*) from jsonb_object_keys(d)) > 200 then raise sqlstate 'PT422' using message = 'That is too much for one page.'; end if;
  for k, v in select * from jsonb_each(d) loop
    if k !~ '^(h1|h2|h3|p|li|figcaption|span|img)-[0-9a-f]{10}-[0-9]{1,3}$' or jsonb_typeof(v) <> 'object' or jsonb_typeof(v -> 'was') is distinct from 'string' or length(v ->> 'was') > 3000 then raise sqlstate 'PT422' using message = 'That page could not be read. Open it again.'; end if;
    if k like 'img-%' then
      if exists (select 1 from jsonb_object_keys(v) x where x not in ('was', 'img', 'w', 'h', 'alt')) or jsonb_typeof(v -> 'alt') is distinct from 'string' or jsonb_typeof(v -> 'w') is distinct from 'number' or jsonb_typeof(v -> 'h') is distinct from 'number'
        or (v ->> 'w')::numeric not between 1 and 20000 or (v ->> 'h')::numeric not between 1 and 20000 or not exists (select 1 from portal_private.site_photos p where 'site-photos/' || p.id = v ->> 'img') then raise sqlstate 'PT422' using message = 'Add that photo again.'; end if;
      if btrim(v ->> 'alt') = '' or length(v ->> 'alt') > 400 then raise sqlstate 'PT422' using message = 'Describe every new photo in up to 400 letters, for people who can’t see it.'; end if;
    else
      if exists (select 1 from jsonb_object_keys(v) x where x not in ('was', 'text')) or jsonb_typeof(v -> 'text') is distinct from 'string' then raise sqlstate 'PT422' using message = 'That page could not be read. Open it again.'; end if;
      if btrim(v ->> 'text') = '' then raise sqlstate 'PT422' using message = format('A text can’t be empty: “%s”.', left(v ->> 'was', 60)); end if;
      if length(v ->> 'text') > (case when k like 'h%' then 160 else 2000 end) then raise sqlstate 'PT422' using message = format('A heading holds up to 160 letters and a text up to 2,000: “%s”.', left(v ->> 'was', 60)); end if;
    end if;
  end loop;
end $$;
create function portal_private.open_page(p_id text, p_version integer) returns portal.site_pages
language plpgsql security definer set search_path = '' as $$
declare s portal.site_pages;
begin
  perform portal_private.need_editor();
  select * into s from portal.site_pages where id = p_id for update;
  if s.id is null then perform portal_private.deny(); end if;
  if s.version is distinct from p_version then raise sqlstate 'PT409' using message = 'This page was changed in another window. Your words are kept below. Open the page again to see the newer ones.'; end if;
  return s;
end $$;
create function portal_private.show_page(s portal.site_pages, d jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
begin
  perform portal_private.check_page(d);
  insert into portal.site_page_versions (page_id, version, data, by_name) values (s.id, s.published + 1, d, coalesce((select full_name from portal.profiles where id = portal_private.uid()), ''));
  update portal.site_pages set draft = d, live = d, published = s.published + 1, version = s.version + 1, updated_by = portal_private.uid(), updated_at = now() where id = s.id;
  perform portal_private.site_audit('site.page_published', null, jsonb_build_object('page', s.id, 'version', s.published + 1));
  return s.version + 1;
end $$;

-- p_version 0: the first change to this page. Gives the new version.
create function portal.save_site_page(p_id text, p_version integer, p_data jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.need_editor(); s portal.site_pages;
begin
  perform portal_private.check_page(p_data);
  if p_version = 0 then
    if p_id is null or p_id !~ '^[a-z][a-z-]{1,39}$' or (select count(*) from portal.site_pages) >= 100 then perform portal_private.deny(); end if;
    insert into portal.site_pages (id, draft, updated_by) values (p_id, p_data, me) on conflict do nothing returning * into s;
    if s.id is null then raise sqlstate 'PT409' using message = 'This page was changed in another window. Your words are kept below. Open the page again to see the newer ones.'; end if;
    return s.version;
  end if;
  s := portal_private.open_page(p_id, p_version);
  if s.draft = p_data then return s.version; end if;
  update portal.site_pages set draft = p_data, version = version + 1, updated_by = me, updated_at = now() where id = s.id;
  return s.version + 1;
end $$;
create function portal.publish_site_page(p_id text, p_version integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare s portal.site_pages := portal_private.open_page(p_id, p_version);
begin
  if s.draft = s.live then return s.version; end if;
  return portal_private.show_page(s, s.draft);
end $$;
create function portal.restore_site_page(p_id text, p_version integer, p_to integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare s portal.site_pages := portal_private.open_page(p_id, p_version); d jsonb := case when p_to = 0 then '{}'::jsonb end;
begin
  if d is null then select data into d from portal.site_page_versions where page_id = s.id and version = p_to; end if;
  if d is null then perform portal_private.deny(); end if;
  return portal_private.show_page(s, d);
end $$;

-- What the website shows, for anyone. The words it replaced are left out.
create function portal.site_page_changes() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(p.id, (select jsonb_object_agg(e.key, e.value - 'was') from jsonb_each(p.live) e)), '{}') from portal.site_pages p where p.live <> '{}'
$$;
-- as in 0023, and the photos on the website's own pages now
create or replace function portal.site_photo(p_id text) returns text
language sql stable security definer set search_path = '' as $$
  select encode(s.data, 'base64') from portal_private.site_photos s where s.id = p_id and (portal_private.is_site_editor()
    or exists (select 1 from portal.sliders r where 'site-photos/' || s.id in (r.live ->> 'img', r.live ->> 'people'))
    or exists (select 1 from portal.site_pages g, jsonb_each(g.live) e where e.value ->> 'img' = 'site-photos/' || s.id)
    or exists (select 1 from portal.product_versions v where v.change in ('catalog', 'edit') and (v.data ->> 'img' = 'site-photos/' || s.id or v.data -> 'items' @> jsonb_build_array(jsonb_build_object('img', 'site-photos/' || s.id)))))
$$;

revoke all on function portal_private.check_page(jsonb), portal_private.open_page(text, integer), portal_private.show_page(portal.site_pages, jsonb) from public, anon, authenticated;
revoke all on function portal.save_site_page(text, integer, jsonb), portal.publish_site_page(text, integer), portal.restore_site_page(text, integer, integer), portal.site_page_changes() from public, anon;
grant execute on function portal.save_site_page(text, integer, jsonb), portal.publish_site_page(text, integer), portal.restore_site_page(text, integer, integer) to authenticated;
grant execute on function portal.site_page_changes() to anon, authenticated;
