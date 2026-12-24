-- What the website and the sales side tell each other. Reps learn what changed on the website; website editors learn what
-- clients ask for and buy. Both are counts and public product facts: no client, project, price or saved board is in them.

-- One line for each product that differs from what it was when the period began, for reps.
create function portal.product_news() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.data ->> 'name', 'maker', p.data ->> 'maker', 'status', p.status, 'was_status', b.status, 'was_name', b.data ->> 'name', 'at', l.at, 'source', case when l.change = 'catalog' then l.source else '' end,
      'fields', case when b.product_id is null then '[]'::jsonb else (select coalesce(jsonb_agg(k order by k), '[]') from unnest(array['name', 'cat', 'summary', 'choose', 'need', 'source', 'img', 'items']) k where p.data -> k is distinct from b.data -> k) end) order by l.at desc, p.id), '[]')
  from portal.products p
  cross join lateral (select v.at, v.change, v.source from portal.product_versions v where v.product_id = p.id and v.change <> 'import' order by v.version desc limit 1) l
  -- as it was 60 days ago, or as it was first loaded
  left join lateral (select v.* from portal.product_versions v where v.product_id = p.id and (v.at < now() - interval '60 days' or v.change = 'import') order by v.version desc limit 1) b on true
  where portal_private.is_staff('rep') and l.at >= now() - interval '60 days'
    and (b.product_id is null and p.status = 'live' or b.product_id is not null and (b.status <> p.status or b.data <> p.data))
$$;

-- How often each product was asked for in the last 12 months, and leads by kind of space. A request is one a client sent;
-- what is only on somebody's board is theirs and is not counted.
create function portal.product_demand() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when portal_private.is_site_editor() or portal_private.is_staff('executive') then jsonb_build_object(
    'products', (select coalesce(jsonb_agg(to_jsonb(x) order by x.won desc, x.asked desc, x.id), '[]') from (
      select i.product_id as id, count(distinct r.id) as asked, count(distinct r.id) filter (where o.stage = 'won') as won, count(distinct r.id) filter (where o.stage = 'lost') as lost, count(distinct r.id) filter (where o.stage not in ('won', 'lost')) as open
      from portal.request_items i join portal.quote_requests r on r.id = i.request_id join portal.opportunities o on o.request_id = r.id where r.submitted_at >= now() - interval '12 months' group by i.product_id) x),
    'leads', (select coalesce(jsonb_object_agg(s.sector, s.n), '{}') from (select lead ->> 'sector' as sector, count(*) as n from portal.leads where lead ->> 'kind' = 'project' and lead ->> 'sector' is not null group by 1) s)) end
$$;
revoke all on function portal.product_news(), portal.product_demand() from public, anon;
grant execute on function portal.product_news(), portal.product_demand() to authenticated;
