// What the review of each role's pages asked for: no made-up zeros, one status for one request, and a word after saving.
// Worked out from records alone. No stack needed.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {priceToday, quotes} from '../server/dealer-views.mjs';
import {requestBadge} from '../server/home.mjs';
import {commission, forecast, pipeline} from '../server/sales.mjs';
import {commissionPage, forecastPage} from '../server/sales-views.mjs';
import {saidFor, saidIn, saidText} from '../server/said.mjs';
import {admin, proposalView} from '../server/views.mjs';

const NOW = Date.parse('2026-12-23T20:00:00Z'), ID = '00000000-0000-4000-8000-000000000001', text = x => String(x).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const cat = {product: id => ({name: id, maker: id === 'a' ? 'A' : 'B'}), space: () => '', on: () => cat};
const sold = (product_id, o = {}) => ({request_id: 'q1', number: 1, reference: 'S-1', placed_on: '2026-11-01', delivered_on: '2026-11-20', product_id, qty: 2, unit_net: 100, ...o});
const rules = {confirmed: true, chance_new: 10, chance_talking: 20, chance_specified: 40, chance_quoted: 50, chance_approved: 90};
const deal = (id, o = {}) => ({id, number: 1, name: id, owner_id: 'me', stage: 'new', value: null, next_on: null, created_at: '2026-12-01T00:00:00Z', ...o});

test('commission without a rate is not known, never $0, and names the maker', () => {
  const page = (rates, isAdmin = true) => text(commissionPage({admin: isAdmin, c: commission({cat, now: NOW, payments: [], rates, lines: [sold('a')]})}));
  const none = page([]); assert.match(none, /A has no rate\. 1 order with \$200 in net sales is not in the amounts below/); assert.match(none, /Not known Expected/); assert.match(none, /Not known Still owed/); assert.match(none, /Not known Overdue/); assert.doesNotMatch(none, /\$0 (Expected|Still owed|Overdue)/);
  assert.match(page([], false), /Only an admin can set it/);
  const terms = page([{maker: 'A', effective_from: '2026-01-01', percent: '5', pays_after_days: null}]); assert.match(terms, /\$10 Expected/); assert.match(terms, /Not known Overdue/); assert.match(terms, /1 delivered order can’t be checked for overdue payment/);
  const late = page([{maker: 'A', effective_from: '2026-01-01', percent: '5', pays_after_days: 10}]); assert.match(late, /\$10 Overdue/); assert.doesNotMatch(late, /Not known|has no rate/);
});
test('the forecast counts every project, and says so when nobody set a date', () => {
  const see = deals => { const items = pipeline({deals, rules, now: NOW}), f = forecast(items, NOW); return {f, page: text(forecastPage({items, f, rules, names: new Map()}))}; };
  const bare = see([deal('x', {value: 100}), deal('y')]); assert.match(bare.page, /No open project has a decision date/); assert.doesNotMatch(bare.page, /December 2026/);
  const some = see([deal('x', {value: 100, expected_close: '2026-12-30'}), deal('y')]); assert.equal(some.f.months.find(m => m.key === 'none').n, 1); assert.match(some.page, /No decision date 1 No value yet/); assert.equal(some.f.months.reduce((n, m) => n + m.n, 0), some.f.n);
});
test('an approved project is not asked for a decision date', () => {
  const request = {id: 'r', number: 1, project_name: 'P', company_name: 'C', submitted_at: '2026-12-01T00:00:00Z', items_revision: 1, request_items: [], request_updates: [], opportunities: {assigned_to: 'me', stage: 'proposal'}, proposals: [{status: 'sent', proposal_items: [], proposal_decisions: [{decision: 'approved'}]}]};
  const [i] = pipeline({requests: [request], rules, now: NOW}); assert.equal(i.stage, 'approved'); assert.ok(!i.missing.includes('decision date'));
});
test('a request says “Changes asked” everywhere once the client asked for changes', () => {
  const r = decision => ({status: 'proposal_ready', proposals: [{status: 'sent', proposal_decisions: decision ? [{decision}] : []}]});
  assert.match(text(requestBadge(r())), /Proposal ready/); assert.match(text(requestBadge(r('changes'))), /Changes asked/); assert.match(text(requestBadge(r('declined'))), /Declined/); assert.match(text(requestBadge({...r('declined'), status: 'closed'})), /Closed/);
});
test('a proposal shows what each line adds up to, and how it ended instead of “Current”', () => {
  const p = {revision: 2, status: 'sent', sent_at: '2026-12-01T00:00:00Z', proposal_items: [{request_item_id: 'l', unit_net: 268}]}, lines = [{id: 'l', product_id: 'a', qty: 24}];
  const open = text(proposalView(p, lines, cat)); assert.match(open, /Current/); assert.match(open, /24 for \$6,432/); assert.doesNotMatch(text(proposalView(p, lines, cat, false, ['Declined', ''])), /Current/);
});
test('the price that moved is found the way the database finds it', () => {
  const plan = (o, ...rates) => ({status: 'active', effective_from: '2026-01-01', effective_to: null, quote_id: null, approved_at: '2026-01-01', price_rates: rates.map(([spec, unit_net]) => ({product_id: 'a', spec, unit_net})), ...o}), l = {product_id: 'a', spec: 'S1'}, at = (...s) => priceToday(l, s, 'q', '2026-06-01');
  assert.equal(at(plan({}, [null, 5], ['S1', 7])), 7); assert.equal(at(plan({}, ['S1', 7]), plan({effective_from: '2026-05-01'}, ['S1', 8])), 8); assert.equal(at(plan({}, ['S1', 7]), plan({quote_id: 'q'}, [null, 9])), 9);
  assert.equal(at(plan({}, ['S1', 7]), plan({quote_id: 'other'}, ['S1', 9])), 7); assert.equal(at(plan({effective_to: '2026-05-31'}, ['S1', 7])), null); assert.equal(at(plan({status: 'withdrawn'}, ['S1', 7])), null); assert.equal(at(plan({}, ['S2', 7])), null);
});
test('the quote list shows when a customer quote runs out', () => {
  const q = (valid_until, outcome = 'open') => ({id: ID, name: 'Q', number: 1, outcome, updated_at: '2026-01-01T00:00:00Z', dealer_quote_revisions: [{status: 'issued', revision: 1, valid_until, dealer_quote_lines: []}]}), page = (...rows) => text(quotes({company: {id: ID, name: 'D', kind: 'dealer'}, rows, projects: []}));
  assert.match(page(q('2020-01-01')), /Jan 1, 2020 Expired/); assert.doesNotMatch(page(q('2020-01-01', 'won')), /Expired/); assert.doesNotMatch(page(q('2999-01-01')), /Expired/);
});
test('no role is chosen for the admin in advance', () => {
  const s = String(admin({ctx: {user: {id: 'me'}}, people: [{user_id: 'x', email: 'x@example.test', roles: [], has_mfa: true, confirmed: true}], apps: [], companies: new Map(), trade: [], dealers: ''})); assert.match(s, /<select name="role" required[^>]*><option value="">Choose a role/); assert.match(s, /What each role can do/);
});
test('a word after saving: only from the list, only a name in the browser', () => {
  const says = path => saidText(saidFor(path)); assert.match(says(`/portal/team/r/${ID}/note`), /Only the Cal team/); assert.match(says(`/portal/admin/prices/${ID}/withdraw`), /Withdrawn/); assert.match(says(`/portal/c/${ID}/people/invite`), /No email is sent/);
  for (const path of ['/portal/theme', '/portal/logout', `/portal/team/leads/${ID}/find`, `/portal/c/${ID}/quotes/${ID}/issue`, `/portal/team/r/${ID}/note/x`]) assert.equal(saidFor(path), '');
  const cookie = c => saidIn({headers: {cookie: c}}); assert.equal(cookie('a=1; cal_portal_said=noted; b=2'), 'noted'); assert.equal(saidText(cookie('cal_portal_said=<b>x</b>')), ''); assert.equal(saidText(cookie('cal_portal_said=made-up')), ''); assert.equal(saidText(cookie('')), '');
});
test('what is already ordered stays out of the estimate and is shown on its own', () => {
  const items = [{open: true, value: 100, weighted: 50, stage: 'quoted'}, {open: true, value: 40, weighted: 36, stage: 'approved', ordered: true}], f = forecast(items, NOW);
  assert.deepEqual([f.n, f.value, f.weighted, f.ordered.n, f.ordered.value], [1, 100, 50, 1, 40]); assert.equal(f.stages.reduce((n, s) => n + s.weighted, 0), f.weighted);
});
