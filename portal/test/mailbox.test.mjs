// Connected mailboxes: where an email belongs, what is asked of Google and Microsoft, and who may read or change what.
import {after, before, test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {fakeMail} from './fake-mail.mjs';
import {createPerson, enrolMfa, must, rest, rpc} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';
import {EXPECTED, validate, validateHosted} from '../server/config.mjs';
import {allowed, book, mailReader, match, sealer, sort} from '../server/mailbox.mjs';
import {people, providers} from '../server/mailbox-providers.mjs';
import {firstReply} from '../server/sales.mjs';

const at = (minutes = 0) => new Date(Date.now() - minutes * 60000).toISOString(), me = 'rae@calergo.example';
const places = book({requests: [{id: 'r1', number: 1001, project_name: 'Harbor Clinic', requester_email: 'Dana@bayline.example', status: 'in_review', orders: {reference: 'SO-558102'}}, {id: 'r2', number: 1002, project_name: 'Tide House', requester_email: 'dana@bayline.example', status: 'submitted', orders: null}],
  deals: [{id: 'd1', number: 3001, name: 'Alder Labs', contact: 'Sam Oak, sam@alder.example, 555 0100', stage: 'talking'}, {id: 'd2', number: 3002, name: 'Lobby', contact: 'kim@gmail.com', stage: 'talking'}],
  accounts: [{id: 'a1', name: 'Fern Studio', email: 'lee@fern.example'}], leads: [{id: 'l1', org: 'Quarry Bio', contacts: [{email: 'office@quarry.example'}]}]});
const goes = (address, subject) => { const m = match({address, subject}, places); return m.to?.id || m.maybe.map(p => p.id); };
const mail = o => ({id: 'm' + randomBytes(4).toString('hex'), thread: 't' + randomBytes(4).toString('hex'), message_id: '', at: at(5), sent: false, from: {name: 'Dana', address: 'dana@bayline.example'}, to: [{name: '', address: me}], subject: 'Hello', bulk: false, link: '', ...o});

test('an email is filed by itself only when there is no doubt', () => {
  assert.equal(goes('sam@alder.example', 'Chairs'), 'd1'); assert.equal(goes('lee@fern.example', 'Samples'), 'a1'); assert.equal(goes('office@quarry.example', 'Hi'), 'l1');
  assert.deepEqual(goes('dana@bayline.example', 'A question'), ['r1', 'r2']); assert.equal(goes('dana@bayline.example', 'Re: Tide House, two more stools'), 'r2'); assert.equal(goes('dana@bayline.example', 'Quote 1001'), 'r1');
  assert.equal(goes('orders@maker.example', 'Acknowledgment SO-558102'), 'r1'); assert.equal(goes('eve@bayline.example', 'Request #1001'), 'r1'); // same company, right number
  assert.deepEqual(goes('stranger@odd.example', 'Request 1001'), ['r1']); assert.deepEqual(goes('new@alder.example', 'Hello'), ['d1']); assert.deepEqual(goes('other@gmail.com', 'Hello'), []); assert.deepEqual(goes('stranger@odd.example', 'Invoice 10015581'), []);
});
test('mail inside Cal, newsletters and private words are left out', () => {
  const s = o => sort(mail(o), {address: me, places});
  assert.equal(s({from: {address: 'boss@calergo.example'}}), null); assert.equal(s({from: {address: 'news@x.example'}, bulk: true}), null); assert.equal(s({from: {address: 'no-reply@x.example'}}), null);
  assert.equal(s({from: {address: 'no-reply@maker.example'}, subject: 'Order SO-558102 shipped'}).to, 'r1');
  const p = s({from: {name: 'Sam', address: 'sam@alder.example'}, subject: 'Your commission'}); assert.equal(p.private, true); assert.equal(p.to, undefined);
  assert.equal(s({from: {address: 'sam@alder.example'}, subject: 'Private office desks, medical center'}).private, false);
  assert.equal(s({sent: true, from: {address: me}, to: [{address: 'boss@calergo.example'}, {name: 'Sam', address: 'sam@alder.example'}]}).address, 'sam@alder.example'); assert.equal(s({sent: true, from: {address: me}, to: [{address: 'boss@calergo.example'}]}), null);
  assert.ok(sort(mail({from: {address: 'kim@gmail.com'}}), {address: 'artist@gmail.com', places}), 'a shared mail domain is not a company');
});
test('names, commas and quotes in an address line', () => assert.deepEqual(people('"Cole, Dana" <Dana@X.example>, sam@y.example, broken, Lee <lee@z.example>'), [{name: 'Cole, Dana', address: 'dana@x.example'}, {name: '', address: 'sam@y.example'}, {name: 'Lee', address: 'lee@z.example'}]));
test('a key opens only for its own person and provider', () => {
  const s = sealer('x'.repeat(40)), k = s.seal('refresh', 'u1', 'google'); assert.doesNotMatch(k, /refresh/); assert.equal(s.open(k, 'u1', 'google'), 'refresh');
  for (const [u, p] of [['u2', 'google'], ['u1', 'microsoft']]) assert.throws(() => s.open(k, u, p), e => e.kind === 'reconnect'); assert.throws(() => sealer('y'.repeat(40)).open(k, 'u1', 'google'));
});
test('connections are optional, need every value, and name who may connect', () => {
  const env = {CAL_PORTAL_ORIGIN: 'https://portal.example', CAL_SUPABASE_REF: 'a'.repeat(20), CAL_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_' + 'x'.repeat(30), CAL_COOKIE_KEY: 'c'.repeat(40), CAL_INSTANCE_ID: 'd'.repeat(40), PORT: '1'}, of = more => validateHosted({...env, ...more}).mail;
  assert.deepEqual(of({}), {allowed: [], test: '', google: null, microsoft: null}); assert.equal(of({CAL_MICROSOFT_ID: 'a', CAL_MICROSOFT_SECRET: 'b'}).microsoft, null); assert.equal(of({CAL_MAIL_TEST: 'http://127.0.0.1:4815'}).test, '');
  assert.deepEqual(of({CAL_GOOGLE_ID: 'a', CAL_GOOGLE_SECRET: 'b', CAL_MAIL_ALLOWED: 'Cal.example, x@y.example,*'}).allowed, []); assert.deepEqual(of({CAL_MAIL_ALLOWED: 'Cal.example,x@y.example,*'}).allowed, ['cal.example', 'x@y.example']);
  assert.ok(allowed(['cal.example', 'x@y.example'], 'rae@cal.example')); assert.ok(allowed(['x@y.example'], 'x@y.example')); for (const a of ['z@y.example', 'rae@notcal.example', 'rae@cal.example.evil']) assert.equal(allowed(['cal.example', 'x@y.example'], a), false);
  const local = {...EXPECTED, CAL_DB_PASSWORD: 'a'.repeat(40), CAL_JWT_SECRET: 'b'.repeat(40), CAL_COOKIE_KEY: 'c'.repeat(40), CAL_INSTANCE_ID: 'd'.repeat(40)}; assert.throws(() => validate({...local, CAL_MAIL_TEST: 'https://mail.example'}), /this machine/);
});
test('an email that Cal sent counts as the first reply to a request, one from before it does not', () => {
  const r = emails => firstReply({submitted_at: '2026-12-22T10:00:00+00:00', request_updates: [], proposals: [], emails}); assert.equal(r([{sent: false, at: '2026-12-22T11:00:00+00:00'}, {sent: true, at: '2026-12-21T11:00:00+00:00'}]), null); assert.equal(r([{sent: true, at: '2026-12-22T12:00:00+00:00'}]), '2026-12-22T12:00:00+00:00');
});

let fake, base, src; const box = [mail({id: 'a', at: at(60)}), mail({id: 'b', at: at(90), sent: true, from: {address: me}, to: [{address: 'sam@alder.example'}]}), mail({id: 'c', at: at(60 * 24 * 40)})];
before(async () => { fake = fakeMail({pageSize: 2}); base = await fake.listen(); fake.boxes.set(me, box); src = providers({google: {id: 'gid', secret: 'gsecret'}, microsoft: {id: 'mid', secret: 'msecret', tenant: 'cal'}, test: base}); });
after(() => fake.close());
for (const name of ['google', 'microsoft']) test(`${name}: only the smallest permission is asked for, and only new mail is read`, async () => {
  const {createHash} = await import('node:crypto'), verifier = 'v'.repeat(43), url = new URL(src[name].signIn({state: 's', back: 'http://back.example/x', challenge: createHash('sha256').update(verifier).digest('base64url')})), scope = url.searchParams.get('scope');
  assert.match(scope, name === 'google' ? /gmail\.metadata$/ : /Mail\.ReadBasic$/); assert.doesNotMatch(scope, /send|write|modify|readonly|mail\.google\.com|Mail\.Read( |$)/i); assert.doesNotMatch(String(url), /secret|vvvv/);
  fake.state.next = me; const back = new URL((await fetch(url, {redirect: 'manual'})).headers.get('location')); assert.equal(back.searchParams.get('state'), 's');
  await assert.rejects(src[name].open({code: 'wrong', verifier, back: 'http://back.example/x'}), e => e.kind === 'reconnect');
  const got = await src[name].open({code: back.searchParams.get('code'), verifier, back: 'http://back.example/x'}); assert.equal(got.address, me);
  const {access, refresh} = await src[name].renew(got.refresh); assert.equal(refresh === got.refresh, name === 'google'); fake.calls.length = 0;
  const {mails, capped} = await src[name].read(access, Date.now() - 864e5, me); assert.deepEqual(mails.map(m => [m.id, m.sent, m.from.address]), [['a', false, 'dana@bayline.example'], ['b', true, me]]); assert.equal(capped, false); assert.match(mails[0].link, /^https:\/\/(mail\.google\.com|outlook\.office365\.com)\//);
  assert.ok(fake.calls.every(c => c.method === 'GET')); assert.ok(fake.calls.every(c => !/body|full|raw/i.test(JSON.stringify(c.query))));
  if (src[name].revoke) await src[name].revoke(refresh); else fake.keys.delete(refresh); await assert.rejects(src[name].renew(refresh), e => e.kind === 'reconnect');
});

let rae, rio, eli, ada, ana, ids;
before(async () => {
  const run = randomBytes(3).toString('hex'), make = w => createPerson({email: `${w}.${run}@mailbox.test`, password: randomBytes(12).toString('hex'), name: w});
  ana = await make('ana'); [rae, rio, eli, ada] = await Promise.all(['rae', 'rio', 'eli', 'ada'].map(async w => enrolMfa(await make(w))));
  sql(`insert into portal.staff_roles (user_id, role) values ('${rae.id}', 'rep'), ('${rio.id}', 'rep'), ('${eli.id}', 'executive'), ('${ada.id}', 'admin')`);
  const deal = (who, name, contact) => must(rpc(who.token, 'add_deal', {p_name: name, p_company_name: '', p_contact: contact, p_source: 'phone', p_details: 'x', p_value: null, p_close: null, p_next_step: '', p_next_on: null, p_account: null, p_lead: null, p_mine: true, p_key: randomUUID()}));
  ids = {mine: await deal(rae, 'Alder ' + run, 'sam@alder.example'), theirs: await deal(rio, 'Rio ' + run, 'kim@rio.example'), firm: await must(rpc(rae.token, 'save_account', {p_account: null, p_name: 'Fern ' + run, p_kind: 'design', p_contact: 'Lee', p_email: `lee@${run}.example`, p_phone: '', p_city: '', p_about: '', p_every: 30, p_next_on: null, p_expected_version: null, p_key: randomUUID()})), domain: run + '.example'};
});
const row = o => ({id: 'x' + randomBytes(5).toString('hex'), thread: 'y' + randomBytes(5).toString('hex'), message_id: '', sent: false, name: 'Sam', address: 'sam@alder.example', subject: 'Chairs', at: at(1), link: '', private: false, ...o});
const link = async (p, address = me) => { await must(rpc(p.token, 'connect_mailbox', {p_provider: 'google', p_address: address, p_sealed: 's'.repeat(60)})); return (await must(rest(p.token, `mailboxes?user_id=eq.${p.id}`)))[0].connected_at; };
const save = (p, when, rows) => rpc(p.token, 'save_mail', {p_connected: when, p_rows: rows, p_read_to: at(), p_capped: false}), settle = (p, id, what, to = null) => rpc(p.token, 'settle_email', {p_id: id, p_do: what, p_to: to}), seen = async (p, q) => must(rest(p.token, `emails?${q}&select=id,subject,state,deal_id,account_id&order=at`));

test('only a rep connects a mailbox, only they get its key back, and it is not in any table they can read', async () => {
  for (const p of [eli, ada, ana]) assert.equal((await rpc(p.token, 'connect_mailbox', {p_provider: 'google', p_address: me, p_sealed: 's'.repeat(60)})).status, 404); assert.ok([401, 403].includes((await rpc(null, 'disconnect_mailbox')).status));
  await link(rae); assert.equal((await must(rpc(rae.token, 'start_mail_read', {p_wait: 300}))).sealed, 's'.repeat(60)); assert.equal(await must(rpc(rae.token, 'start_mail_read', {p_wait: 300})), null, 'not twice in five minutes');
  assert.equal(await must(rpc(rio.token, 'start_mail_read', {p_wait: 15})), null); assert.equal((await must(rest(rio.token, 'mailboxes'))).length, 0); assert.ok((await must(rest(ada.token, 'mailboxes'))).some(b => b.user_id === rae.id)); assert.equal((await must(rest(eli.token, 'mailboxes'))).length, 0);
  assert.ok((await rest(rae.token, 'mailbox_keys')).status >= 400); assert.ok((await rest(rae.token, 'mailboxes', {method: 'POST', body: {user_id: rae.id}})).status >= 400); assert.ok((await rest(rae.token, 'emails', {method: 'DELETE'})).status >= 400);
});
test('filed emails follow the record’s own rules; the rest is seen by the owner alone', async () => {
  const when = await link(rae), a = row({kind: 'deal', to: ids.mine, why: 'Known.'}), b = row({subject: 'Loose'}), c = row({subject: 'Secret', private: true}), d = row({subject: 'Not hers', kind: 'deal', to: ids.theirs});
  assert.equal(await must(save(rae, when, [a, b, c, d])), 4); assert.equal(await must(save(rae, when, [a, b, c, d])), 0); assert.equal(await must(save(rae, '2020-01-01', [row()])), 0, 'an older connection saves nothing');
  const own = await seen(rae, `owner_id=eq.${rae.id}`); assert.deepEqual(own.map(e => e.state).sort(), ['filed', 'private', 'unfiled', 'unfiled']);
  assert.deepEqual((await seen(eli, `owner_id=eq.${rae.id}`)).map(e => e.subject), ['Chairs']); for (const p of [rio, ada, ana]) assert.equal((await seen(p, `owner_id=eq.${rae.id}`)).length, 0);
  const loose = own.find(e => e.subject === 'Loose').id; for (const p of [rio, eli, ada, ana]) assert.equal((await settle(p, loose, 'ignore')).status, 404); assert.equal((await settle(rae, loose, 'deal', ids.theirs)).status, 422); assert.equal((await settle(rae, loose, 'sell')).status, 422);
  await must(settle(rae, own.find(e => e.subject === 'Not hers').id, 'ignore')); assert.equal((await seen(rae, `owner_id=eq.${rae.id}&state=eq.unfiled`)).length, 0, 'everything unfiled from a skipped address goes');
  await must(save(rae, when, [row({subject: 'Again'})])); assert.equal((await seen(rae, `subject=eq.Again&owner_id=eq.${rae.id}`)).length, 0); await must(rpc(rae.token, 'stop_ignoring', {p_address: 'sam@alder.example'})); await must(save(rae, when, [row({subject: 'Again'})])); assert.equal((await seen(rae, `subject=eq.Again&owner_id=eq.${rae.id}`)).length, 1);
});
test('a sent email is a reply and a check-in, once a day, and taking it off undoes that', async () => {
  const when = await link(rae), deal = async () => (await must(rest(rae.token, `deals?id=eq.${ids.mine}`)))[0], log = async c => (await must(rest(rae.token, `contact_log?${c}&how=eq.email`))).length, firm = async () => (await must(rest(rae.token, `accounts?id=eq.${ids.firm}`)))[0];
  assert.equal((await deal()).replied_at, null); const s = row({sent: true, subject: 'Reply', at: at()}); await must(save(rae, when, [s, row({sent: true, subject: 'Second', at: at(), kind: 'deal', to: ids.mine})].map(r => ({kind: 'deal', to: ids.mine, ...r})))); assert.ok((await deal()).replied_at); assert.equal(await log(`deal_id=eq.${ids.mine}`), 1);
  for (const e of await seen(rae, `deal_id=eq.${ids.mine}&sent=is.true`)) await must(settle(rae, e.id, 'unfile')); assert.equal((await deal()).replied_at, null); assert.equal(await log(`deal_id=eq.${ids.mine}`), 0);
  const was = (await firm()).next_on; await must(save(rae, when, [row({sent: true, subject: 'Firm', address: 'lee@' + ids.domain, at: at(), kind: 'account', to: ids.firm})])); assert.ok((await firm()).next_on > was); const [f] = await seen(rae, `account_id=eq.${ids.firm}`); await must(settle(rae, f.id, 'private')); assert.equal((await firm()).next_on, was);
});
test('a conversation stays together, and the owner’s decision is not undone by the rules', async () => {
  const when = await link(rae), t = 'thread' + randomBytes(4).toString('hex'), first = row({thread: t, subject: 'T1', address: 'x@new.example'}); await must(save(rae, when, [first])); const [e] = await seen(rae, `thread=eq.${t}`); await must(settle(rae, e.id, 'deal', ids.mine)); await must(save(rae, when, [row({thread: t, subject: 'T2', address: 'x@new.example'})])); assert.deepEqual((await seen(rae, `thread=eq.${t}`)).map(x => x.deal_id), [ids.mine, ids.mine]);
  await must(settle(rae, e.id, 'unfile')); await must(save(rae, when, [{...first, kind: 'deal', to: ids.mine}])); assert.equal((await seen(rae, `id=eq.${e.id}`))[0].state, 'unfiled');
});
test('disconnecting, an admin’s disconnect and losing the role each end the reading and delete what was not filed', async () => {
  const ends = {self: () => rpc(rio.token, 'disconnect_mailbox'), admin: () => rpc(ada.token, 'admin_disconnect_mailbox', {p_user: rio.id}), role: () => rpc(ada.token, 'revoke_staff_role', {p_user: rio.id, p_role: 'rep'})}, count = w => sql(`select (select count(*) from portal_private.mailbox_keys where user_id = '${rio.id}') || ',' || (select count(*) from portal.emails where owner_id = '${rio.id}' and state <> 'filed') || ',' || (select count(*) from portal.emails where owner_id = '${rio.id}' and state = 'filed')`, {tuples: true});
  assert.equal((await rpc(rae.token, 'admin_disconnect_mailbox', {p_user: rio.id})).status, 404); let filed = 0;
  for (const [name, end] of Object.entries(ends)) { const when = await link(rio, 'rio@calergo.example'); await must(save(rio, when, [row(), row({private: true}), row({address: 'kim@rio.example', kind: 'deal', to: ids.theirs})])); assert.equal(count(), `1,2,${++filed}`, name); await must(end()); assert.equal(count(), `0,0,${filed}`, name); }
});
const said = [];
test('the reader keeps a renewed key, files what it can, looks again at what was left over, and says when it can’t', async t => {
  t.mock.method(console, 'error', (...a) => said.push(a.join(' '))); const {backend} = await import('../server/backend.mjs'), {cfg} = await import('../scripts/local-client.mjs'), api = backend(cfg), seal = sealer(cfg.cookieKey), ctx = {token: rae.token, staff: ['rep'], user: {id: rae.id}}, address = `rae@${ids.domain}`, reader = mailReader({api, sources: src, seal});
  const key = 'refresh-start' + '-'.repeat(40); fake.keys.set(key, address); await must(rpc(rae.token, 'disconnect_mailbox')); await must(rpc(rae.token, 'connect_mailbox', {p_provider: 'microsoft', p_address: address, p_sealed: seal.seal(key, rae.id, 'microsoft')}));
  fake.boxes.set(address, [mail({id: 'n1', at: at(3), from: {name: 'Sam', address: 'sam@alder.example'}, subject: 'Desks'}), mail({id: 'n2', at: at(2), from: {name: 'Nia', address: 'nia@later.example'}, subject: 'New here'})]);
  const [n, same] = await Promise.all([reader.now(ctx), reader.now(ctx)]); assert.deepEqual([n, same], [2, 2], said.join()); assert.equal(fake.keys.has(key), false); assert.deepEqual((await seen(rae, `provider_id=in.(n1,n2)&owner_id=eq.${rae.id}`)).map(e => e.state), ['filed', 'unfiled']);
  await must(rpc(rae.token, 'add_deal', {p_name: 'Later', p_company_name: '', p_contact: 'nia@later.example', p_source: 'email', p_details: 'x', p_value: null, p_close: null, p_next_step: '', p_next_on: null, p_account: null, p_lead: null, p_mine: true, p_key: randomUUID()}));
  const again = () => sql(`update portal.mailboxes set tried_at = null where user_id = '${rae.id}'`); again(); assert.equal(await reader.now(ctx), 0); assert.equal((await seen(rae, `provider_id=eq.n2&owner_id=eq.${rae.id}`))[0].state, 'filed');
  fake.keys.clear(); again(); assert.equal(await reader.now(ctx), null); assert.equal((await must(rest(rae.token, `mailboxes?user_id=eq.${rae.id}`)))[0].problem, 'reconnect'); again(); assert.equal(await must(rpc(rae.token, 'start_mail_read', {p_wait: 15})), null, 'it stops asking');
  assert.equal(mailReader({api, sources: {}, seal}).behind(ctx), null); assert.equal(reader.behind({...ctx, staff: ['executive']}), null);
});
