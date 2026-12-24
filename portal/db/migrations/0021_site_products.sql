-- The website's product record, so Cal's staff can change the catalogues themselves. A product keeps one permanent id and
-- every version it has ever had. A manufacturer's catalog is uploaded as a draft: nothing on the website changes until a
-- website editor has answered every product in it and published. A whole catalog can be undone in one step.
-- Products are retired, never deleted. Prices have no place in this record and are refused.
create table portal.site_editors (
  user_id uuid primary key references auth.users,
  granted_by uuid references auth.users,
  created_at timestamptz not null default now()
);
-- a website editor is always someone who already works here
create function portal_private.is_site_editor() returns boolean
language sql stable security definer set search_path = '' as $$
  select portal_private.is_staff('rep', 'executive', 'admin') and exists (select 1 from portal.site_editors e where e.user_id = portal_private.uid())
$$;

create table portal.products (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,79}$'),
  data jsonb not null, -- the public facts, in the shape the website's catalogue uses; "items" are models added here
  status text not null default 'live' check (status in ('live', 'retired')),
  edited boolean not null default false, -- false: still exactly what the website's own files say
  version integer not null default 1,
  updated_at timestamptz not null default now()
);
create table portal.catalog_uploads (
  id uuid primary key default gen_random_uuid(),
  maker_slug text not null,
  maker text not null,
  title text not null check (length(btrim(title)) between 1 and 160),
  complete boolean not null, -- the maker's whole range, so a product it leaves out is worth asking about
  status text not null default 'review' check (status in ('review', 'published', 'undone', 'discarded')),
  notices jsonb not null default '[]',
  file_name text not null default '' check (length(file_name) <= 200),
  request_key uuid not null unique,
  created_by uuid not null references auth.users,
  created_at timestamptz not null default now(),
  closed_by uuid references auth.users,
  closed_at timestamptz
);
create table portal.product_versions (
  product_id text not null references portal.products,
  version integer not null,
  data jsonb not null,
  status text not null,
  edited boolean not null,
  change text not null check (change in ('import', 'catalog', 'edit', 'undo')),
  source text not null default '', -- the catalog and page a change came from
  upload_id uuid references portal.catalog_uploads,
  by_id uuid references auth.users,
  by_name text not null default '',
  at timestamptz not null default now(),
  primary key (product_id, version)
);
create index on portal.product_versions (upload_id) where upload_id is not null;
create table portal.catalog_items (
  id uuid primary key default gen_random_uuid(),
  upload_id uuid not null references portal.catalog_uploads on delete cascade,
  position integer not null,
  found jsonb not null, -- what the catalog says, as read or typed
  pages text not null default '' check (length(pages) <= 60),
  match text not null check (match in ('new', 'changed', 'same', 'check', 'missing')),
  product_id text, -- the record it belongs to; for a new product, the permanent id it will get
  base_version integer,
  fields jsonb not null default '{}', -- only what would change
  decision text not null default 'open' check (decision in ('open', 'approve', 'skip', 'retire')),
  version integer not null default 1
);
create index on portal.catalog_items (upload_id, position);
create table portal_private.catalog_files (
  upload_id uuid primary key references portal.catalog_uploads on delete cascade,
  type text not null,
  data bytea not null check (octet_length(data) <= 10485760)
);
create table portal_private.site_photos (
  id text primary key check (id ~ '^[0-9a-f]{64}\.(webp|jpg|png)$'), -- the picture's own fingerprint, so the same photo is kept once
  data bytea not null check (octet_length(data) <= 2097152),
  added_by uuid references auth.users,
  added_at timestamptz not null default now()
);

alter table portal.site_editors enable row level security;
alter table portal.products enable row level security;
alter table portal.product_versions enable row level security;
alter table portal.catalog_uploads enable row level security;
alter table portal.catalog_items enable row level security;
revoke all on portal.site_editors, portal.products, portal.product_versions, portal.catalog_uploads, portal.catalog_items, portal_private.catalog_files, portal_private.site_photos from public, anon, authenticated;
grant select on portal.site_editors, portal.products, portal.product_versions, portal.catalog_uploads, portal.catalog_items to authenticated;
create policy read on portal.site_editors for select to authenticated using (user_id = (select portal_private.uid()) or (select portal_private.is_staff('admin')));
create policy read on portal.products for select to authenticated using ((select portal_private.is_site_editor()));
create policy read on portal.product_versions for select to authenticated using ((select portal_private.is_site_editor()));
create policy read on portal.catalog_uploads for select to authenticated using ((select portal_private.is_site_editor()));
create policy read on portal.catalog_items for select to authenticated using ((select portal_private.is_site_editor()));

create function portal_private.need_editor() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid();
begin
  if not portal_private.is_site_editor() then perform portal_private.deny(); end if;
  return me;
end $$;
create function portal_private.site_audit(p_action text, p_upload uuid, p_detail jsonb) returns void
language sql security definer set search_path = '' as $$ select portal_private.audit(p_action, null, p_upload, p_detail) $$;

create function portal.set_site_editor(p_user uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid();
begin
  if not portal_private.is_staff('admin') then perform portal_private.deny(); end if;
  if p_user = me then raise sqlstate 'PT409' using message = 'You cannot change your own access. Ask another admin.'; end if;
  if coalesce(p_on, false) then
    if not exists (select 1 from portal.staff_roles r where r.user_id = p_user) then raise sqlstate 'PT409' using message = 'Only someone on the Cal Ergonomics team can edit the website. Give them a staff role first.'; end if;
    insert into portal.site_editors (user_id, granted_by) values (p_user, me) on conflict do nothing;
    if found then perform portal_private.audit('site.editor_added', null, p_user); end if;
  else
    delete from portal.site_editors where user_id = p_user;
    if found then perform portal_private.audit('site.editor_removed', null, p_user); end if;
  end if;
end $$;

-- Checks what would change on a public page. Text is plain text: it reaches many pages and scripts.
create function portal_private.check_fields(f jsonb, p_new boolean) returns void
language plpgsql stable security definer set search_path = '' as $$
declare k text; v jsonb; i jsonb; most integer;
begin
  if jsonb_typeof(f) is distinct from 'object' then raise sqlstate 'PT422' using message = 'That could not be read. Open the page again.'; end if;
  for k, v in select * from jsonb_each(f) loop
    if k in ('w', 'h') then
      if jsonb_typeof(v) <> 'number' or (v #>> '{}')::numeric not between 0 and 20000 then raise sqlstate 'PT422' using message = 'That photo could not be read.'; end if;
      continue;
    elsif k = 'items' then
      if jsonb_typeof(v) <> 'array' or jsonb_array_length(v) > 300 then raise sqlstate 'PT422' using message = 'A product can hold up to 300 models.'; end if;
      for i in select * from jsonb_array_elements(v) loop
        if jsonb_typeof(i) <> 'object' or exists (select 1 from jsonb_object_keys(i) x where x not in ('name', 'size', 'text', 'url', 'img', 'w', 'h')) then raise sqlstate 'PT422' using message = 'A model holds a name, size, description, link and photo, and nothing else.'; end if;
        if btrim(coalesce(i ->> 'name', '')) = '' or length(i ->> 'name') > 120 or length(coalesce(i ->> 'size', '')) > 200 or length(coalesce(i ->> 'text', '')) > 600 then raise sqlstate 'PT422' using message = 'Every model needs a name of up to 120 letters, a size of up to 200 and a description of up to 600.'; end if;
        perform portal_private.check_fields(i - 'name' - 'size' - 'text', false);
      end loop;
      continue;
    end if;
    most := case k when 'name' then 120 when 'cat' then 80 when 'summary' then 1200 when 'choose' then 600 when 'need' then 400 when 'source' then 500 when 'url' then 500 when 'img' then 120 when 'kind' then 10 end;
    if most is null then raise sqlstate 'PT422' using message = 'Only names, types, descriptions, models, links and photos can be changed here. Prices are never part of the website.'; end if;
    if jsonb_typeof(v) <> 'string' or length(v #>> '{}') > most then raise sqlstate 'PT422' using message = format('One of the texts is too long. The limit there is %s letters.', most); end if;
    if k = 'name' and btrim(v #>> '{}') = '' then raise sqlstate 'PT422' using message = 'Give the product a name.'; end if;
    if k = 'cat' and not exists (select 1 from portal.products p where p.data ->> 'cat' = v #>> '{}') then raise sqlstate 'PT422' using message = 'Choose one of the website’s own product types.'; end if;
    if k in ('source', 'url') and v #>> '{}' <> '' and v #>> '{}' !~ '^https://[^\s"<>\\]+$' then raise sqlstate 'PT422' using message = 'A link must start with https://'; end if;
    if k = 'img' and v #>> '{}' <> '' and not exists (select 1 from portal_private.site_photos s where 'site-photos/' || s.id = v #>> '{}') then raise sqlstate 'PT422' using message = 'Add that photo again.'; end if;
    if k = 'kind' and v #>> '{}' not in ('', 'photo', 'cutout') then raise sqlstate 'PT422' using message = 'That photo could not be read.'; end if;
  end loop;
  if f::text ~ '[<>]' or coalesce(f ->> 'name', '') ~ '["\\]' or exists (select 1 from jsonb_array_elements(coalesce(f -> 'items', '[]')) x where x ->> 'name' ~ '["\\]') then
    raise sqlstate 'PT422' using message = 'Take out the characters < and >, and straight quotes in names.'; end if;
  if p_new and (btrim(coalesce(f ->> 'name', '')) = '' or coalesce(f ->> 'cat', '') = '') then raise sqlstate 'PT422' using message = 'A new product needs a name and a type.'; end if;
end $$;

-- Lays a change over what is there. A model is known by its name; one the change leaves out stays.
create function portal_private.lay_over(d jsonb, f jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare base jsonb := d || (f - 'items'); items jsonb := coalesce(d -> 'items', '[]'); i jsonb; n integer;
begin
  for i in select * from jsonb_array_elements(coalesce(f -> 'items', '[]')) loop
    select ord - 1 into n from jsonb_array_elements(items) with ordinality x(v, ord) where lower(v ->> 'name') = lower(i ->> 'name') limit 1;
    if n is null then items := items || jsonb_build_array(i); else items := jsonb_set(items, array[n::text], (items -> n) || i); end if;
  end loop;
  return case when jsonb_array_length(items) > 0 then base || jsonb_build_object('items', items) else base end;
end $$;
create function portal_private.write_product(p portal.products, p_change text, p_source text, p_upload uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into portal.products (id, data, status, edited, version) values (p.id, p.data, p.status, p.edited, p.version)
    on conflict (id) do update set data = excluded.data, status = excluded.status, edited = excluded.edited, version = excluded.version, updated_at = now();
  insert into portal.product_versions (product_id, version, data, status, edited, change, source, upload_id, by_id, by_name)
    values (p.id, p.version, p.data, p.status, p.edited, p_change, left(coalesce(p_source, ''), 300), p_upload, portal_private.uid(), coalesce((select full_name from portal.profiles where id = portal_private.uid()), ''));
end $$;

-- ---------- a catalog as a draft ----------
create function portal_private.keep_item(p_upload uuid, p_position integer, i jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; m text := i ->> 'match'; pid text := i ->> 'product_id'; ver integer; f jsonb := coalesce(i -> 'fields', '{}');
begin
  select version into ver from portal.products p join portal.catalog_uploads u on u.id = p_upload and p.data ->> 'makerSlug' = u.maker_slug where p.id = pid;
  if m is null or m not in ('new', 'changed', 'same', 'check', 'missing') or m in ('changed', 'same', 'missing') and ver is null then raise sqlstate 'PT422' using message = 'Choose which product this is.'; end if;
  if m = 'new' and (pid is null or pid !~ '^[a-z0-9][a-z0-9-]{1,79}$' or exists (select 1 from portal.products where id = pid)) then raise sqlstate 'PT409' using message = 'A product with that name is already in the record. Choose it from the list instead.'; end if;
  if octet_length((i -> 'found')::text) > 400000 then raise sqlstate 'PT422' using message = 'One product in this file is too large to read.'; end if;
  if m in ('new', 'changed') then perform portal_private.check_fields(f, false); else f := '{}'; end if;
  insert into portal.catalog_items (upload_id, position, found, pages, match, product_id, base_version, fields, decision)
    values (p_upload, p_position, coalesce(i -> 'found', '{}'), left(coalesce(i ->> 'pages', ''), 60), m, case when m <> 'check' then pid end, ver, f, case when m = 'same' then 'skip' else 'open' end) returning id into v;
  return v;
end $$;
create function portal.start_catalog(p_key uuid, p_maker text, p_title text, p_complete boolean, p_file_name text, p_file_type text, p_file text, p_items jsonb, p_notices jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.need_editor(); u portal.catalog_uploads; bytes bytea; i jsonb; n integer := 0; who text;
begin
  if p_key is null then raise sqlstate 'PT422' using message = 'Open the form again to continue.'; end if;
  select * into u from portal.catalog_uploads where request_key = p_key;
  if u.id is not null then
    if u.created_by <> me then perform portal_private.deny(); end if;
    return u.id;
  end if;
  if not exists (select 1 from portal.products) then raise sqlstate 'PT409' using message = 'The product record is still empty. Ask whoever runs the portal to load the website’s products first.'; end if;
  select data ->> 'maker' into who from portal.products where data ->> 'makerSlug' = p_maker limit 1;
  if who is null then raise sqlstate 'PT422' using message = 'Choose the manufacturer. Only lines Cal represents can be added.'; end if;
  if btrim(coalesce(p_title, '')) = '' or length(p_title) > 160 then raise sqlstate 'PT422' using message = 'Name the catalog in up to 160 letters.'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 400 then raise sqlstate 'PT422' using message = 'A catalog can hold up to 400 products. Split it and upload the parts.'; end if;
  insert into portal.catalog_uploads (maker_slug, maker, title, complete, file_name, notices, request_key, created_by)
    values (p_maker, who, btrim(p_title), coalesce(p_complete, false), left(coalesce(p_file_name, ''), 200), case when jsonb_typeof(p_notices) = 'array' and octet_length(p_notices::text) < 20000 then p_notices else '[]' end, p_key, me) returning * into u;
  if coalesce(p_file, '') <> '' then
    if p_file_type not in ('application/pdf', 'text/csv', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') then raise sqlstate 'PT422' using message = 'Upload a PDF, an Excel file (.xlsx) or a CSV file.'; end if;
    bytes := decode(p_file, 'base64');
    if octet_length(bytes) > 10485760 then raise sqlstate 'PT422' using message = 'That file is over 10 MB.'; end if;
    if (select coalesce(sum(octet_length(data)), 0) from portal_private.catalog_files) + octet_length(bytes) > 157286400 then raise sqlstate 'PT409' using message = 'The space for catalog files is full. Discard a catalog you no longer need, then try again.'; end if;
    insert into portal_private.catalog_files (upload_id, type, data) values (u.id, p_file_type, bytes);
  end if;
  for i in select * from jsonb_array_elements(p_items) loop n := n + 1; perform portal_private.keep_item(u.id, n, i); end loop;
  perform portal_private.site_audit('site.catalog_added', u.id, jsonb_build_object('maker', who, 'title', u.title, 'products', n));
  return u.id;
end $$;

create function portal_private.open_catalog(p_upload uuid) returns portal.catalog_uploads
language plpgsql security definer set search_path = '' as $$
declare u portal.catalog_uploads;
begin
  perform portal_private.need_editor();
  select * into u from portal.catalog_uploads where id = p_upload for update;
  if u.id is null then perform portal_private.deny(); end if;
  if u.status <> 'review' then raise sqlstate 'PT409' using message = 'This catalog is no longer open for changes.'; end if;
  return u;
end $$;
-- p_id empty: a product typed in by hand while reading the catalog.
create function portal.save_catalog_item(p_upload uuid, p_id uuid, p_version integer, p_item jsonb, p_decision text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare u portal.catalog_uploads := portal_private.open_catalog(p_upload); o portal.catalog_items; v uuid; m text;
begin
  if p_id is not null then
    select * into o from portal.catalog_items where id = p_id and upload_id = p_upload for update;
    if o.id is null then perform portal_private.deny(); end if;
    if o.version is distinct from p_version then raise sqlstate 'PT409' using message = 'This changed in another window. Check it and answer again.'; end if;
    delete from portal.catalog_items where id = o.id;
  elsif (select count(*) from portal.catalog_items where upload_id = p_upload) >= 400 then raise sqlstate 'PT422' using message = 'A catalog can hold up to 400 products.'; end if;
  v := portal_private.keep_item(p_upload, coalesce(o.position, (select coalesce(max(position), 0) + 1 from portal.catalog_items where upload_id = p_upload)), p_item || case when o.id is null then '{}' else jsonb_build_object('found', coalesce(p_item -> 'found', o.found)) end);
  select match into m from portal.catalog_items where id = v;
  if p_decision is null or p_decision not in ('open', 'approve', 'skip', 'retire') or p_decision = 'approve' and m not in ('new', 'changed') or p_decision = 'retire' and m <> 'missing' then raise sqlstate 'PT422' using message = 'Choose which product this is before you approve it.'; end if;
  if m = 'new' and p_decision = 'approve' then
    perform portal_private.check_fields((select fields from portal.catalog_items where id = v), true);
    if exists (select 1 from portal.catalog_items x join portal.catalog_items y on y.id = v where x.upload_id = p_upload and x.id <> v and x.product_id = y.product_id and x.decision = 'approve') then raise sqlstate 'PT409' using message = 'Another product in this catalog already has that name.'; end if;
  end if;
  if m = 'same' and p_decision = 'open' then p_decision := 'skip'; end if;
  update portal.catalog_items set decision = p_decision, id = coalesce(o.id, v), version = coalesce(o.version, 0) + 1 where id = v;
  return coalesce(o.id, v);
end $$;
-- the same answer for many products at once: {"<item id>": <version>, …}
create function portal.answer_catalog_items(p_upload uuid, p_items jsonb, p_decision text) returns integer
language plpgsql security definer set search_path = '' as $$
declare u portal.catalog_uploads := portal_private.open_catalog(p_upload); n integer;
begin
  if p_decision is null or p_decision not in ('open', 'approve', 'skip', 'retire') then raise sqlstate 'PT422' using message = 'Choose an answer.'; end if;
  if jsonb_typeof(p_items) is distinct from 'object' then raise sqlstate 'PT422' using message = 'Choose at least one product.'; end if;
  perform 1 from portal.catalog_items c where c.upload_id = p_upload and p_items ? c.id::text for update;
  if exists (select 1 from portal.catalog_items c where c.upload_id = p_upload and p_items ? c.id::text and (p_items ->> c.id::text) is distinct from c.version::text) then raise sqlstate 'PT409' using message = 'Something here changed in another window. Check it and answer again.'; end if;
  if exists (select 1 from portal.catalog_items c where c.upload_id = p_upload and p_items ? c.id::text and (p_decision = 'approve' and (c.match not in ('new', 'changed') or c.match = 'new' and coalesce(c.fields ->> 'cat', '') = '') or p_decision = 'retire' and c.match <> 'missing')) then
    raise sqlstate 'PT422' using message = 'One of these still needs a type, or needs you to say which product it is. Open it first.'; end if;
  if p_decision = 'approve' and exists (select 1 from portal.catalog_items c where c.upload_id = p_upload and c.match = 'new' and (c.decision = 'approve' or p_items ? c.id::text) group by c.product_id having count(*) > 1) then raise sqlstate 'PT409' using message = 'Two new products in this catalog have the same name. Rename or skip one.'; end if;
  update portal.catalog_items c set decision = p_decision, version = version + 1 where c.upload_id = p_upload and p_items ? c.id::text and c.match <> 'same';
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------- publishing, and taking it back ----------
create function portal.publish_catalog(p_upload uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare u portal.catalog_uploads := portal_private.open_catalog(p_upload); c portal.catalog_items; p portal.products; n integer := 0; waiting integer;
begin
  select count(*) into waiting from portal.catalog_items where upload_id = u.id and decision = 'open';
  if waiting > 0 then raise sqlstate 'PT422' using message = format('%s still %s an answer.', case when waiting = 1 then '1 product' else waiting || ' products' end, case when waiting = 1 then 'needs' else 'need' end); end if;
  for c in select * from portal.catalog_items where upload_id = u.id and decision in ('approve', 'retire') order by product_id for update loop
    select * into p from portal.products where id = c.product_id for update;
    if p.version is distinct from c.base_version then raise sqlstate 'PT409' using message = format('%s changed after you checked it. Open it here again and approve it once more.', coalesce(p.data ->> 'name', c.fields ->> 'name')); end if;
    if c.match = 'new' then
      perform portal_private.check_fields(c.fields, true);
      p.id := c.product_id; p.version := 0; p.status := 'live';
      p.data := portal_private.lay_over(jsonb_build_object('id', c.product_id, 'maker', u.maker, 'makerSlug', u.maker_slug, 'spaces', '[]'::jsonb, 'img', '', 'w', 0, 'h', 0, 'kind', '', 'models', 0, 'modelNames', '[]'::jsonb, 'mi', '[]'::jsonb,
        'need', '', 'choose', '', 'tradeoff', '', 'summary', '', 'docs', '[]'::jsonb, 'certs', '[]'::jsonb, 'cad', false, 'revit', false, 'price', false, 'source', ''), c.fields);
    elsif c.decision = 'retire' then p.status := 'retired';
    else
      perform portal_private.check_fields(c.fields, false);
      p.data := portal_private.lay_over(p.data, c.fields); p.status := 'live';
    end if;
    p.version := p.version + 1; p.edited := true;
    perform portal_private.write_product(p, 'catalog', u.title || case when c.pages <> '' then ', page ' || c.pages else '' end, u.id);
    n := n + 1;
  end loop;
  if n = 0 then raise sqlstate 'PT422' using message = 'Nothing is approved yet, so there is nothing to publish.'; end if;
  update portal.catalog_uploads set status = 'published', closed_by = portal_private.uid(), closed_at = now() where id = u.id;
  perform portal_private.site_audit('site.catalog_published', u.id, jsonb_build_object('maker', u.maker, 'title', u.title, 'products', n));
  return n;
end $$;
create function portal_private.back_to(p portal.products, p_to integer, p_source text, p_upload uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare o portal.product_versions;
begin
  select * into o from portal.product_versions where product_id = p.id and version = p_to;
  if o.product_id is null then -- it did not exist before: it leaves the website, and its id and history stay
    p.status := 'retired'; p.edited := true;
  else p.data := o.data; p.status := o.status; p.edited := o.edited; end if;
  p.version := p.version + 1;
  perform portal_private.write_product(p, 'undo', p_source, p_upload);
end $$;
create function portal.undo_catalog(p_upload uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare u portal.catalog_uploads; r record; p portal.products; n integer := 0;
begin
  perform portal_private.need_editor();
  select * into u from portal.catalog_uploads where id = p_upload for update;
  if u.id is null then perform portal_private.deny(); end if;
  if u.status = 'undone' then return 0; end if;
  if u.status <> 'published' then raise sqlstate 'PT409' using message = 'This catalog has not been published.'; end if;
  for r in select product_id, version from portal.product_versions where upload_id = u.id and change = 'catalog' order by product_id loop
    select * into p from portal.products where id = r.product_id for update;
    -- a later change that was itself taken back leaves the product as this catalog published it
    if p.version <> r.version and not exists (select 1 from portal.product_versions v where v.product_id = p.id and v.version = r.version and v.data = p.data and v.status = p.status) then raise sqlstate 'PT409' using message = format('%s was changed again after this catalog. Take that change back first, on the product’s own page.', p.data ->> 'name'); end if;
    perform portal_private.back_to(p, r.version - 1, 'Took back ' || u.title, u.id);
    n := n + 1;
  end loop;
  update portal.catalog_uploads set status = 'undone', closed_by = portal_private.uid(), closed_at = now() where id = u.id;
  perform portal_private.site_audit('site.catalog_undone', u.id, jsonb_build_object('maker', u.maker, 'title', u.title, 'products', n));
  return n;
end $$;
create function portal.discard_catalog(p_upload uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u portal.catalog_uploads := portal_private.open_catalog(p_upload);
begin
  delete from portal_private.catalog_files where upload_id = u.id;
  update portal.catalog_uploads set status = 'discarded', closed_by = portal_private.uid(), closed_at = now() where id = u.id;
  perform portal_private.site_audit('site.catalog_discarded', u.id, jsonb_build_object('maker', u.maker, 'title', u.title));
end $$;

-- ---------- one product ----------
create function portal.save_product(p_id text, p_version integer, p_fields jsonb, p_status text) returns integer
language plpgsql security definer set search_path = '' as $$
declare p portal.products; b jsonb;
begin
  perform portal_private.need_editor();
  select * into p from portal.products where id = p_id for update;
  if p.id is null then perform portal_private.deny(); end if;
  if p.version is distinct from p_version then raise sqlstate 'PT409' using message = 'This product changed in another window. Check it and save again.'; end if;
  if p_status is null or p_status not in ('live', 'retired') then raise sqlstate 'PT422' using message = 'Choose whether the product is on the website.'; end if;
  perform portal_private.check_fields(coalesce(p_fields, '{}'), false);
  b := portal_private.lay_over(p.data, coalesce(p_fields, '{}'));
  if b = p.data and p.status = p_status then return p.version; end if;
  p.data := b; p.status := p_status; p.version := p.version + 1; p.edited := true;
  perform portal_private.write_product(p, 'edit', '', null);
  perform portal_private.site_audit('site.product_changed', null, jsonb_build_object('product', p.id, 'version', p.version, 'status', p.status));
  return p.version;
end $$;
create function portal.restore_product(p_id text, p_version integer, p_to integer) returns void
language plpgsql security definer set search_path = '' as $$
declare p portal.products;
begin
  perform portal_private.need_editor();
  select * into p from portal.products where id = p_id for update;
  if p.id is null or not exists (select 1 from portal.product_versions where product_id = p_id and version = p_to) then perform portal_private.deny(); end if;
  if p.version is distinct from p_version then raise sqlstate 'PT409' using message = 'This product changed in another window. Check it and try again.'; end if;
  if p_to = p.version then return; end if;
  perform portal_private.back_to(p, p_to, 'Back to version ' || p_to, null);
  perform portal_private.site_audit('site.product_restored', null, jsonb_build_object('product', p.id, 'to', p_to));
end $$;

-- ---------- photos and files ----------
create function portal.add_site_photo(p_data text, p_ext text) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.need_editor(); b bytea := decode(p_data, 'base64'); v text;
begin
  if octet_length(b) not between 100 and 2097152 or not (case p_ext when 'jpg' then substr(b, 1, 3) = '\xffd8ff' when 'png' then substr(b, 1, 8) = '\x89504e470d0a1a0a' when 'webp' then substr(b, 1, 4) = '\x52494646' and substr(b, 9, 4) = '\x57454250' else false end) then
    raise sqlstate 'PT422' using message = 'Use a JPG, PNG or WebP photo under 2 MB.'; end if;
  if (select coalesce(sum(octet_length(data)), 0) from portal_private.site_photos) > 157286400 then raise sqlstate 'PT409' using message = 'The space for photos on this test copy is full.'; end if;
  v := encode(sha256(b), 'hex') || '.' || p_ext;
  insert into portal_private.site_photos (id, data, added_by) values (v, b, me) on conflict do nothing;
  return v;
end $$;
-- Anyone may see a photo once a product that has been published uses it. Until then only website editors can.
create function portal.site_photo(p_id text) returns text
language sql stable security definer set search_path = '' as $$
  select encode(s.data, 'base64') from portal_private.site_photos s where s.id = p_id and (portal_private.is_site_editor()
    or exists (select 1 from portal.product_versions v where v.change in ('catalog', 'edit') and (v.data ->> 'img' = 'site-photos/' || s.id or v.data -> 'items' @> jsonb_build_array(jsonb_build_object('img', 'site-photos/' || s.id)))))
$$;
create function portal.catalog_file(p_upload uuid) returns table (type text, data text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform portal_private.need_editor();
  return query select f.type, encode(f.data, 'base64') from portal_private.catalog_files f where f.upload_id = p_upload;
end $$;

-- What the website shows differently from its own files: public facts only, for anyone. "was" keeps earlier names, so a
-- proposal sent before a rename still reads as it was sent. A product that was taken off keeps only what a saved board
-- needs to name it, so words published by mistake are gone from the public side too.
create function portal.site_changes() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'status', p.status, 'data', case when p.status = 'retired' then
      (select jsonb_object_agg(k, v) from jsonb_each(p.data) e(k, v) where k in ('id', 'name', 'maker', 'makerSlug', 'cat', 'img', 'w', 'h', 'kind')) else p.data end, 'edited', p.edited, 'was',
    (select coalesce(jsonb_agg(jsonb_build_object('until', n.at, 'name', v.data ->> 'name', 'img', v.data ->> 'img') order by v.version), '[]') from portal.product_versions v join portal.product_versions n on n.product_id = v.product_id and n.version = v.version + 1
      where v.product_id = p.id and (v.data ->> 'name', v.data ->> 'img') is distinct from (n.data ->> 'name', n.data ->> 'img'))) order by p.id), '[]')
  from portal.products p where p.edited or exists (select 1 from portal.product_versions x where x.product_id = p.id and x.change <> 'import')
$$;

-- an open page notices when someone stops being a website editor
create or replace function portal.access_mark(p_record uuid) returns text
language sql stable security definer set search_path = '' as $$
  select md5(concat_ws('|', me.id,
    (select string_agg(c.id || ':' || c.kind || ':' || m.role, ',' order by c.id) from portal.memberships m join portal.companies c on c.id = m.company_id where m.user_id = me.id),
    'staff', (select string_agg(r.role::text, ',' order by r.role) from portal.staff_roles r where r.user_id = me.id),
    'editor', (select 'yes' from portal.site_editors e where e.user_id = me.id),
    'dealers', (select string_agg(a.company_id::text, ',' order by a.company_id) from portal.dealer_accounts a where a.rep_id = me.id),
    'record', case when portal_private.is_staff('rep') then concat((select o.assigned_to from portal.opportunities o where o.request_id = p_record), (select w.assigned_to from portal.design_request_work w where w.request_id = p_record), (select w.assigned_to from portal.service_work w where w.request_id = p_record),
      (select d.owner_id from portal.deals d where d.id = p_record), (select a.owner_id from portal.accounts a where a.id = p_record)) end))
  from (select portal_private.uid() as id) me where me.id is not null
$$;

revoke all on function portal_private.is_site_editor(), portal_private.need_editor(), portal_private.site_audit(text, uuid, jsonb), portal_private.check_fields(jsonb, boolean), portal_private.lay_over(jsonb, jsonb), portal_private.write_product(portal.products, text, text, uuid),
  portal_private.keep_item(uuid, integer, jsonb), portal_private.open_catalog(uuid), portal_private.back_to(portal.products, integer, text, uuid) from public, anon, authenticated;
grant execute on function portal_private.is_site_editor() to authenticated;
revoke all on function portal.set_site_editor(uuid, boolean), portal.start_catalog(uuid, text, text, boolean, text, text, text, jsonb, jsonb), portal.save_catalog_item(uuid, uuid, integer, jsonb, text), portal.answer_catalog_items(uuid, jsonb, text), portal.publish_catalog(uuid), portal.undo_catalog(uuid),
  portal.discard_catalog(uuid), portal.save_product(text, integer, jsonb, text), portal.restore_product(text, integer, integer), portal.add_site_photo(text, text), portal.site_photo(text), portal.catalog_file(uuid), portal.site_changes() from public, anon;
grant execute on function portal.set_site_editor(uuid, boolean), portal.start_catalog(uuid, text, text, boolean, text, text, text, jsonb, jsonb), portal.save_catalog_item(uuid, uuid, integer, jsonb, text), portal.answer_catalog_items(uuid, jsonb, text), portal.publish_catalog(uuid), portal.undo_catalog(uuid),
  portal.discard_catalog(uuid), portal.save_product(text, integer, jsonb, text), portal.restore_product(text, integer, integer), portal.add_site_photo(text, text), portal.catalog_file(uuid) to authenticated;
grant execute on function portal.site_photo(text), portal.site_changes() to anon, authenticated;
