-- Interactive photos made by the website editors: a photo of a room, an outline around each piece of furniture, and the
-- products each piece stands for. A draft changes nothing on the website until it is published, every published version
-- is kept, and a photo can be taken off or put back to an earlier version.
create table portal.sliders (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,59}$'), -- its address, which never changes
  draft jsonb not null,
  live jsonb, -- what the website shows; empty when it is not on the website
  published integer not null default 0, -- how many versions there have been
  version integer not null default 1,
  request_key uuid not null unique,
  created_by uuid not null references auth.users,
  updated_by uuid not null references auth.users,
  updated_at timestamptz not null default now()
);
create table portal.slider_versions (
  slider_id uuid not null references portal.sliders,
  version integer not null,
  data jsonb not null,
  by_name text not null default '',
  at timestamptz not null default now(),
  primary key (slider_id, version)
);
alter table portal.sliders enable row level security;
alter table portal.slider_versions enable row level security;
revoke all on portal.sliders, portal.slider_versions from public, anon, authenticated;
grant select on portal.sliders, portal.slider_versions to authenticated;
create policy read on portal.sliders for select to authenticated using ((select portal_private.is_site_editor()));
create policy read on portal.slider_versions for select to authenticated using ((select portal_private.is_site_editor()));

-- d: {title, room, alt, img, w, h, people, spots: [{label, products: [id], poly: [x, y, …]}]}
create function portal_private.check_slider(d jsonb, p_full boolean) returns void
language plpgsql stable security definer set search_path = '' as $$
declare s jsonb; n numeric; k integer; wide integer; high integer;
begin
  if jsonb_typeof(d) is distinct from 'object' or octet_length(d::text) > 200000 or exists (select 1 from jsonb_object_keys(d) x where x not in ('title', 'room', 'alt', 'img', 'w', 'h', 'people', 'spots'))
    or jsonb_typeof(d -> 'spots') is distinct from 'array' or exists (select 1 from jsonb_each(d) e where e.key in ('title', 'room', 'alt', 'img', 'people') and jsonb_typeof(e.value) <> 'string') then
    raise sqlstate 'PT422' using message = 'That photo could not be read. Open the page again.'; end if;
  if d::text ~ '[<>]' then raise sqlstate 'PT422' using message = 'Take out the characters < and >.'; end if;
  if btrim(coalesce(d ->> 'title', '')) = '' or length(d ->> 'title') > 80 then raise sqlstate 'PT422' using message = 'Give the photo a title of up to 80 letters.'; end if;
  if coalesce(d ->> 'room', '') !~ '^[a-z][a-z ]{1,29}$' then raise sqlstate 'PT422' using message = 'Choose what kind of room it is.'; end if;
  if length(coalesce(d ->> 'alt', '')) > 400 then raise sqlstate 'PT422' using message = 'Describe the photo in up to 400 letters.'; end if;
  if exists (select 1 from unnest(array[d ->> 'img', d ->> 'people']) x where x <> '' and not exists (select 1 from portal_private.site_photos p where 'site-photos/' || p.id = x)) or coalesce(d ->> 'img', '') = '' then
    raise sqlstate 'PT422' using message = 'Add the photo first.'; end if;
  if jsonb_typeof(d -> 'w') is distinct from 'number' or jsonb_typeof(d -> 'h') is distinct from 'number' or (d ->> 'w')::numeric not between 200 and 6000 or (d ->> 'h')::numeric not between 200 and 6000 then
    raise sqlstate 'PT422' using message = 'That photo is too small. Use one at least 200 pixels on each side.'; end if;
  wide := ceil((d ->> 'w')::numeric); high := ceil((d ->> 'h')::numeric);
  if jsonb_array_length(d -> 'spots') > 40 then raise sqlstate 'PT422' using message = 'A photo can hold up to 40 pieces.'; end if;
  for s in select * from jsonb_array_elements(d -> 'spots') loop
    if jsonb_typeof(s) <> 'object' or exists (select 1 from jsonb_object_keys(s) x where x not in ('label', 'products', 'poly')) or jsonb_typeof(s -> 'poly') is distinct from 'array' or jsonb_typeof(s -> 'products') is distinct from 'array' or jsonb_typeof(s -> 'label') is distinct from 'string' then
      raise sqlstate 'PT422' using message = 'One piece could not be read. Remove it and add it again.'; end if;
    if length(s ->> 'label') > 60 or p_full and btrim(s ->> 'label') = '' then raise sqlstate 'PT422' using message = 'Name every piece in up to 60 letters.'; end if;
    k := jsonb_array_length(s -> 'poly');
    if k not between 6 and 120 or k % 2 = 1 then raise sqlstate 'PT422' using message = 'An outline needs between 3 and 60 corners.'; end if;
    if exists (select 1 from jsonb_array_elements(s -> 'poly') x where jsonb_typeof(x) <> 'number') then raise sqlstate 'PT422' using message = 'One outline could not be read. Draw it again.'; end if;
    for n, k in select (v #>> '{}')::numeric, ord from jsonb_array_elements(s -> 'poly') with ordinality e(v, ord) loop
      if n < 0 or n > (case when k % 2 = 1 then wide else high end) then raise sqlstate 'PT422' using message = 'One outline runs off the photo. Draw it again.'; end if;
    end loop;
    if jsonb_array_length(s -> 'products') > 6 or p_full and jsonb_array_length(s -> 'products') = 0 then raise sqlstate 'PT422' using message = 'Choose between 1 and 6 products for every piece.'; end if;
    if exists (select 1 from jsonb_array_elements_text(s -> 'products') x where not exists (select 1 from portal.products p where p.id = x and p.status = 'live')) then raise sqlstate 'PT422' using message = format('Choose the product for “%s” again. It is not on the website.', s ->> 'label'); end if;
  end loop;
  if p_full then
    if btrim(coalesce(d ->> 'alt', '')) = '' then raise sqlstate 'PT422' using message = 'Describe the photo in a sentence, for people who can’t see it.'; end if;
    if jsonb_array_length(d -> 'spots') = 0 then raise sqlstate 'PT422' using message = 'Outline at least one piece in the photo.'; end if;
  end if;
end $$;

create function portal_private.open_slider(p_id uuid, p_version integer) returns portal.sliders
language plpgsql security definer set search_path = '' as $$
declare s portal.sliders;
begin
  perform portal_private.need_editor();
  select * into s from portal.sliders where id = p_id for update;
  if s.id is null then perform portal_private.deny(); end if;
  if s.version is distinct from p_version then raise sqlstate 'PT409' using message = 'This photo was changed in another window. Your work is kept below. Open the photo again to see the newer one.'; end if;
  return s;
end $$;
create function portal_private.show_slider(s portal.sliders, d jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
begin
  perform portal_private.check_slider(d, true);
  insert into portal.slider_versions (slider_id, version, data, by_name) values (s.id, s.published + 1, d, coalesce((select full_name from portal.profiles where id = portal_private.uid()), ''));
  update portal.sliders set draft = d, live = d, published = s.published + 1, version = s.version + 1, updated_by = portal_private.uid(), updated_at = now() where id = s.id;
  perform portal_private.site_audit('site.slider_published', null, jsonb_build_object('photo', d ->> 'title', 'version', s.published + 1));
  return s.version + 1;
end $$;

-- p_id empty: a new photo. The same form sent twice makes one.
create function portal.save_slider(p_id uuid, p_key uuid, p_version integer, p_slug text, p_data jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.need_editor(); s portal.sliders; v text := p_slug; n integer := 1;
begin
  if p_id is null then
    if p_key is null then raise sqlstate 'PT422' using message = 'Open the form again to continue.'; end if;
    select * into s from portal.sliders where request_key = p_key;
    if s.id is not null then if s.created_by <> me then perform portal_private.deny(); end if; return s.id; end if;
    perform portal_private.check_slider(p_data, false);
    if (select count(*) from portal.sliders) >= 200 then raise sqlstate 'PT409' using message = 'There is room for 200 photos. Reuse one you no longer need.'; end if;
    while exists (select 1 from portal.sliders where slug = v) loop n := n + 1; v := left(p_slug, 55) || '-' || n; end loop;
    insert into portal.sliders (slug, draft, request_key, created_by, updated_by) values (v, p_data, p_key, me, me) returning * into s;
    perform portal_private.site_audit('site.slider_added', null, jsonb_build_object('photo', p_data ->> 'title'));
    return s.id;
  end if;
  s := portal_private.open_slider(p_id, p_version);
  perform portal_private.check_slider(p_data, false);
  update portal.sliders set draft = p_data, version = version + 1, updated_by = me, updated_at = now() where id = s.id;
  return s.id;
end $$;
create function portal.publish_slider(p_id uuid, p_version integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare s portal.sliders := portal_private.open_slider(p_id, p_version);
begin return portal_private.show_slider(s, s.draft); end $$;
create function portal.hide_slider(p_id uuid, p_version integer) returns void
language plpgsql security definer set search_path = '' as $$
declare s portal.sliders := portal_private.open_slider(p_id, p_version);
begin
  if s.live is null then return; end if;
  update portal.sliders set live = null, version = version + 1, updated_by = portal_private.uid(), updated_at = now() where id = s.id;
  perform portal_private.site_audit('site.slider_hidden', null, jsonb_build_object('photo', s.live ->> 'title'));
end $$;
create function portal.restore_slider(p_id uuid, p_version integer, p_to integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare s portal.sliders := portal_private.open_slider(p_id, p_version); d jsonb;
begin
  select data into d from portal.slider_versions where slider_id = s.id and version = p_to;
  if d is null then perform portal_private.deny(); end if;
  return portal_private.show_slider(s, d);
end $$;

-- What the website shows, for anyone.
create function portal.site_sliders() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'data', live) order by slug), '[]') from portal.sliders where live is not null
$$;
-- as in 0021, and the photos on the website now
create or replace function portal.site_photo(p_id text) returns text
language sql stable security definer set search_path = '' as $$
  select encode(s.data, 'base64') from portal_private.site_photos s where s.id = p_id and (portal_private.is_site_editor()
    or exists (select 1 from portal.sliders r where 'site-photos/' || s.id in (r.live ->> 'img', r.live ->> 'people'))
    or exists (select 1 from portal.product_versions v where v.change in ('catalog', 'edit') and (v.data ->> 'img' = 'site-photos/' || s.id or v.data -> 'items' @> jsonb_build_array(jsonb_build_object('img', 'site-photos/' || s.id)))))
$$;

revoke all on function portal_private.check_slider(jsonb, boolean), portal_private.open_slider(uuid, integer), portal_private.show_slider(portal.sliders, jsonb) from public, anon, authenticated;
revoke all on function portal.save_slider(uuid, uuid, integer, text, jsonb), portal.publish_slider(uuid, integer), portal.hide_slider(uuid, integer), portal.restore_slider(uuid, integer, integer), portal.site_sliders() from public, anon;
grant execute on function portal.save_slider(uuid, uuid, integer, text, jsonb), portal.publish_slider(uuid, integer), portal.hide_slider(uuid, integer), portal.restore_slider(uuid, integer, integer) to authenticated;
grant execute on function portal.site_sliders() to anon, authenticated;
