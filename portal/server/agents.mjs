// Agent rules: what each planned assistant would do, may read and can never do, and Cal's own instructions for it.
// Nothing is connected. An assistant added later reads its record from portal.agent_rules before every run and stops
// when "allowed" is off. What it can never do is written here, in code, so no setting can lift it.
import {date, html, plural, when} from './html.mjs';
import {adminTabs, badge} from './layout.mjs';
import {area, back, err, field, head, pick} from './sales-views.mjs';

const G = '/portal/admin/agents', TONE = {plain: 'Plain and short', warm: 'Warm and personal', formal: 'Formal'};
export const AGENTS = {
  email: {name: 'Email helper', does: 'Reads an email a rep has to deal with, and suggests the type, the priority, the next step and a first draft of the answer.', reads: ['The email itself', 'How the rep’s earlier emails were answered'], never: ['Send an email', 'Read a mailbox nobody connected', 'Read commission, cost or margin'], today: 'My email files emails by fixed rules today, without AI, and never reads their text.', person: 'The rep checks every line and sends the answer.'},
  quotes: {name: 'Quote drafter', does: 'Prepares a first draft of a proposal from the client’s request and what Cal quoted before.', reads: ['The client’s request', 'Quote memory and past quotes', 'Reasons the reps wrote down'], never: ['Send a proposal', 'Show one client another client’s name or price', 'Read commission'], today: 'The rep sees the last price quoted for each product today, without AI.', person: 'The rep sets every price and sends the proposal.'},
  leads: {name: 'Lead researcher', does: 'Reads public building permits and news, and explains which projects are worth a rep’s time.', reads: ['City building permits', 'Published news and company pages', 'The leads already on the list'], never: ['Contact anyone', 'Keep a private phone number or address'], today: 'The weekly search and the scores run on fixed rules today.', person: 'A rep decides who to contact, and does it.'},
  catalogs: {name: 'Catalog reader', does: 'Reads a manufacturer’s PDF catalog and lists the products it would add or change.', reads: ['The catalog that was uploaded', 'The products on the website now'], never: ['Publish to the website', 'Copy a price', 'Delete a product'], today: 'Excel and CSV files are read today. A PDF is typed in by hand.', person: 'A website editor approves each product.'},
};
const lines = t => t.split('\n').map(x => x.trim()).filter(Boolean), state = r => r.allowed ? badge('May work once connected', 'go') : badge('Off');
export const agentList = ({rules}) => html`${head('Admin', 'Agent rules')}${adminTabs('/agents')}<p class="lede">The rules each assistant must follow, in Cal’s own words. They stay with Cal, whichever AI service is used.</p><p class="notice"><b>No assistant is connected yet.</b> Nothing here runs or costs anything. Write the rules now, so they are ready on the first day.</p>
<ul class="cards">${Object.entries(AGENTS).map(([k, a]) => { const r = rules.find(x => x.agent === k); return html`<li class="card"><h2><a href="${G}/${k}">${a.name}</a></h2><p>${a.does}</p><p>${state(r)}</p><p class="muted">${r.version === 1 ? 'Starting rules, not checked by Cal yet' : `Version ${r.version}, ${when(r.updated_at)} by ${r.updated_name}`}</p></li>`; })}</ul>`;
export const agentPage = ({id, r, versions, f, from, error}) => { const a = AGENTS[id], v = f || from || r, list = (t, l) => html`<h3>${t}</h3><ul class="bullets">${l.map(x => html`<li>${x}</li>`)}</ul>`;
  return html`${adminTabs('/agents')}${back(G, 'Agent rules')}<div class="head"><div><p class="eyebrow">Not connected yet</p><h1>${a.name}</h1><p class="lede">${a.does}</p></div>${state(r)}</div>${err(error)}${from && !f ? html`<p class="notice">These are the rules of version ${from.version}. Nothing changes until you save.</p>` : ''}
<div class="split"><form method="post" action="${G}/${id}" class="card form" data-once><h2>Cal’s rules</h2><input type="hidden" name="version" value="${r.version}">
${area('What it should do', 'instructions', v.instructions, {rows: 8, required: true, maxlength: 6000}, 'Plain sentences, one rule on each line.')}${area('What it should avoid', 'avoid', v.avoid, {rows: 4, maxlength: 2000})}
<div class="cols">${pick('How it writes', 'tone', v.tone, Object.entries(TONE))}${field('Most runs in a day', 'day_limit', {type: 'number', min: 0, max: 1000, step: 1, inputmode: 'numeric', required: true, value: v.day_limit})}</div>
${pick('May it work once it is connected?', 'allowed', v.allowed ? 'yes' : 'no', [['no', 'No, keep it off'], ['yes', 'Yes, within these rules']])}<button class="btn">Save the rules</button></form>
<div class="side"><section class="card">${html`<h2>Fixed limits</h2>`}<p class="fine">Built in. No setting here can change them.</p>${list('It can read', a.reads)}${list('It can never', a.never)}<h3>A person decides</h3><p>${a.person}</p></section><section class="card"><h2>Until then</h2><p>${a.today}</p></section></div></div>
<h2>Earlier versions</h2><div class="scroll"><table class="stacks"><thead><tr><th>Version</th><th>Saved</th><th>Rules</th></tr></thead><tbody>${versions.map(x => html`<tr><td>${x.version === r.version ? html`<b>Version ${x.version}</b> ${badge('In use', 'won')}` : html`<a href="${G}/${id}?v=${x.version}"><b>Version ${x.version}</b></a>`}</td><td data-l="Saved">${date(x.at)}<br><span class="muted">${x.by_name}</span></td><td data-l="Rules">${x.allowed ? 'On' : 'Off'}, ${TONE[x.tone].toLowerCase()}, ${plural(lines(x.instructions).length, 'rule')}</td></tr>`)}</tbody></table></div>`; };

export function agentRoutes({api, go, text, needStaff, one}) {
  const ID = `(${Object.keys(AGENTS).join('|')})`;
  async function page(ctx, id, {error, f, v} = {}) {
    needStaff(ctx, 'admin'); const [rows, versions] = await Promise.all([api.get(ctx.token, `agent_rules?agent=eq.${id}`), api.get(ctx.token, `agent_rule_versions?agent=eq.${id}&order=version.desc&limit=50`)]), r = one(rows);
    return {title: AGENTS[id].name, body: agentPage({id, r, versions, f, error, from: v && v !== r.version && versions.find(x => x.version === v)})};
  }
  return [
    [`GET ${G}`, async ({ctx}) => { needStaff(ctx, 'admin'); return {title: 'Agent rules', body: agentList({rules: await api.get(ctx.token, 'agent_rules')})}; }],
    [`GET ${G}/${ID}`, ({ctx, m, url}) => page(ctx, m[1], {v: +url.searchParams.get('v') || 0})],
    [`POST ${G}/${ID}`, async ({ctx, m, form}) => { needStaff(ctx, 'admin');
      const f = {instructions: text(form, 'instructions', 6001).replace(/\r/g, ''), avoid: text(form, 'avoid', 2001).replace(/\r/g, ''), tone: text(form, 'tone', 10), allowed: form.allowed === 'yes', day_limit: /^\d{1,5}$/.test(form.day_limit || '') ? +form.day_limit : null};
      try { await api.rpc(ctx.token, 'save_agent_rules', {p_agent: m[1], p_version: +form.version || 0, p_allowed: f.allowed, p_tone: f.tone, p_instructions: f.instructions, p_avoid: f.avoid, p_day_limit: f.day_limit}); return go(`${G}/${m[1]}`); }
      catch (e) { if (![400, 409, 422].includes(e.status)) throw e; return {...await page(ctx, m[1], {error: e.message, f}), status: e.status}; } }],
  ];
}
