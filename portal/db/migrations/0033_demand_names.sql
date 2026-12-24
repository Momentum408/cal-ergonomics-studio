-- The homepage rooms offer a few products under an older id. p_same, {"older id": "product id"}, counts those with the
-- product they belong to, so a request that holds both is still one request. Otherwise as in 0032.
drop function portal.product_demand();
create function portal.product_demand(p_same jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when portal_private.is_site_editor() or portal_private.is_staff('executive') then jsonb_build_object(
    'products', (select coalesce(jsonb_agg(to_jsonb(x) order by x.won desc, x.asked desc, x.id), '[]') from (
      select coalesce(p_same ->> i.product_id, i.product_id) as id, count(distinct r.id) as asked, count(distinct r.id) filter (where o.stage = 'won') as won, count(distinct r.id) filter (where o.stage = 'lost') as lost, count(distinct r.id) filter (where o.stage not in ('won', 'lost')) as open
      from portal.request_items i join portal.quote_requests r on r.id = i.request_id join portal.opportunities o on o.request_id = r.id where r.submitted_at >= now() - interval '12 months' group by 1) x),
    'leads', (select coalesce(jsonb_object_agg(s.sector, s.n), '{}') from (select lead ->> 'sector' as sector, count(*) as n from portal.leads where lead ->> 'kind' = 'project' and lead ->> 'sector' is not null group by 1) s)) end
$$;
revoke all on function portal.product_demand(jsonb) from public, anon;
grant execute on function portal.product_demand(jsonb) to authenticated;
