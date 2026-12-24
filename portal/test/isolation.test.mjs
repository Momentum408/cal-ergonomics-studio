// Attacks the data API directly with real tokens, as if the portal server did not exist.
// Two companies that know nothing of each other, plus the Cal team in each of its roles.
import {test, before} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {auth, createPerson, enrolMfa, must, rest, rpc, signIn} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';

const run = randomBytes(4).toString('hex'), password = randomBytes(12).toString('hex');
const person = (who, host, name) => createPerson({email: `${who}.${run}@${host}.test`, password, name});
const makeStaff = (p, role) => sql(`insert into portal.staff_roles (user_id, role) values ('${p.id}', '${role}')`);

const truly = (back, unit) => ({id: 'truly', space: 'corporate', zone: 'Focus', qty: 12, note: 'Tag: L2-A',
  cfg: {spec: `TR-${back}`, title: 'Truly TR', head: back, opts: [['Back', back], ['Seat', 'Fabric']], unit, pv: 'OM Seating July 2026 list pricing', at: '2026-12-21', link: `/catalogue/index.html?ref=TR-${back}&qty=12#truly/inspect`}});
const BOARD = [truly('Mesh', 812.5), {...truly('Poly', 744), qty: 3, note: 'Reception only'},
  {id: 'om5-active', space: '', zone: '', qty: 40, note: '', cfg: {spec: 'OM5-AN', title: 'OM5 Active OM5-AN', opts: [['Model', 'OM5-AN']], unit: null, pv: 'Model selected', at: '2026-12-21'}},
  {id: 'enclave-desk-dividers', space: 'corporate', zone: '', qty: 6, note: 'Match oak', cfg: null}];

let north, northMate, south, rep, rep2, exec, admin, northCo, southCo, project, request;

before(async () => {
  [north, northMate, south, rep, rep2, exec, admin] = await Promise.all([
    person('ana', 'northlight', 'Ana North'), person('ben', 'northlight', 'Ben North'), person('sol', 'southbay', 'Sol South'),
    person('rae', 'cal-team', 'Rae Rep'), person('rio', 'cal-team', 'Rio Rep'), person('eli', 'cal-team', 'Eli Exec'), person('ada', 'cal-team', 'Ada Admin')]);
  [rep, rep2, exec, admin] = await Promise.all([rep, rep2, exec, admin].map(enrolMfa));
  makeStaff(rep, 'rep'); makeStaff(rep2, 'rep'); makeStaff(exec, 'executive'); makeStaff(admin, 'admin');
  northCo = await must(rpc(north.token, 'create_company', {p_name: 'Northlight Clinic'}));
  southCo = await must(rpc(south.token, 'create_company', {p_name: 'Southbay Labs'}));
  project = await must(rpc(north.token, 'save_board', {p_company: northCo, p_project: null, p_name: 'Second floor', p_items: BOARD, p_expected_version: null, p_save_key: randomUUID()}));
  request = await must(rpc(north.token, 'submit_quote_request', {p_project: project.project_id, p_expected_version: 1, p_message: 'Before March please', p_key: randomUUID()}));
});

test('the catalogue of permissions: no direct writes, row security on every table, nothing for guests', () => {
  assert.equal(sql(`select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'portal' and c.relkind in ('r','p') and not c.relrowsecurity`, {tuples: true}), '0');
  assert.equal(sql(`select count(*) from information_schema.table_privileges where table_schema in ('portal','portal_private') and grantee in ('anon','authenticated','PUBLIC') and privilege_type <> 'SELECT'`, {tuples: true}), '0');
  assert.equal(sql(`select count(*) from information_schema.table_privileges where table_schema in ('portal','portal_private') and grantee in ('anon','PUBLIC')`, {tuples: true}), '0');
  assert.equal(sql(`select string_agg(p.proname, ',' order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('portal','portal_private') and has_function_privilege('anon', p.oid, 'execute')`, {tuples: true}), 'is_instance,report_system,site_changes,site_page_changes,site_photo,site_sliders,site_template,start_project'); // the start-up check, the server’s own health report (it needs the instance id), the public project form, which only adds, and what the public website shows (published products, room photos, page words and their pictures, and the color template, read only)
  assert.equal(sql(`select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'portal' and p.proname in ('site_changes','site_page_changes','site_photo','site_sliders','site_template') and p.provolatile <> 's'`, {tuples: true}), '0'); // stable: they cannot write
  assert.equal(sql(`select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('portal','portal_private') and p.prosecdef and not coalesce(p.proconfig::text like '%search_path=%', false)`, {tuples: true}), '0');
});

test('distinct configurations, quantities, notes and price on request survive the round trip', async () => {
  const rows = await must(rest(north.token, `project_items?project_id=eq.${project.project_id}&order=line_no`));
  assert.deepEqual(rows.map(r => ({id: r.product_id, space: r.space, zone: r.zone, qty: r.qty, note: r.note, cfg: r.cfg})), BOARD);
  assert.deepEqual(rows.map(r => r.unit_list), [812.5, 744, null, null]);
  const asked = await must(rest(north.token, `request_items?request_id=eq.${request.request_id}&order=line_no`));
  assert.deepEqual(asked.map(r => [r.product_id, r.spec, r.qty, r.note, r.unit_list]), rows.map(r => [r.product_id, r.spec, r.qty, r.note, r.unit_list]));
});

test('another company sees nothing and can change nothing, even with the exact ids', async () => {
  for (const path of [`companies?id=eq.${northCo}`, `memberships?company_id=eq.${northCo}`, `projects?id=eq.${project.project_id}`, `project_items?project_id=eq.${project.project_id}`,
    `quote_requests?id=eq.${request.request_id}`, `request_items?request_id=eq.${request.request_id}`, `profiles?id=eq.${north.id}`]) {
    assert.deepEqual(await must(rest(south.token, path)), [], path);
  }
  const tries = [['save_board', {p_company: northCo, p_project: project.project_id, p_name: 'x', p_items: BOARD, p_expected_version: 1, p_save_key: randomUUID()}],
    ['save_board', {p_company: southCo, p_project: project.project_id, p_name: 'x', p_items: BOARD, p_expected_version: 1, p_save_key: randomUUID()}],
    ['submit_quote_request', {p_project: project.project_id, p_expected_version: 1, p_message: '', p_key: randomUUID()}],
    ['post_update', {p_request: request.request_id, p_body: 'hello'}], ['invite_member', {p_company: northCo, p_email: south.email}],
    ['remove_member', {p_company: northCo, p_user: north.id}], ['apply_for_trade', {p_company: northCo, p_kind: 'dealer', p_details: 'x'}]];
  for (const [fn, args] of tries) assert.equal((await rpc(south.token, fn, args)).status, 404, fn);
  assert.equal((await must(rest(south.token, 'companies'))).length, 1, 'only their own company');
});

test('clients cannot see or use anything staff-only', async () => {
  for (const t of ['opportunities', 'internal_notes', 'audit_log']) assert.deepEqual(await must(rest(north.token, t)), [], t);
  for (const [fn, args] of [['claim_request', {p_request: request.request_id}], ['add_internal_note', {p_request: request.request_id, p_body: 'x'}],
    ['save_proposal', {p_request: request.request_id, p_intro: '', p_valid_until: null, p_lines: [], p_expected_version: null}], ['admin_people', {}],
    ['grant_staff_role', {p_user: north.id, p_role: 'admin'}], ['close_opportunity', {p_request: request.request_id, p_won: true, p_note: ''}]]) {
    assert.equal((await rpc(north.token, fn, args)).status, 404, fn);
  }
});

test('nobody can write to a table directly, or give themselves a role or trade access', async () => {
  for (const [path, body] of [['staff_roles', {user_id: north.id, role: 'admin'}], ['memberships', {company_id: southCo, user_id: north.id, role: 'owner'}], ['audit_log', {action: 'fake'}]]) {
    assert.equal((await rest(north.token, path, {method: 'POST', body})).status, 403, path);
    assert.equal((await rest(admin.token, path, {method: 'POST', body})).status, 403, path + ' as admin');
  }
  assert.equal((await rest(north.token, `companies?id=eq.${northCo}`, {method: 'PATCH', body: {kind: 'dealer'}})).status, 403);
  assert.equal((await rest(north.token, `project_items?project_id=eq.${project.project_id}`, {method: 'DELETE'})).status, 403);
  // user metadata is editable by the user, so it must never matter
  await must(auth('/user', {method: 'PUT', token: north.token, body: {data: {role: 'admin', staff: true, company_id: southCo}}}));
  assert.deepEqual(await must(rest(north.token, 'staff_roles')), []);
});

test('guests and unconfirmed addresses get nothing', async () => {
  assert.equal((await rest(null, 'projects')).status, 401);
  assert.equal((await rpc(null, 'create_company', {p_name: 'x'})).status, 401);
  const email = `late.${run}@southbay.test`;
  await must(auth('/signup', {body: {email, password}}));
  assert.equal((await auth('/token?grant_type=password', {body: {email, password}})).status, 400);
});

test('a staff role does nothing until the session has passed two-step sign-in', async () => {
  const oneStep = await signIn(rep.email, password);
  assert.deepEqual(await must(rest(oneStep.access_token, 'quote_requests')), []);
  assert.equal((await rpc(oneStep.access_token, 'claim_request', {p_request: request.request_id})).status, 401);
  assert.deepEqual(await must(rest(oneStep.access_token, 'staff_roles')), [], 'a password alone does not even show the role');
});

test('signing out ends access at once, although the token has not expired', async () => {
  const s = await signIn(south.email, password);
  assert.equal((await must(rest(s.access_token, 'companies'))).length, 1);
  assert.equal((await auth('/logout?scope=local', {token: s.access_token})).status, 204);
  assert.deepEqual(await must(rest(s.access_token, 'companies')), []);
  assert.equal((await rpc(s.access_token, 'create_company', {p_name: 'x'})).status, 401);
});

test('invitations only work for the confirmed address they were sent to', async () => {
  const invite = await must(rpc(north.token, 'invite_member', {p_company: northCo, p_email: northMate.email.toUpperCase()}));
  assert.equal((await rpc(south.token, 'accept_invite', {p_invite: invite})).status, 404);
  await must(rpc(northMate.token, 'accept_invite', {p_invite: invite}));
  assert.equal((await must(rest(northMate.token, 'projects'))).length, 1);
  assert.equal((await rpc(northMate.token, 'invite_member', {p_company: northCo, p_email: south.email})).status, 404, 'members cannot invite');
  await must(rpc(north.token, 'remove_member', {p_company: northCo, p_user: northMate.id}));
  assert.deepEqual(await must(rest(northMate.token, 'projects')), [], 'removal takes effect at once');
  assert.equal((await rpc(north.token, 'remove_member', {p_company: northCo, p_user: north.id})).status, 409, 'the last owner stays');
});

test('saving: retries create one project, unchanged saves keep the version, stale devices cannot overwrite', async () => {
  const key = randomUUID(), args = {p_company: southCo, p_project: null, p_name: 'Lab', p_items: BOARD, p_expected_version: null, p_save_key: key};
  const twice = await Promise.all([must(rpc(south.token, 'save_board', args)), must(rpc(south.token, 'save_board', args))]);
  assert.equal(twice[0].project_id, twice[1].project_id);
  const id = twice[0].project_id, again = {...args, p_project: id, p_expected_version: 1};
  assert.deepEqual(await must(rpc(south.token, 'save_board', again)), {project_id: id, version: 1, changed: false});
  assert.equal((await must(rpc(south.token, 'save_board', {...again, p_items: BOARD.slice(0, 2)}))).version, 2);
  assert.equal((await rpc(south.token, 'save_board', {...again, p_items: BOARD.slice(0, 1)})).status, 409);
  assert.equal((await must(rest(south.token, `project_items?project_id=eq.${id}`))).length, 2);
});

test('hostile board content is refused or stripped', async () => {
  const save = items => rpc(south.token, 'save_board', {p_company: southCo, p_project: null, p_name: 'Bad', p_items: items, p_expected_version: null, p_save_key: randomUUID()});
  for (const bad of [[], 'x', [{...BOARD[0], qty: 0}], [{...BOARD[0], qty: 1.5}], [{...BOARD[0], id: '../x'}], [{...BOARD[0], note: 'x'.repeat(2001)}], [{...BOARD[0], cfg: {...BOARD[0].cfg, unit: -5}}], [{...BOARD[0], cfg: {title: 'no spec'}}]]) {
    assert.equal((await save(bad)).status, 422, JSON.stringify(bad).slice(0, 80));
  }
  const ok = await must(save([{...BOARD[0], cfg: {...BOARD[0].cfg, link: 'javascript:alert(1)', img: 'https://evil.test/x.webp', thumb: 'data:text/html;base64,AAAA', extra: 1}}]));
  const [row] = await must(rest(south.token, `project_items?project_id=eq.${ok.project_id}`));
  for (const k of ['link', 'img', 'thumb', 'extra']) assert.equal(k in row.cfg, false, k);
});

test('one submit makes one request, however often it is sent', async () => {
  const key = randomUUID(), send = k => rpc(north.token, 'submit_quote_request', {p_project: project.project_id, p_expected_version: 1, p_message: '', p_key: k});
  for (const r of await Promise.all([send(key), send(key), send(randomUUID())])) {
    assert.equal(r.status, 200); assert.equal(r.body.request_id, request.request_id); assert.equal(r.body.created, false);
  }
  assert.equal((await must(rest(north.token, 'quote_requests'))).length, 1);
});

test('rep, proposal, client and executive', async () => {
  const rid = request.request_id, items = await must(rest(rep.token, `request_items?request_id=eq.${rid}&order=line_no`));
  assert.equal(items.length, 4, 'an unassigned request is visible to reps');
  assert.deepEqual(await must(rest(rep.token, 'projects')), [], 'but the live board is not');
  const race = await Promise.all([rpc(rep.token, 'claim_request', {p_request: rid}), rpc(rep2.token, 'claim_request', {p_request: rid})]);
  assert.deepEqual(race.map(r => r.status).sort(), [204, 409], 'exactly one rep wins');
  const [mine, other] = race[0].status === 204 ? [rep, rep2] : [rep2, rep];
  assert.deepEqual(await must(rest(other.token, `quote_requests?id=eq.${rid}`)), [], 'other reps lose sight of it');
  assert.equal((await rpc(exec.token, 'claim_request', {p_request: rid})).status, 404, 'executives cannot act');
  assert.equal((await rpc(admin.token, 'claim_request', {p_request: rid})).status, 404, 'admins cannot act');

  await must(rpc(mine.token, 'add_internal_note', {p_request: rid, p_body: 'Margin is thin on Poly'}));
  const lines = items.map((it, i) => ({item: it.id, unit_net: i === 3 ? null : 500 + i, note: ''}));
  assert.equal((await rpc(mine.token, 'save_proposal', {p_request: rid, p_intro: '', p_valid_until: null, p_lines: lines.slice(1), p_expected_version: null})).status, 422, 'every line must be covered');
  const draft = await must(rpc(mine.token, 'save_proposal', {p_request: rid, p_intro: 'Thanks', p_valid_until: null, p_lines: lines, p_expected_version: null}));
  assert.deepEqual(await must(rest(north.token, 'proposals?select=id')), [], 'the client cannot see a draft');
  assert.deepEqual(await must(rest(north.token, 'proposal_items')), []);
  await must(rpc(mine.token, 'send_proposal', {p_proposal: draft.proposal_id, p_expected_version: 1}));
  await must(rpc(mine.token, 'send_proposal', {p_proposal: draft.proposal_id, p_expected_version: 1}));
  await must(rpc(mine.token, 'post_update', {p_request: rid, p_body: 'Your proposal is ready'}));

  assert.equal((await must(rest(north.token, 'proposals?select=id,status'))).length, 1);
  assert.deepEqual((await must(rest(north.token, 'proposal_items'))).map(l => l.unit_net).sort(), [500, 501, 502, null].sort(), 'price on request stays null');
  assert.deepEqual((await must(rest(north.token, 'request_updates?select=body,from_staff'))), [{body: 'Your proposal is ready', from_staff: true}]);
  assert.equal((await rest(north.token, 'request_updates?select=author_id')).status, 403, 'staff ids stay private');
  assert.deepEqual(await must(rest(north.token, 'internal_notes')), []);
  assert.deepEqual(await must(rest(south.token, 'proposals?select=id')), []);
  const [o] = await must(rest(exec.token, `opportunities?request_id=eq.${rid}`));
  assert.equal(o.stage, 'proposal'); assert.equal(o.assigned_to, mine.id);
  assert.deepEqual(await must(rest(exec.token, 'audit_log')), [], 'audit history is for admins');
  assert.deepEqual(await must(rest(admin.token, `quote_requests?id=eq.${rid}`)), [], 'admin access is not sales access');
  const log = await must(rest(admin.token, `audit_log?company_id=eq.${northCo}`));
  for (const a of ['company.created', 'project.created', 'request.submitted', 'request.claimed', 'proposal.sent']) assert.ok(log.some(l => l.action === a), a);
});

test('staff access: two-step sign-in first, never your own, and changes are logged', async () => {
  assert.equal((await rpc(admin.token, 'grant_staff_role', {p_user: south.id, p_role: 'rep'})).status, 409, 'no two-step sign-in yet');
  assert.equal((await rpc(admin.token, 'grant_staff_role', {p_user: admin.id, p_role: 'executive'})).status, 403);
  assert.equal((await rpc(admin.token, 'revoke_staff_role', {p_user: admin.id, p_role: 'admin'})).status, 403);
  await must(rpc(admin.token, 'grant_staff_role', {p_user: exec.id, p_role: 'rep'}));
  await must(rpc(admin.token, 'revoke_staff_role', {p_user: exec.id, p_role: 'rep'}));
  assert.equal((await must(rest(admin.token, `audit_log?entity_id=eq.${exec.id}`))).length, 2);
});

test('trade access is granted by an admin, not by applying', async () => {
  const app = await must(rpc(south.token, 'apply_for_trade', {p_company: southCo, p_kind: 'dealer', p_details: 'Resale licence on file'}));
  assert.equal((await must(rest(south.token, 'companies')))[0].kind, 'client');
  assert.equal((await rpc(south.token, 'review_trade_application', {p_application: app, p_approve: true, p_note: ''})).status, 404);
  await must(rpc(admin.token, 'review_trade_application', {p_application: app, p_approve: true, p_note: ''}));
  assert.equal((await must(rest(south.token, 'companies')))[0].kind, 'dealer');
});

test('the audit log cannot be rewritten, even by the database owner role', () => {
  assert.throws(() => sql(`delete from portal.audit_log`));
  assert.throws(() => sql(`update portal.audit_log set action = 'x'`));
});
