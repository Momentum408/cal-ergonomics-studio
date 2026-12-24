// Draws the portal's pages from made-up data, with the same view and style code the portal uses. No Docker, database,
// account or server: it writes plain files to portal/.tmp/preview. Open index.html there, or add pictures of each page:
//   node portal/scripts/preview.mjs                 pages only
//   node portal/scripts/preview.mjs --shots         also desktop, phone (390 and 320 wide) and print pictures (needs Playwright)
//   node portal/scripts/preview.mjs --site [--leads=leads.json]   one page to publish, in portal/.tmp/site, with that file's leads
// It shows how pages look. Signing in, saving, permissions and privacy only exist in the running portal and its tests.
import {cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {catalogue} from '../server/catalogue.mjs';
import {html} from '../server/html.mjs';
import {page} from '../server/layout.mjs';
import * as v from '../server/views.mjs';
import * as d from '../server/design-views.mjs';
import * as s from '../server/dealer-views.mjs';
import * as h from '../server/home.mjs';
import * as w from '../server/service-views.mjs';
import * as k from '../server/lead-views.mjs';
import {reach} from '../server/outreach.mjs';
import {searches} from '../server/linkedin.mjs';
import * as m from '../server/email-views.mjs';
import {suggest} from '../server/email.mjs';
import * as t from '../server/sales.mjs';
import * as u from '../server/sales-views.mjs';
import {ordersPage} from '../server/order-views.mjs';
import {accessLog} from '../server/access.mjs';
import {agentList, agentPage} from '../server/agents.mjs';
import * as past from '../server/memory.mjs';
import {systemPage} from '../server/system.mjs';
import * as x from '../test/fixtures-preview.mjs';

const site = fileURLToPath(new URL('../../', import.meta.url)), out = fileURLToPath(new URL('../.tmp/preview/', import.meta.url)), cat = catalogue(site);
rmSync(out, {recursive: true, force: true}); mkdirSync(out, {recursive: true});
const {client, studio, dealer, who} = x, C = `/portal/c/${client.id}`, S = `/portal/c/${studio.id}`, D = `/portal/c/${dealer.id}`, names = new Map([[client.id, client.name], [studio.id, studio.name], [dealer.id, dealer.name], [x.application.company_id, 'Fjord Design (example)']]);
const byId = new Map(x.schedules.map(p => [p.id, p])), picks = {a: 'spec:' + x.specs[0].id, b: 'spec:' + x.specs[1].id, c: 'product:werksy', d: ''}, project = [x.project], q = `${D}/quotes/${x.quote.id}`;
const leadFile = process.argv.find(a => a.startsWith('--leads='))?.slice(8), leads = leadFile ? JSON.parse(readFileSync(leadFile, 'utf8')).leads : x.leads, leadNow = leadFile ? Date.now() : x.now;
const H = x.homes, blank = company => ({company, projects: [], requests: [], next: [], cat}), next = k => [...k === 'client' ? h.serviceNext({base: C, rows: [x.loan, x.claim], seen: new Map(), now: x.now}) : k === 'rep' ? h.serviceNext({base: '/portal/team', rows: [x.loan, x.claim], seen: new Map(), staff: true, me: who.rep.user.id, now: x.now}) : [], ...({client: h.clientNext, designer: h.designNext, dealer: h.dealerNext, rep: h.repNext})[k](H[k])];
const newStudio = h.designPart({company: studio, asked: [], boards: [], specs: 0}), newDealer = h.dealerPart({company: dealer, quotes: []}), repCounts = [[3, 'Waiting for a first reply', '/portal/team/inbox'], [2, 'Without a rep', '/portal/team/inbox'], [4, 'Your open projects', '/portal/team/pipeline'], [2, 'Check-ins due', '/portal/team/checkins'], [1, 'Samples and files open', '/portal/team/samples'], [2, 'Loans and claims open', '/portal/team/service'], [1, 'Dealer quotes waiting', '/portal/team/dealers']];
const adminParts = {apps: [x.application], companies: names, schedules: [x.waiting, ...x.schedules], dealers: [dealer], accounts: new Map(), now: x.now}, roster = apps => ({ctx: who.admin, people: x.people, apps, companies: names, trade: [studio, dealer]});
const me = who.rep.user.id, reps = new Map([[me, 'Rae Rep']]), open = r => r.opportunities, items = t.pipeline({requests: x.pipeline.filter(open), deals: x.deals, rules: x.rules, now: x.now}), paid = t.commission({lines: x.orderLines, rates: x.rates, payments: [x.payment], cat, now: x.now});
const week = day => t.scoreboard({requests: x.pipeline.filter(open), deals: x.deals, log: x.contacts, accounts: x.firms, rules: x.rules, names: reps, week: day, now: x.now});
const prices = past.pricesBy({memory: x.memory, past: x.pastQuotes.filter(l => l.decision === 'keep')});
// file, heading in the index, the address the real page has, who is looking, what it shows
const pages = [
  ['login', 'Everyone', '/portal/login', null, {title: 'Sign in', narrow: true, body: v.login({})}],
  ['signup', 'Everyone', '/portal/signup', null, {title: 'Create your account', narrow: true, body: v.signup({})}],
  ['home-client', 'Home pages', C, 'client', {title: client.name, body: h.company({...H.client, next: next('client'), cat})}],
  ['home-client-new', 'Home pages', C + '/new', 'client', {title: client.name, body: h.company(blank(client))}],
  ['home-designer', 'Home pages', S, 'designer', {title: studio.name, body: h.company({...blank(studio), projects: project, next: next('designer'), extra: h.designPart({...H.designer, specs: 2})})}],
  ['home-designer-new', 'Home pages', S + '/new', 'designer', {title: studio.name, body: h.company({...blank(studio), extra: newStudio})}],
  ['home-dealer', 'Home pages', D, 'dealer', {title: dealer.name, body: h.company({...blank(dealer), projects: project, next: next('dealer'), extra: h.dealerPart(H.dealer)})}],
  ['home-dealer-new', 'Home pages', D + '/new', 'dealer', {title: dealer.name, body: h.company({...blank(dealer), extra: newDealer})}],
  ['home-rep', 'Home pages', '/portal/team', 'rep', {title: 'Your day', body: h.team({ctx: who.rep, rows: H.rep.rows, next: next('rep'), counts: repCounts, leads: k.homeLeads(leads, leadNow)})}],
  ['home-rep-new', 'Home pages', '/portal/team/new', 'rep', {title: 'Your day', body: h.team({ctx: who.rep, rows: [], next: [], counts: repCounts.map(([, l, to]) => [0, l, to])})}],
  ['client-answer', 'Client', `${C}/r/${x.request.id}/answer`, 'client', {title: 'Request 1042', body: v.request({company: client, r: x.answerable, cat, rep: 'Rae Rep'})}],
  ['client-approved', 'Client', `${C}/r/${x.request.id}/approved`, 'client', {title: 'Request 1042', body: v.request({company: client, r: x.approved, cat, rep: 'Rae Rep'})}],
  ['client-ordered', 'Client', `${C}/r/${x.request.id}/ordered`, 'client', {title: 'Request 1042', body: v.request({company: client, r: x.ordered, cat, rep: 'Rae Rep'})}],
  ['client-service', 'Client', C + '/service', 'client', {title: 'Loans and service', body: w.list({company: client, rows: [x.claim, x.loan, x.settled], cat})}],
  ['client-loan-new', 'Client', C + '/service/new', 'client', {title: 'Request a demo loan', narrow: true, body: w.create({company: client, kind: 'loan', picks: x.specs, cat})}],
  ['client-claim', 'Client', `${C}/service/${x.claim.id}`, 'client', {title: 'Service claim 9004', body: w.one({company: client, s: x.claim, cat, act: '#', back: C + '/service'})}],
  ['client-request-quote', 'Client', `${C}/p/new`, 'client', {title: x.project.name, body: v.project({company: client, p: x.project, cat})}],
  ['client-studio', 'Client', C + '/projects', 'client', {title: client.name, body: v.studio({ctx: who.client, company: client, projects: project, requests: [x.request]})}],
  ['client-project', 'Client', `${C}/p/${x.project.id}`, 'client', {title: x.project.name, body: v.project({company: client, p: x.project, request: x.request, cat})}],
  ['client-proposal', 'Client', `${C}/r/${x.request.id}`, 'client', {title: 'Request 1042', body: v.request({company: client, r: x.request, cat})}],
  ['designer-boards', 'Architect or designer', `${S}/boards`, 'designer', {title: 'Spec boards', body: d.boards({company: studio, boards: [x.boardCard], projects: project, cat})}],
  ['designer-board', 'Architect or designer', `${S}/boards/${x.board.id}`, 'designer', {title: x.board.name, body: d.board({company: studio, b: x.board, specs: x.specs, cat})}],
  ['designer-presentation', 'Architect or designer', `${S}/boards/${x.board.id}/present`, 'designer', {title: x.board.name, from: 'Alder Studio', wide: true, body: d.present({company: studio, b: x.board, brand: {...x.brand, display_name: 'Alder Studio', tagline: 'Interiors for care', accent: 'plum'}, cat, alternates: true})}],
  ['designer-library', 'Architect or designer', `${S}/library`, 'designer', {title: 'Library', body: d.library({company: studio, specs: x.specs, projects: project, cat})}],
  ['designer-compare', 'Architect or designer', `${S}/compare`, 'designer', {title: 'Compare', body: d.compare({company: studio, cat, specs: x.specs, picks, entries: x.compared, saved: []})}],
  ['designer-files', 'Architect or designer', `${S}/files/om5-active`, 'designer', {title: 'CAD and files', body: d.productFiles({company: studio, id: 'om5-active', cat, requests: [], boards: [x.board]})}],
  ['designer-requests', 'Architect or designer', `${S}/requests`, 'designer', {title: 'Samples and requests', body: d.requests({company: studio, rows: [x.sample]})}],
  ['dealer-projects', 'Dealer', D + '/projects', 'dealer', {title: dealer.name, body: v.studio({ctx: who.dealer, company: dealer, projects: project, requests: []})}],
  ['dealer-quotes', 'Dealer', `${D}/quotes`, 'dealer', {title: 'Customer quotes', body: s.quotes({company: dealer, rows: x.quoteRows, projects: project})}],
  ['dealer-quote', 'Dealer', q, 'dealer', {title: x.quote.name, body: s.quote({company: dealer, q: x.quote, cat, schedules: byId, rates: x.schedules[0].price_rates, stale: 0})}],
  ['dealer-quote-issued', 'Dealer', q + '/issued', 'dealer', {title: x.quote.name, body: s.quote({company: dealer, q: x.issued, cat, schedules: byId, rates: [], stale: 0, codes: x.codes})}],
  ['dealer-customer-draft', 'Dealer', q + '/draft', 'dealer', {title: 'Proposal 7012', from: x.brand.display_name, wide: true, body: s.customerCopy({company: dealer, brand: x.brand, p: {...x.customer, status: 'draft', issued_at: null}, cat, back: q})}],
  ['dealer-customer-copy', 'Dealer', q + '/r/2', 'dealer', {title: 'Proposal 7012', from: x.brand.display_name, wide: true, body: s.customerCopy({company: dealer, brand: x.brand, p: x.customer, cat, back: q})}],
  ['dealer-prices', 'Dealer', `${D}/prices`, 'dealer', {title: 'Authorized prices', body: s.prices({company: dealer, schedules: x.schedules, cat, quotes: new Map([[x.quote.id, 7012]])})}],
  ['dealer-prices-empty', 'Dealer', `${D}/prices/none`, 'dealer', {title: 'Authorized prices', body: s.prices({company: dealer, schedules: [], cat, quotes: new Map()})}],
  ['team-requests', 'CE Team', '/portal/team/requests', 'rep', {title: 'Requests', body: v.team({ctx: who.rep, rows: x.pipeline})}],
  ['team-leads', 'CE Team', '/portal/team/leads', 'rep', {title: 'Leads', body: k.list({rows: leads, cat, now: leadNow, search: leadFile ? null : x.search})}],
  ['team-design-firms', 'CE Team', '/portal/team/leads/firms', 'rep', {title: 'Design firms', body: k.firmList({rows: leads, now: leadNow, usage: leadFile ? null : {automatic: 15, cap: 80, by_hand: 6, running: false}})}],
  ['team-leads-new', 'CE Team', '/portal/team/leads/none', 'rep', {title: 'Leads', body: k.list({rows: [], cat})}],
  ...leads.slice(0, leadFile ? undefined : 1).map(l => [`lead-${l.id}`, 'CE Team', `/portal/team/leads/${l.id}`, 'rep', {title: k.nameOf(l), body: k.lead({l, cat, now: leadNow, people: leadFile ? [] : x.savedPeople, find: leadFile ? undefined : true})}]),
  ...leadFile ? [] : [['none', null], ['found', x.foundPeople], ['nobody', {...x.foundPeople, people: []}], ['setup', null, false]].map(([name, found, on = true]) => [`team-find-people-${name}`, 'CE Team', `/portal/team/leads/${leads[0].id}/find-${name}`, 'rep', {title: 'Find people', body: k.findPeople({l: leads[0], g: searches(leads[0])[0], n: 0, on, found, again: found?.people.length === 0, left: found ? 95 : null, people: x.savedPeople})}]),
  ...leads.slice(0, leadFile ? undefined : 1).flatMap(l => (l.contacts || []).flatMap((_, i) => { const c = reach(l, i), at = `/portal/team/leads/${l.id}`, draft = {l, c, cat, sender: leadFile ? '[your name]' : 'Rae Rep'};
    return [...c.phone ? [[`lead-${l.id}-call-${i}`, 'CE Team', `${at}/call?c=${i}`, 'rep', {title: 'Phone call', body: k.phone(draft)}]] : [], [`lead-${l.id}-email-${i}`, 'CE Team', `${at}/email?c=${i}`, 'rep', {title: 'Email draft', body: k.write(draft)}], ...c.name ? [[`lead-${l.id}-linkedin-${i}`, 'CE Team', `${at}/linkedin?c=${i}`, 'rep', {title: 'LinkedIn message', body: k.linkedIn(draft)}]] : []]; })),
  ['team-request', 'CE Team', `/portal/team/r/${x.request.id}`, 'rep', {title: 'Request 1042', body: v.staffRequest({rules: x.rules, prices: prices, ctx: who.rep, r: x.request, cat, base: '/portal/team', colleagues: [{user_id: 'x', full_name: 'Sam Rep'}]})}],
  ['team-order', 'CE Team', `/portal/team/r/${x.request.id}/approved`, 'rep', {title: 'Request 1042', body: v.staffRequest({rules: x.rules, ctx: who.rep, r: x.approved, cat, base: '/portal/team'})}],
  ['team-inbox', 'CE Team', '/portal/team/inbox', 'rep', {title: 'Inbox', body: u.inboxPage({me, rules: x.rules, rows: t.inbox({requests: x.pipeline.filter(open), deals: x.deals, design: [], service: [x.claim], rules: x.rules, now: x.now})})}],
  ['team-log', 'CE Team', '/portal/team/inbox/new', 'rep', {title: 'Log a call or email', narrow: true, body: u.logPage({})}],
  ['team-email', 'CE Team', '/portal/team/email', 'rep', {title: 'Email log', body: m.emailPage({rows: x.emails, days: x.emailDays, show: 'todo', now: x.now})}],
  ['team-email-new', 'CE Team', '/portal/team/email/new', 'rep', {title: 'Log an email', narrow: true, body: m.newEmail({makers: ['OM Seating', 'Sunline'], day: h.today(x.now)})}],
  ['team-email-read', 'CE Team', '/portal/team/email/read', 'rep', {title: 'Log an email', narrow: true, body: m.newEmail({makers: ['OM Seating', 'Sunline'], day: h.today(x.now), ...suggest(x.pastedEmail, {makers: ['OM Seating', 'Sunline'], day: h.today(x.now)})})}],
  ...x.emails.slice(0, 3).map((r, i) => [`team-email-${i + 1}`, 'CE Team', `/portal/team/email/${r.id}`, 'rep', {title: r.sender, body: m.oneEmail({r, makers: ['OM Seating', 'Sunline'], now: x.now})}]),
  ['executive-email', 'Executive', '/portal/executive/email', 'executive', {title: 'Email log', body: m.teamEmail({team: [{owner_id: me, open: 2, waiting: 1, late: 1, high: 2, private: 1, added: 2, finished: 1}], rows: x.emails.filter(e => e.handling !== 'private'), days: x.emailDays, names: new Map([[me, 'Rae Rep']]), now: x.now})}],
  ['team-pipeline', 'CE Team', '/portal/team/pipeline', 'rep', {title: 'Pipeline', body: u.pipelinePage({items, rules: x.rules, show: 'all', f: t.forecast(items.filter(i => i.owner), x.now)})}],
  ['team-project-new', 'CE Team', '/portal/team/pipeline/new', 'rep', {title: 'Add a project', narrow: true, body: u.newDeal({accounts: x.firms})}],
  ...x.deals.map((d, i) => [`team-project-${i + 1}`, 'CE Team', `/portal/team/pipeline/${d.id}`, 'rep', {title: `Project ${d.number}`, body: u.dealPage({d, item: items.find(i => i.id === d.id), log: x.contacts.filter(c => c.deal_id === d.id), accounts: x.firms, account: x.firms.find(a => a.id === d.account_id), colleagues: [], mine: d.owner_id === me, rules: x.rules, base: '/portal/team'})}]),
  ['team-checkins', 'CE Team', '/portal/team/checkins', 'rep', {title: 'Check-ins', body: u.checkinsPage({rows: x.firms, me, week: 1, last: new Map([[x.firms[0].id, x.contacts[1].created_at]]), now: x.now})}],
  ['team-firm-new', 'CE Team', '/portal/team/checkins/new', 'rep', {title: 'Add a firm', narrow: true, body: u.newAccount({rules: x.rules})}],
  ...x.firms.map((a, i) => [`team-firm-${i + 1}`, 'CE Team', `/portal/team/checkins/${a.id}`, 'rep', {title: a.name, body: u.accountPage({a, log: x.contacts.filter(c => c.account_id === a.id), items: items.filter(i => i.account === a.id), mine: true, rules: x.rules, colleagues: [], now: x.now})}]),
  ['client-orders', 'Client', C + '/orders', 'client', {title: 'Orders', body: ordersPage({company: client, rows: [x.shipped], reps: new Map([[x.request.id, 'Rae Rep']]), cat})}],
  ['designer-orders', 'Architect or designer', S + '/orders', 'designer', {title: 'Orders', body: ordersPage({company: studio, rows: [], reps: new Map(), cat})}],
  ['dealer-orders', 'Dealer', D + '/orders', 'dealer', {title: 'Orders', body: ordersPage({company: dealer, rows: [], reps: new Map(), cat})}],
  ['executive-week', 'Executive', '/portal/executive/week', 'executive', {title: 'This week', body: u.weekPage({now: week('2026-12-21'), before: week('2026-12-14'), rules: x.rules, names: reps, day: h.today(x.now)})}],
  ['executive-forecast', 'Executive', '/portal/executive/forecast', 'executive', {title: 'Forecast', body: u.forecastPage({items, f: t.forecast(items, x.now), rules: x.rules, names: reps})}],
  ['executive-commission', 'Executive', '/portal/executive/commission', 'executive', {title: 'Commission', body: u.commissionPage({c: paid})}],
  ['admin-commission', 'Admin', '/portal/admin/commission', 'admin', {title: 'Commission', body: u.commissionPage({c: paid, rates: x.rates, makers: ['MergeWorks', 'OM Seating'], admin: true})}],
  ['admin-rules', 'Admin', '/portal/admin/rules', 'admin', {title: 'Sales rules', narrow: true, body: u.rulesPage({r: x.rules})}],
  ['team-service', 'CE Team', '/portal/team/service', 'rep', {title: 'Loans and service', body: w.queue({rows: [x.loan, x.claim, x.settled], mine: r => r.service_work.assigned_to, cat})}],
  ['team-loan', 'CE Team', `/portal/team/service/${x.loan.id}`, 'rep', {title: 'Demo loan 9001', body: w.one({s: x.loan, cat, staff: true, mine: true, act: '#', back: '/portal/team/service'})}],
  ['team-samples', 'CE Team', '/portal/team/samples', 'rep', {title: 'Samples and files', body: d.staffQueue({rows: [x.sample], mine: () => true})}],
  ['team-dealers', 'CE Team', '/portal/team/dealers', 'rep', {title: 'Dealers', body: s.dealers({companies: [dealer], quotes: x.repQuotes, schedules: x.schedules})}],
  ['team-dealer', 'CE Team', `/portal/team/dealers/${dealer.id}`, 'rep', {title: dealer.name, body: s.dealer({company: dealer, quotes: x.repQuotes, schedules: [x.drafted, x.waiting, ...x.schedules]})}],
  ['team-dealer-prices', 'CE Team', `/portal/team/prices/${x.drafted.id}`, 'rep', {title: x.drafted.name, body: s.schedule({company: dealer, s: x.drafted, cat})}],
  ['team-dealer-quote', 'CE Team', `/portal/team/dealer-quotes/${x.quote.id}`, 'rep', {title: 'Quote 7012', body: s.repQuote({company: dealer, q: x.repQuote, messages: x.quote.dealer_quote_messages, cat})}],
  ['executive', 'Executive', '/portal/executive', 'executive', {title: 'Pipeline', body: v.executive({rows: H.rep.rows, rep: v.report(H.rep.rows, cat, new Map([[who.rep.user.id, 'Rae Rep']]), x.now)})}],
  ['executive-new', 'Executive', '/portal/executive/new', 'executive', {title: 'Pipeline', body: v.executive({rows: [], rep: v.report([], cat, new Map())})}],
  ['admin-new', 'Admin', '/portal/admin/new', 'admin', {title: 'People and access', body: v.admin({ctx: who.admin, people: x.people.slice(-1), apps: [], companies: names, trade: [], dealers: '', next: []})}],
  ['admin', 'Admin', '/portal/admin', 'admin', {title: 'People and access', body: v.admin({...roster([x.application]), next: h.adminNext(adminParts), dealers: s.adminDealers({dealers: [dealer], accounts: new Map(), reps: x.people.filter(p => p.roles.includes('rep')), schedules: [x.waiting, ...x.schedules], names})})}],
  ['admin-prices', 'Admin', `/portal/admin/prices/${x.waiting.id}`, 'admin', {title: x.waiting.name, body: s.schedule({company: dealer, s: x.waiting, cat, admin: true})}],
  ['admin-audit', 'Admin', '/portal/admin/audit', 'admin', {title: 'Access log', body: accessLog({show: 'opened', rows: x.opened, more: true, people: x.people, who: '', before: ''})}],
  ['admin-audit-changes', 'Admin', '/portal/admin/audit/changes', 'admin', {title: 'Access log', body: accessLog({show: 'changed', rows: x.log, people: x.people, who: '', before: ''})}],
  ['admin-agents', 'Admin', '/portal/admin/agents', 'admin', {title: 'Agent rules', body: agentList({rules: x.agentRules})}],
  ['admin-agent', 'Admin', '/portal/admin/agents/email', 'admin', {title: 'Email helper', body: agentPage({id: 'email', r: x.agentRules[0], versions: x.agentVersions})}],
  ['system', 'Developer', '/portal/system', 'developer', {title: 'System health', body: systemPage(x.system)}],
  ['system-new', 'Developer', '/portal/system/new', 'developer', {title: 'System health', body: systemPage({...x.system, pages: [], events: []})}],
  ['team-memory', 'CE Team', '/portal/team/memory', 'rep', {title: 'Quote memory', body: past.memoryPage({rows: x.memory, cat, me})}],
  ['team-memory-new', 'CE Team', '/portal/team/memory/new', 'rep', {title: 'Quote memory', body: past.memoryPage({rows: [], cat, me})}],
  ['team-memory-prices', 'CE Team', '/portal/team/memory/prices', 'rep', {title: 'Prices by product', body: past.pricesPage({prices: prices, cat, product: '', q: ''})}],
  ['team-memory-product', 'CE Team', '/portal/team/memory/prices/om5', 'rep', {title: 'Prices by product', body: past.pricesPage({prices: prices, cat, product: 'om5-active', q: ''})}],
  ['team-past', 'CE Team', '/portal/team/memory/past', 'rep', {title: 'Past quotes', body: past.pastPage({imports: [x.pastList], counts: new Map([[x.pastList.id, 3]])})}],
  ['team-past-list', 'CE Team', `/portal/team/memory/past/${x.pastList.id}`, 'rep', {title: x.pastList.title, body: past.importPage({i: x.pastList, quotes: x.pastQuotes})}],
  ['team-past-kept', 'CE Team', `/portal/team/memory/past/${x.pastList.id}/kept`, 'rep', {title: x.pastList.title, body: past.importPage({i: {...x.pastList, status: 'kept'}, quotes: x.pastQuotes.slice(0, 1)})}],
  ['team-past-quote', 'CE Team', `/portal/team/memory/past/${x.pastList.id}/${x.pastQuotes[1].id}`, 'rep', {title: 'Quote Q-2102', body: past.quotePage({i: x.pastList, q: x.pastQuotes[1], cat})}],
  ['executive-memory', 'Executive', '/portal/executive/memory', 'executive', {title: 'Quote memory', body: past.memoryPage({rows: x.memory, cat, exec: true})}],
];

const root = '../../../', known = new Map(pages.map(([file, , path]) => [path, file + '.html'])), css = readFileSync(site + 'portal/public/portal.css', 'utf8');
// addresses become files on this disk; what has no picture here goes nowhere, and no form can send anything
const local = text => text.replace(/<script\b[\s\S]*?<\/script>/g, '').replace('/portal/assets/portal.css', 'portal.css').replace(/<form\b[^>]*>/g, tag => `<form onsubmit="return false" ${tag.match(/class="[^"]*"/)?.[0] || ''}>`)
  .replace(/\b(href|src)="(\/[^"]*)"/g, (all, attr, to) => { const path = to.replace(/[?#].*$/, ''); return `${attr}="${known.get(to) || known.get(path) || (path.startsWith('/portal') ? '#' : root + to.slice(1))}"`; });
writeFileSync(out + 'portal.css', css.replace(/url\(\//g, `url(${root}`));
for (const [file, , path, as, more] of pages) writeFileSync(out + file + '.html', local(String(page({ctx: as && who[as], path, ...more}))).replace('Local test build. Synthetic people and companies only.', 'Preview with made-up data. Nothing here signs in or saves.'));
writeFileSync(out + 'index.html', local(String(page({title: 'Preview', body: html`<h1>Portal preview</h1><p class="lede">Every page below uses made-up people, companies and prices.</p>${[...Map.groupBy(pages, p => p[1])].map(([group, list]) => html`<section class="card"><h2>${group}</h2><ul class="plain">${list.map(([file, , , , m]) => html`<li><a href="FILE:${file}.html">${m.title}</a> <span class="muted">${file}</span></li>`)}</ul></section>`)}`}))).replaceAll('FILE:', ''));
console.log(`${pages.length} pages: ${out}index.html`);

// The same pages as one web page: links switch what is shown, and every picture it needs is copied beside it.
if (process.argv.includes('--site')) {
  const to = fileURLToPath(new URL('../.tmp/site/', import.meta.url)), live = 'https://momentum408.github.io/cal-ergonomics-studio', copied = new Set(); rmSync(to, {recursive: true, force: true}); mkdirSync(to, {recursive: true});
  const copy = path => { const file = decodeURI(path.replace(/[?#].*$/, '')).slice(1); if (!copied.has(file) && existsSync(site + file)) { copied.add(file); mkdirSync(dirname(to + 'site/' + file), {recursive: true}); cpSync(site + file, to + 'site/' + file); } return 'site' + path; };
  const views = Object.fromEntries(pages.map(([file, , path, as, more]) => { const text = String(page({ctx: as && who[as], path, ...more})); return [file, {title: more.title, html: text.slice(text.indexOf('<header'), text.indexOf('</body>')).replace(/<form\b[^>]*>/g, tag => `<form ${tag.match(/class="[^"]*"/)?.[0] || ''}${tag.includes('data-leads') ? ' data-leads role="search"' : ''}>`)
    .replace(/\b(href|src)="(\/[^"]*)"/g, (all, attr, path) => `${attr}="${attr === 'src' ? copy(path) : !path.startsWith('/portal') ? live + path : (known.get(path) || known.get(path.replace(/[?#].*$/, '')))?.replace(/^(.*)\.html$/, '#$1') || '#'}"`)}]; }));
  writeFileSync(to + 'portal.css', css.replace(/url\((["']?)(\/[^"')]+)/g, (all, q, path) => `url(${q}${copy(path)}`));
  writeFileSync(to + 'pages.json', JSON.stringify(views)); for (const f of ['leads.js']) cpSync(site + 'portal/public/' + f, to + f); for (const f of ['index.html', 'app.js']) cpSync(new URL('./site/' + f, import.meta.url), to + f, {recursive: true});
  console.log(`One page with ${pages.length} views: ${to}index.html`);
}

if (process.argv.includes('--shots')) {
  const {chromium} = createRequire(import.meta.url)('playwright'), browser = await chromium.launch(), wide = []; mkdirSync(out + 'shots');
  const only = process.argv.find(a => a.startsWith('--only='))?.slice(7);
  await Promise.all([['desktop', {width: 1280, height: 900}], ['phone', {width: 390, height: 844}], ['small', {width: 320, height: 640}]].map(async ([name, viewport]) => {
    const tab = await (await browser.newContext({viewport, deviceScaleFactor: 2, reducedMotion: 'reduce'})).newPage();
    tab.on('requestfailed', r => wide.push(`${r.url()} is missing`)); tab.on('request', r => { if (!r.url().startsWith('file:')) wide.push(`${r.url()} leaves this computer`); });
    for (const [file] of pages) {
      if (only && !file.includes(only)) continue;
      await tab.goto(pathToFileURL(out + file + '.html').href); await tab.addStyleTag({content: '.savebar{position:static!important}'}); // a bar that follows the scroll would cover a full-length picture
      // nothing may leave the screen sideways or be cut off, except inside a table that scrolls and says so
      const bad = await tab.evaluate(() => [...document.querySelectorAll('body *')].filter(e => e.checkVisibility() && !e.closest('.scroll, .vh, .skip, .strip')).flatMap(e => { const r = e.getBoundingClientRect(), cut = e.scrollWidth > e.clientWidth + 1 && !['visible', 'clip'].includes(getComputedStyle(e).overflowX) && !e.matches('input, select, textarea, .who-place b'); return r.right > innerWidth + .5 || r.left < -.5 || cut ? [`${e.tagName.toLowerCase()} ${e.textContent.trim().slice(0, 40)}`] : []; }).slice(0, 3));
      if (bad.length) wide.push(`${file} doesn't fit on ${name}: ${bad.join('; ')}`);
      await tab.screenshot({path: `${out}shots/${file}-${name}.png`, fullPage: true});
      if (name === 'desktop' && /presentation|customer-copy/.test(file)) await tab.pdf({path: `${out}shots/${file}.pdf`, preferCSSPageSize: true, printBackground: true});
    }
  }));
  await browser.close(); console.log(`Pictures: ${out}shots/`); if (wide.length) { console.error([...new Set(wide)].join('\n')); process.exitCode = 1; }
}
