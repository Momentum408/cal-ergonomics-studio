-- The first load of the product record, without anyone running a script: the server sends the website's own products
-- when a website editor opens the record and it is still empty. It can fill an empty record and do nothing else.
create function portal.load_products(p_families jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  perform portal_private.need_editor();
  lock table portal.products in share row exclusive mode;
  if exists (select 1 from portal.products) then return 0; end if;
  if jsonb_typeof(p_families) is distinct from 'array' or jsonb_array_length(p_families) not between 1 and 1000 or octet_length(p_families::text) > 2000000 then
    raise sqlstate 'PT422' using message = 'The website’s products could not be read.'; end if;
  if exists (select 1 from jsonb_array_elements(p_families) x where jsonb_typeof(x) <> 'object' or coalesce(x ->> 'id', '') !~ '^[a-z0-9][a-z0-9-]{1,79}$' or coalesce(x ->> 'makerSlug', '') !~ '^[a-z0-9][a-z0-9-]{1,79}$'
    or coalesce(x ->> 'name', '') = '' or coalesce(x ->> 'maker', '') = '' or coalesce(x ->> 'cat', '') = '' or coalesce(x ->> 'source', '') !~ '^(https://[^\s"<>\\]+)?$') then
    raise sqlstate 'PT422' using message = 'The website’s products could not be read.'; end if;
  insert into portal.products (id, data, version) select x ->> 'id', x, 1 from jsonb_array_elements(p_families) x;
  get diagnostics n = row_count;
  insert into portal.product_versions (product_id, version, data, status, edited, change, source) select id, version, data, status, false, 'import', 'The website’s own files' from portal.products;
  perform portal_private.site_audit('site.products_loaded', null, jsonb_build_object('products', n));
  return n;
end $$;
revoke all on function portal.load_products(jsonb) from public, anon;
grant execute on function portal.load_products(jsonb) to authenticated;
