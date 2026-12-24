-- Demo records for trying all six dashboards by hand, on a fresh, local, already migrated test database.
-- Every company, person, price, order and lead here is made up. Product names and model codes are from the public catalogue.
--
--   psql -X -v ON_ERROR_STOP=1 -d <database> -f portal/scripts/demo-seed.sql
--
-- It needs six confirmed accounts and an empty portal; README.md, "Six test accounts", lists every precondition. It
-- checks them first and changes nothing if one is missing. It calls the portal's own functions as each person, so the
-- records follow the same rules as real use, then moves the dates back so the pages look lived in. The sessions it needs
-- for that exist only inside this transaction. Accounts, passwords and two-step sign-in are never touched.
\set ON_ERROR_STOP on
begin;
set local client_min_messages = warning;

-- ---------- refuse anything but an empty local test database ----------
do $$
declare
  people constant text[] := array['client@cal-demo.test', 'designer@cal-demo.test', 'dealer@cal-demo.test', 'rep@cal-demo.test', 'executive@cal-demo.test', 'admin@cal-demo.test'];
  missing text;
begin
  if inet_server_addr() is not null and not (inet_server_addr() <<= inet '127.0.0.0/8' or inet_server_addr() = inet '::1') then
    raise exception 'Refused: connect over a local socket or 127.0.0.1. This server is at %.', inet_server_addr();
  end if;
  if to_regclass('portal.leads') is null then raise exception 'Refused: apply portal/db/migrations 0001 to 0010 first.'; end if;
  if exists (select 1 from portal.companies) then raise exception 'Refused: this portal already has companies. The demo needs a fresh database, and runs once.'; end if;
  if exists (select 1 from auth.users where email is null or email !~ '\.test$') then raise exception 'Refused: this database has accounts that are not .test addresses.'; end if;
  select string_agg(p, ', ') into missing from unnest(people) p
    where (select count(*) from auth.users u where u.email = p and u.email_confirmed_at is not null and u.deleted_at is null and not u.is_anonymous and (u.banned_until is null or u.banned_until < now())) <> 1;
  if missing is not null then raise exception 'Refused: no confirmed, active account for %.', missing; end if;
  if exists (select 1 from portal.staff_roles r join auth.users u on u.id = r.user_id
             where u.email = any (people) and u.email is distinct from r.role || '@cal-demo.test') then
    raise exception 'Refused: one of the demo accounts already has a different staff role.';
  end if;
end $$;

-- ---------- helpers, gone when the connection closes ----------
create function pg_temp.person(p_who text) returns uuid language sql stable as $$ select id from auth.users where email = p_who || '@cal-demo.test' $$;
-- From here on, act as this person, in a two-step session that is removed before the commit.
create function pg_temp.be(p_who text) returns void language plpgsql as $$
declare me uuid := pg_temp.person(p_who); s uuid := md5('cal-demo-session:' || p_who)::uuid;
begin
  insert into auth.sessions (id, user_id, aal) values (s, me, 'aal2') on conflict (id) do nothing;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', me, 'session_id', s, 'aal', 'aal2', 'role', 'authenticated')::text, true);
end $$;
create function pg_temp.ago(p_days numeric) returns timestamptz language sql stable as $$ select now() - p_days * interval '1 day' $$;
create function pg_temp.day(p_days integer) returns date language sql stable as $$ select portal_private.today() + p_days $$;

-- One board line. The prices are examples, not list prices.
create function pg_temp.line(p_what text, p_qty integer, p_zone text, p_note text default '', p_more jsonb default '{}') returns jsonb language plpgsql immutable as $$
declare product text; code text; name text; opts jsonb; unit numeric; cfg jsonb;
begin
  case p_what
    when 'nesting' then product := 'om5-active'; code := 'OM5-AN'; name := 'OM5 Active®'; unit := 310; opts := '[["Arm Options", "A"], ["Polyflex Shell Colors", "BK01"]]';
    when 'sled' then product := 'om5-active'; code := 'OM5-AS'; name := 'OM5 Active®'; unit := 402.5; opts := '[["Arm Options", "N"], ["Polyflex Shell Colors", "GR01"]]';
    when 'task' then product := 'truly'; code := 'TY608'; name := 'Truly.®'; unit := 940; opts := '[["Seat Sizes", "TYS"], ["PolyBack and Nameplate Color", "GR02"]]';
    when 'desk' then product := 'yes'; code := 'YS72'; name := 'Yes Series'; unit := 520; opts := '[]';
    when 'guest' then product := 'werksy'; code := 'WY2-G'; name := 'Werksy®'; unit := 455; opts := '[]';
    when 'stool' then product := 'werksy'; name := 'Werksy®';          -- no model chosen yet
    when 'board' then product := 'glass-boards'; name := 'Glass Boards'; -- price on request
    else raise exception 'Unknown demo product %', p_what;
  end case;
  if code is not null then
    cfg := jsonb_build_object('spec', concat_ws(' · ', code, (select string_agg(o ->> 1, ' · ' order by n) from jsonb_array_elements(opts) with ordinality t(o, n))),
      'title', name || ' ' || code, 'opts', jsonb_build_array(jsonb_build_array('Model', code)) || opts, 'unit', unit, 'link', '/products/' || product || '/index.html?m=' || code || '#builder');
  end if;
  return jsonb_build_object('id', product, 'qty', p_qty, 'zone', p_zone, 'space', 'corporate', 'note', p_note, 'cfg', cfg, 'label', coalesce(cfg ->> 'title', name)) || p_more;
end $$;
create function pg_temp.net(p_product text, p_spec text) returns numeric language sql immutable as $$
  select case when p_spec like 'OM5-AN%' then 268 when p_spec like 'OM5-AS%' then 341 when p_product = 'truly' then 798 when p_product = 'yes' then 446 when p_product = 'werksy' then 389 else 585 end
$$;

-- Saves a project and asks for a quote, as whoever is signed in. Returns the request.
create function pg_temp.ask(p_company uuid, p_name text, p_lines jsonb, p_message text, p_needed integer, p_to text, p_delivery text) returns uuid language plpgsql as $$
declare s portal.save_result; r portal.submit_result;
begin
  s := portal.save_board(p_company, null, p_name, p_lines, null, gen_random_uuid());
  r := portal.submit_quote_request(s.project_id, s.version, p_message, gen_random_uuid(), pg_temp.day(p_needed), p_to, p_delivery);
  return r.request_id;
end $$;
-- Prices every line and sends the proposal, as the rep.
create function pg_temp.propose(p_request uuid, p_intro text, p_valid integer) returns uuid language plpgsql as $$
declare p portal.proposal_result;
begin
  p := portal.save_proposal(p_request, p_intro, pg_temp.day(p_valid),
    (select jsonb_agg(jsonb_build_object('item', id, 'unit_net', pg_temp.net(product_id, spec), 'note', '')) from portal.request_items where request_id = p_request), null);
  perform portal.send_proposal(p.proposal_id, p.version);
  return p.proposal_id;
end $$;
-- Moves a request's history back: days since it was submitted, taken, proposed, answered and closed.
create function pg_temp.dated(p_request uuid, p_submitted numeric, p_taken numeric default null, p_sent numeric default null, p_answered numeric default null, p_closed numeric default null) returns void language plpgsql as $$
declare latest timestamptz := pg_temp.ago(coalesce(p_closed, p_answered, p_sent, p_taken, p_submitted));
begin
  update portal.projects set created_at = pg_temp.ago(p_submitted + 1), updated_at = pg_temp.ago(p_submitted + 0.1) where id = (select project_id from portal.quote_requests where id = p_request);
  update portal.quote_requests set submitted_at = pg_temp.ago(p_submitted), updated_at = latest where id = p_request;
  update portal.opportunities set created_at = pg_temp.ago(p_submitted), assigned_at = pg_temp.ago(p_taken), first_claimed_at = pg_temp.ago(p_taken), closed_at = pg_temp.ago(p_closed), updated_at = latest where request_id = p_request;
  update portal.proposals set created_at = pg_temp.ago(p_sent + 0.1), updated_at = pg_temp.ago(p_sent), sent_at = pg_temp.ago(p_sent) where request_id = p_request and p_sent is not null;
  update portal.quote_memory set sent_at = pg_temp.ago(p_sent) where request_id = p_request and p_sent is not null;
  update portal.proposal_decisions set decided_at = pg_temp.ago(p_answered) where request_id = p_request and p_answered is not null;
end $$;
-- A message on a request, written as whoever is signed in, some days ago.
create function pg_temp.say(p_request uuid, p_body text, p_days numeric) returns void language plpgsql as $$
begin update portal.request_updates set created_at = pg_temp.ago(p_days) where id = portal.post_update(p_request, p_body); end $$;
-- The newest entry on a sample, file, loan or claim, some days ago.
create function pg_temp.entry_dated(p_request uuid, p_days numeric) returns void language plpgsql as $$
begin
  update portal.design_request_events set created_at = pg_temp.ago(p_days) where id = (select id from portal.design_request_events where request_id = p_request order by created_at desc limit 1);
  update portal.service_events set created_at = pg_temp.ago(p_days) where id = (select id from portal.service_events where request_id = p_request order by created_at desc limit 1);
end $$;

-- ---------- the story ----------
do $$
declare
  clinic uuid; studio uuid; dealer uuid; a uuid; r uuid; p uuid; s uuid; b uuid; project uuid; v integer; n portal.save_result;
  exam uuid; lounge uuid; lobby uuid; clinic_two uuid;
begin
  -- Names, and the three Cal roles. Two-step sign-in is still up to each account.
  perform pg_temp.be('client'); perform portal.complete_profile('Casey Client (demo)');
  perform pg_temp.be('designer'); perform portal.complete_profile('Devon Designer (demo)');
  perform pg_temp.be('dealer'); perform portal.complete_profile('Drew Dealer (demo)');
  perform pg_temp.be('rep'); perform portal.complete_profile('Riley Rep (demo)');
  perform pg_temp.be('executive'); perform portal.complete_profile('Emery Executive (demo)');
  perform pg_temp.be('admin'); perform portal.complete_profile('Avery Admin (demo)');
  insert into portal.staff_roles (user_id, role) select pg_temp.person(x), x::portal.staff_role from unnest(array['rep', 'executive', 'admin']) x on conflict do nothing;

  -- One company each. An admin approves the studio and the dealer, and gives the dealer its rep.
  perform pg_temp.be('client'); clinic := portal.create_company('Northlight Clinic (demo)');
  perform pg_temp.be('designer'); studio := portal.create_company('Alder Studio (demo)');
  a := portal.apply_for_trade(studio, 'design', 'Eleven people, mostly clinics and schools around the Bay.');
  perform pg_temp.be('admin'); perform portal.review_trade_application(a, true, 'Demo approval.');
  perform pg_temp.be('dealer'); dealer := portal.create_company('Harbor Office Supply (demo)');
  a := portal.apply_for_trade(dealer, 'dealer', 'Regional dealer with its own installers.');
  perform pg_temp.be('admin'); perform portal.review_trade_application(a, true, 'Demo approval.');
  perform portal.set_dealer_rep(dealer, pg_temp.person('rep'));
  update portal.companies set created_at = pg_temp.ago(75);
  update portal.trade_applications set created_at = pg_temp.ago(74), reviewed_at = pg_temp.ago(73);

  -- Client 1: finished. Approved, ordered, delivered and closed as won.
  perform pg_temp.be('client');
  exam := pg_temp.ask(clinic, 'Exam rooms', jsonb_build_array(pg_temp.line('desk', 10, 'Exam rooms'), pg_temp.line('guest', 10, 'Exam rooms', 'One beside each desk')), 'Ten matching rooms.', 30, '40 Example Ave, loading dock B', 'installed');
  perform pg_temp.be('rep'); perform portal.claim_request(exam); p := pg_temp.propose(exam, 'Ten rooms, one delivery.', 30);
  perform pg_temp.be('client'); perform portal.decide_proposal(p, 'approved', 'DEMO-PO-1001', '');
  perform pg_temp.be('rep'); perform portal.record_order(exam, 'DEMO-ORDER-501', pg_temp.day(-50), pg_temp.day(-8), pg_temp.day(-5), 'Delivered to all ten rooms.', null);
  perform portal.close_opportunity(exam, true, 'Repeat client. They liked the single delivery.');
  perform pg_temp.dated(exam, 60, 59.8, 58, 54, 4);
  update portal.quote_requests set needed_by = pg_temp.day(-3) where id = exam; update portal.proposals set valid_until = pg_temp.day(-28) where request_id = exam;

  -- Dealer: one request that was declined and closed as lost.
  perform pg_temp.be('dealer');
  r := pg_temp.ask(dealer, 'Showroom chairs', jsonb_build_array(pg_temp.line('sled', 6, 'Showroom')), 'For our own showroom.', 30, '5 Example Pier', 'dock');
  perform pg_temp.be('rep'); perform portal.claim_request(r); p := pg_temp.propose(r, 'Six chairs for the showroom.', 14);
  perform pg_temp.be('dealer'); perform portal.decide_proposal(p, 'declined', '', 'We postponed the showroom.');
  perform pg_temp.be('rep'); perform portal.close_opportunity(r, false, 'Showroom postponed. Ask again next year.');
  perform pg_temp.dated(r, 40, 39.7, 38, 31, 30); update portal.quote_requests set needed_by = pg_temp.day(-10) where id = r; update portal.proposals set valid_until = pg_temp.day(-24) where request_id = r;

  -- Client 2: approved and ordered, on its way.
  perform pg_temp.be('client');
  lounge := pg_temp.ask(clinic, 'Staff lounge', jsonb_build_array(pg_temp.line('nesting', 12, 'Lounge', 'Nests for cleaning')), 'We also use it for training.', 40, '40 Example Ave, level 1', 'inside');
  perform pg_temp.be('rep'); perform portal.claim_request(lounge); p := pg_temp.propose(lounge, 'Twelve nesting chairs, as we discussed.', 20);
  perform pg_temp.be('client'); perform portal.decide_proposal(p, 'approved', 'DEMO-PO-1002', '');
  perform pg_temp.be('rep'); perform portal.record_order(lounge, 'DEMO-ORDER-502', pg_temp.day(-16), pg_temp.day(24), null, 'One pallet. We call the day before.', null);
  perform pg_temp.dated(lounge, 24, 23.5, 21, 18);

  -- Client 3: approved yesterday, not ordered yet. The rep places it next.
  perform pg_temp.be('client');
  lobby := pg_temp.ask(clinic, 'Lobby seating', jsonb_build_array(pg_temp.line('guest', 14, 'Lobby'), pg_temp.line('sled', 4, 'Check-in desk')), 'Easy to wipe down, please.', 60, '40 Example Ave, front entrance', 'installed');
  perform pg_temp.be('rep'); perform portal.claim_request(lobby); p := pg_temp.propose(lobby, 'Guest chairs for the lobby and four stools for check-in.', 25);
  perform pg_temp.be('client'); perform portal.decide_proposal(p, 'approved', 'DEMO-PO-1003', 'Please confirm the delivery week.');
  perform pg_temp.dated(lobby, 9, 8.8, 6, 1);

  -- Designer: their own office. They asked for changes, so the rep owes a revision.
  perform pg_temp.be('designer');
  r := pg_temp.ask(studio, 'Studio workstations', jsonb_build_array(pg_temp.line('task', 11, 'Open studio')), 'For our own office.', 45, '12 Sample St, Suite 3', 'inside');
  perform pg_temp.be('rep'); perform portal.claim_request(r); p := pg_temp.propose(r, 'Eleven chairs for the studio.', 21);
  perform pg_temp.be('designer'); perform portal.decide_proposal(p, 'changes', '', 'Can two of them have the petite seat?');
  perform pg_temp.dated(r, 7, 6.9, 5, 1.1);

  -- Client 4: a proposal waits for the client's answer, and the rep planned a follow-up for today.
  perform pg_temp.be('client');
  clinic_two := pg_temp.ask(clinic, 'Clinic refresh, level 2', jsonb_build_array(pg_temp.line('nesting', 24, 'Waiting room', 'Match the oak desk'), pg_temp.line('sled', 6, 'Nurse station'), pg_temp.line('board', 3, 'Nurse station', 'Two metres wide if possible')), 'We open in the spring. Can the chairs come first?', 56, '40 Example Ave, loading dock B', 'installed');
  perform pg_temp.be('rep'); perform portal.claim_request(clinic_two); perform pg_temp.propose(clinic_two, E'Thank you for the walk-through.\nThe chairs ship together in one delivery.', 5);
  perform pg_temp.say(clinic_two, 'Yes, the chairs can come first. The glass boards follow about two weeks later.', 1.9);
  perform portal.set_follow_up(clinic_two, pg_temp.day(0), 'Ask if the wall for the glass boards is ready');
  perform portal.add_internal_note(clinic_two, 'The facilities lead decides. Finance needs the total by the end of the week.');
  perform pg_temp.dated(clinic_two, 4, 3.8, 2);
  update portal.internal_notes set created_at = pg_temp.ago(1.8) where request_id = clinic_two;

  -- Dealer: a request the rep still has to price.
  perform pg_temp.be('dealer'); r := pg_temp.ask(dealer, 'Training center', jsonb_build_array(pg_temp.line('nesting', 40, 'Training rooms'), pg_temp.line('board', 4, 'Training rooms')), 'Two rooms of twenty.', 70, '5 Example Pier', 'dock');
  perform pg_temp.be('rep'); perform portal.claim_request(r); perform pg_temp.dated(r, 3, 2.6);

  -- Designer: a request that no rep has taken yet.
  perform pg_temp.be('designer');
  r := pg_temp.ask(studio, 'Materials library corner', jsonb_build_array(pg_temp.line('guest', 4, 'Library'), pg_temp.line('board', 1, 'Library')), 'A small corner for client meetings.', 50, '12 Sample St, Suite 3', 'dock');
  perform pg_temp.dated(r, 2.1);

  -- Client: two saved projects that are not requests yet.
  perform pg_temp.be('client');
  n := portal.save_board(clinic, null, 'North wing offices', jsonb_build_array(pg_temp.line('task', 8, 'Offices'), pg_temp.line('stool', 3, 'Touchdown')), null, gen_random_uuid());
  update portal.projects set created_at = pg_temp.ago(3), updated_at = pg_temp.ago(1.2) where id = n.project_id;
  n := portal.save_board(clinic, null, 'Conference room', jsonb_build_array(pg_temp.line('task', 10, 'Conference room')), null, gen_random_uuid());
  update portal.projects set created_at = pg_temp.ago(6), updated_at = pg_temp.ago(5) where id = n.project_id;

  -- Designer: a library, two boards, one comparison, and requests for samples and a file.
  perform pg_temp.be('designer');
  perform portal.save_specs(studio, jsonb_build_array(pg_temp.line('nesting', 1, ''), pg_temp.line('sled', 1, ''), pg_temp.line('task', 1, ''), pg_temp.line('guest', 1, '')));
  n := portal.save_board(studio, null, 'Northlight Clinic, waiting areas', jsonb_build_array(pg_temp.line('nesting', 24, 'Waiting room'), pg_temp.line('sled', 6, 'Nurse station')), null, gen_random_uuid());
  update portal.projects set created_at = pg_temp.ago(12), updated_at = pg_temp.ago(3) where id = n.project_id;
  select board_id into b from portal.save_spec_board(studio, null, n.project_id, jsonb_build_object('name', 'Northlight Clinic, level 2', 'client', 'Northlight Clinic (demo)', 'intro', 'A calm, easy to clean set for the waiting room and the nurse station.', 'rooms', jsonb_build_array(
    jsonb_build_object('name', 'Waiting room', 'lines', jsonb_build_array(pg_temp.line('nesting', 24, '', 'Nests for cleaning', '{"ref": "CH-1", "memo": "The client prefers grey over teal."}'), pg_temp.line('guest', 6, '', '', '{"ref": "CH-1", "choice": "alternate"}'))),
    jsonb_build_object('name', 'Nurse station', 'lines', jsonb_build_array(pg_temp.line('sled', 6, '', '', '{"ref": "CH-2"}'), pg_temp.line('board', 3, '', 'Two metres wide', '{"ref": "GB-1"}'))))), null, gen_random_uuid());
  update portal.spec_boards set created_at = pg_temp.ago(11), updated_at = pg_temp.ago(1) where id = b;
  perform portal.save_spec_board(studio, null, null, jsonb_build_object('name', 'Harbor lobby concept', 'client', 'Harbor Lofts (demo)', 'intro', '', 'rooms', jsonb_build_array(
    jsonb_build_object('name', 'Lobby', 'lines', jsonb_build_array(pg_temp.line('guest', 8, '', '', '{"ref": "CH-1"}'), pg_temp.line('stool', 4, '', '', '{"ref": "ST-1"}'))))), null, gen_random_uuid());
  update portal.spec_boards set created_at = pg_temp.ago(6), updated_at = pg_temp.ago(2) where company_id = studio and id <> b;
  perform portal.save_comparison(studio, 'Waiting room chairs', 'Nesting for the waiting room, sled for the lab.', jsonb_build_array(pg_temp.line('nesting', 1, ''), pg_temp.line('sled', 1, ''), pg_temp.line('guest', 1, '')));
  s := portal.ask_cal(studio, 'sample', b, E'Alder Studio (demo)\n12 Sample St, Suite 3', pg_temp.day(12), 'For the client meeting.', jsonb_build_array(pg_temp.line('nesting', 1, '', '', '{"what": "Black and grey shell chips"}')), gen_random_uuid());
  perform pg_temp.entry_dated(s, 4);
  perform pg_temp.be('rep'); perform portal.answer_design_request(s, 'sent', 'Two chips are on the way by ground. They should arrive this week.', 1); perform pg_temp.entry_dated(s, 1);
  update portal.design_requests set created_at = pg_temp.ago(4), updated_at = pg_temp.ago(1) where id = s;
  perform pg_temp.be('designer');
  s := portal.ask_cal(studio, 'sample', null, E'Alder Studio (demo)\n12 Sample St, Suite 3', pg_temp.day(3), 'We present on that day.', jsonb_build_array(pg_temp.line('task', 1, '', '', '{"what": "Warm slate back sample"}')), gen_random_uuid());
  perform pg_temp.entry_dated(s, 1.5); update portal.design_requests set created_at = pg_temp.ago(1.5), updated_at = pg_temp.ago(1.5) where id = s;
  s := portal.ask_cal(studio, 'file', b, '', null, 'We need a drawing with mounting heights.', jsonb_build_array(pg_temp.line('board', 1, '', '', '{"what": "Mounting drawing"}')), gen_random_uuid());
  perform pg_temp.entry_dated(s, 3);
  perform pg_temp.be('rep'); perform portal.answer_design_request(s, 'in_progress', 'I asked the maker. I expect it this week.', 1); perform pg_temp.entry_dated(s, 2.5);
  update portal.design_requests set created_at = pg_temp.ago(3), updated_at = pg_temp.ago(2.5) where id = s;
  perform pg_temp.be('designer'); perform portal.save_brand(studio, 'Alder Studio', 'Interiors that work hard', 'hello@alder-demo.test', 'plum', null, false);

  -- Dealer: prices the rep prepared and the admin approved. They end soon; next period's wait for the admin.
  perform pg_temp.be('dealer'); perform portal.save_brand(dealer, 'Harbor Office Supply', 'Workplaces around the bay', 'quotes@harbor-demo.test', 'navy', null, false);
  perform portal.save_maker_codes(dealer, '{"OM Seating": "OMS", "MergeWorks": "MRG"}');
  perform pg_temp.be('rep');
  s := portal.save_price_schedule(dealer, null, null, 'Demo dealer net, current', pg_temp.day(-200), pg_temp.day(10), jsonb_build_array(
    jsonb_build_object('product', 'om5-active', 'spec', 'OM5-AN · A · BK01', 'unit', 212.4), jsonb_build_object('product', 'om5-active', 'spec', 'OM5-AS · N · GR01', 'unit', 288.15),
    jsonb_build_object('product', 'truly', 'unit', 655), jsonb_build_object('product', 'yes', 'unit', 362), jsonb_build_object('product', 'werksy', 'unit', 318)), null);
  perform portal.submit_price_schedule(s, 1); perform pg_temp.be('admin'); perform portal.review_price_schedule(s, true, null);
  update portal.price_schedules set created_at = pg_temp.ago(203), approved_at = pg_temp.ago(201) where id = s;
  perform pg_temp.be('rep');
  s := portal.save_price_schedule(dealer, null, null, 'Demo dealer net, next period', pg_temp.day(11), null, jsonb_build_array(
    jsonb_build_object('product', 'om5-active', 'spec', 'OM5-AN · A · BK01', 'unit', 219), jsonb_build_object('product', 'truly', 'unit', 672), jsonb_build_object('product', 'werksy', 'unit', 327.5)), null);
  perform portal.submit_price_schedule(s, 1); update portal.price_schedules set created_at = pg_temp.ago(1) where id = s;

  -- Dealer: one quote won, one expiring, and one being revised with the rep.
  perform pg_temp.be('dealer');
  select quote_id, version into b, v from portal.save_dealer_quote(dealer, null, null, jsonb_build_object('name', 'Reception refresh', 'customer', 'Quarry Legal (demo)', 'contact', 'Office manager', 'intro', 'Guest seating for reception.', 'terms', 'Freight, installation and tax are not included.', 'valid_until', pg_temp.day(20),
    'lines', jsonb_build_array(pg_temp.line('guest', 8, '', '', '{"room": "Reception", "sell": 398}'))), null, gen_random_uuid());
  perform portal.issue_dealer_quote(b, v); perform portal.close_dealer_quote(b, 'won'); update portal.dealer_quotes set created_at = pg_temp.ago(20), updated_at = pg_temp.ago(12) where id = b;
  select quote_id, version into b, v from portal.save_dealer_quote(dealer, null, null, jsonb_build_object('name', 'Northlight satellite office', 'customer', 'Northlight Clinic (demo)', 'contact', 'Facilities team', 'intro', 'Task seating for the new satellite office.', 'terms', 'Freight, installation and tax are not included.', 'valid_until', pg_temp.day(3),
    'lines', jsonb_build_array(pg_temp.line('desk', 16, '', '', '{"room": "Open office", "sell": 448}'), pg_temp.line('nesting', 12, '', 'Nests for cleaning', '{"room": "Training room", "sell": 265.5}'))), null, gen_random_uuid());
  perform portal.issue_dealer_quote(b, v); update portal.dealer_quotes set created_at = pg_temp.ago(9), updated_at = pg_temp.ago(8) where id = b;
  n := portal.save_board(dealer, null, 'Pier 9, floor 2', jsonb_build_array(pg_temp.line('nesting', 24, 'Training room'), pg_temp.line('sled', 6, 'Project room'), pg_temp.line('guest', 8, 'Offices'), pg_temp.line('board', 3, 'Offices')), null, gen_random_uuid());
  update portal.projects set created_at = pg_temp.ago(6), updated_at = pg_temp.ago(5) where id = n.project_id; project := n.project_id;
  select quote_id, version into b, v from portal.save_dealer_quote(dealer, null, project, jsonb_build_object('name', 'Pier 9, floor 2', 'customer', 'Pier 9 Partners (demo)', 'contact', 'Facilities team', 'intro', 'Seating for the second floor.', 'terms', E'Freight, installation and tax are not included.\nHalf on order, half on delivery.', 'valid_until', pg_temp.day(30),
    'lines', jsonb_build_array(pg_temp.line('nesting', 24, '', 'Delivered assembled', '{"room": "Training room", "sell": 265.5}'), pg_temp.line('sled', 6, '', '', '{"room": "Project room", "sell": 349}'))), null, gen_random_uuid());
  perform portal.issue_dealer_quote(b, v);
  select version into v from portal.save_dealer_quote(dealer, b, null, jsonb_build_object('name', 'Pier 9, floor 2', 'customer', 'Pier 9 Partners (demo)', 'contact', 'Facilities team', 'intro', 'Seating and boards for the second floor.', 'terms', E'Freight, installation and tax are not included.\nHalf on order, half on delivery.', 'valid_until', pg_temp.day(30),
    'lines', jsonb_build_array(pg_temp.line('nesting', 24, '', 'Delivered assembled', '{"room": "Training room", "sell": 265.5, "memo": "They asked for 20 percent off."}'), pg_temp.line('sled', 6, '', '', '{"room": "Project room", "sell": 349}'), pg_temp.line('guest', 8, '', '', '{"room": "Offices", "sell": 398}'), pg_temp.line('board', 3, '', '', '{"room": "Offices"}'))), null, null);
  perform portal.post_dealer_message(b, 'Can you authorize a price for the three glass boards?');
  -- project pricing arrives after the draft was saved, so the dealer is told that a price changed
  perform pg_temp.be('rep'); perform portal.post_dealer_message(b, 'Yes. I sent a price for this project to be approved.');
  s := portal.save_price_schedule(dealer, null, b, 'Demo pricing for Pier 9', pg_temp.day(-1), pg_temp.day(60), jsonb_build_array(jsonb_build_object('product', 'glass-boards', 'unit', 520)), null);
  perform portal.submit_price_schedule(s, 1); perform pg_temp.be('admin'); perform portal.review_price_schedule(s, true, null);
  perform pg_temp.be('dealer'); perform portal.post_dealer_message(b, 'Thank you. Could the same price cover a fourth board?');
  update portal.dealer_quotes set created_at = pg_temp.ago(5), shared_at = pg_temp.ago(1.5), updated_at = pg_temp.ago(0.5) where id = b;
  update portal.dealer_quote_messages m set created_at = pg_temp.ago(array_position(array[3, 2, 1], x.n::integer) * 0.5) from (select id, row_number() over (order by created_at) n from portal.dealer_quote_messages where quote_id = b) x where x.id = m.id;

  -- Loans and service: one loan due back in two days, and one unsafe chair nobody has answered.
  perform pg_temp.be('client');
  s := portal.ask_service(clinic, 'loan', 'om5-active', 'OM5 Active® OM5-AN', 'OM5-AN · A · BK01', 2, 'Two weeks with four nurses on night shift. We want to know if the arms clear the desk.', '40 Example Ave, level 2', pg_temp.day(1), '', false, gen_random_uuid());
  perform pg_temp.entry_dated(s, 13);
  perform pg_temp.be('rep'); perform portal.answer_service(s, 'out', pg_temp.day(2), 'Both chairs arrive tomorrow morning.', 1); perform pg_temp.entry_dated(s, 12);
  update portal.service_requests set created_at = pg_temp.ago(13), updated_at = pg_temp.ago(12), needed_by = pg_temp.day(-11) where id = s;
  perform pg_temp.be('client');
  s := portal.ask_service(clinic, 'claim', 'yes', 'Yes Series YS72', 'YS72', 1, 'The seat drops slowly when someone sits down. We took it out of use.', 'Exam room 4', null, 'DEMO-ORDER-501', true, gen_random_uuid());
  perform pg_temp.entry_dated(s, 0.1); update portal.service_requests set created_at = pg_temp.ago(0.1), updated_at = pg_temp.ago(0.1) where id = s;
end $$;

-- Leads in the shape the weekly search writes (leads/lib/store.mjs). Made-up companies and addresses, .test links only.
insert into portal.leads (id, lead, found_on)
select md5('cal-demo-lead:' || n)::uuid, found.lead, (found.lead ->> 'foundOn')::date
from jsonb_array_elements(jsonb_build_array(
  jsonb_build_object('kind', 'project', 'address', '100 Example St, floor 12', 'city', 'San Francisco', 'area', 'Example District', 'sector', 'office', 'what', 'Full floor tenant improvement with open office, meeting rooms and a pantry.', 'status', 'Permit issued', 'sqft', 21400, 'value', 3200000, 'record', true, 'signal', 6, 'found', 1,
    'team', '[{"role": "Architect", "firm": "Example Studio (demo)"}, {"role": "Contractor", "firm": "Test Builders (demo)"}]'::jsonb, 'caution', 'The permit does not name the tenant. Find out who is moving in.'),
  jsonb_build_object('kind', 'project', 'org', 'Example Robotics (demo)', 'address', '1 Test Way', 'city', 'Sunnyvale', 'sector', 'lab', 'what', 'Leased a building for research and light production.', 'sqft', 60000, 'signal', 9, 'found', 1),
  jsonb_build_object('kind', 'project', 'org', 'Bayview Dental (demo)', 'address', '22 Placeholder Rd', 'city', 'San Jose', 'sector', 'healthcare', 'what', 'New clinic with eight treatment rooms and a waiting area.', 'status', 'Permit filed, not issued yet', 'value', 850000, 'record', true, 'signal', 14, 'found', 1,
    'team', '[{"role": "Architect", "firm": "Example Studio (demo)"}]'::jsonb),
  jsonb_build_object('kind', 'project', 'org', 'Sample Valley College (demo)', 'city', 'Cupertino', 'sector', 'education', 'what', 'Classroom building renovation.', 'value', 5400000, 'signal', 40, 'found', 8),
  jsonb_build_object('kind', 'designer', 'org', 'Fjord Design (demo)', 'city', 'Menlo Park', 'what', 'Commercial and healthcare interiors.', 'signal', 20, 'found', 8),
  jsonb_build_object('kind', 'dealer', 'org', 'Placeholder Interiors (demo)', 'city', 'Oakland', 'what', 'Dealer that also designs and installs.', 'signal', 20, 'found', 8))) with ordinality t(raw, n)
cross join lateral (select jsonb_build_object('org', '', 'address', '', 'area', '', 'sector', 'other', 'status', '', 'team', '[]'::jsonb, 'caution', '', 'sqft', null, 'value', null, 'record', false) || (raw - 'signal' - 'found')
  || jsonb_build_object('id', md5('cal-demo-lead:' || n)::uuid, 'key', 'demo:' || n, 'signalDate', pg_temp.day(-(raw ->> 'signal')::integer), 'foundOn', pg_temp.day(-(raw ->> 'found')::integer), 'sources', jsonb_build_array(jsonb_build_object('url', 'https://news.cal-demo.test/' || n, 'title', 'Demo source, not a real page'))) as lead) found;

-- The sessions made above, and nothing else.
delete from auth.sessions where id in (select md5('cal-demo-session:' || w)::uuid from unnest(array['client', 'designer', 'dealer', 'rep', 'executive', 'admin']) w);
select set_config('request.jwt.claims', '', true) \g /dev/null
commit;
\echo 'Demo records are ready. Sign in as client, designer, dealer, rep, executive or admin @cal-demo.test.'
