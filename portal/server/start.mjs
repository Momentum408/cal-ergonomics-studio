// "Start a Project": the public form that puts a visitor's project in the team's Inbox. The questions are the ones on
// Cal's own form. No account is needed and nothing is mailed.
import {randomUUID} from 'node:crypto';
import {html} from './html.mjs';

export const SPACES = ['Office or workspace', 'Healthcare', 'Education', 'Lab or technical', 'Hospitality', 'Government or GSA', 'Outdoor', 'Public or civic', 'Not sure yet'];
export const GOALS = ['Furnish a new or renovated space', 'Replace or upgrade existing furniture', 'Solve an ergonomics or comfort problem', 'Make a space more flexible', 'Spec or price a specific product', 'Not sure, I need guidance first'];
export const WHO = ['Designer or architect', 'Dealer or reseller', 'Facility manager', 'Business owner', 'Purchasing', 'Other'];
export const REACH = ['Email', 'Phone call', 'Either is fine'];
const KEY = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const cut = (v, max) => String(v ?? '').trim().slice(0, max), line = (v, max) => cut(String(v ?? '').replace(/\s+/g, ' '), max);

// What was typed, cleaned; `error` when something needed is missing, otherwise `send` is ready for the database.
export function readStart(form) {
  const f = {space: SPACES.includes(form.space) ? form.space : '', goals: GOALS.filter((_, i) => form['goal' + i]), message: cut(form.message, 2000), who: WHO.includes(form.who) ? form.who : '', name: line(form.name, 100),
    company: line(form.company, 160), email: line(form.email, 120), phone: line(form.phone, 40), reach: REACH.includes(form.reach) ? form.reach : 'Email', board: cut(form.board, 1200), include: !!form.include, key: KEY.test(form.key || '') ? form.key : randomUUID()};
  const need = !f.space ? 'Choose the kind of space.' : !f.goals.length && !f.message ? 'Choose a goal, or tell us about the project in a few words.' : !f.name ? 'Tell us your name.'
    : !/^[^\s@,<>"]+@[^\s@,<>"]+\.[^\s@,<>".]{2,}$/.test(f.email) ? 'Check your email address.' : f.phone && !/^[\d\s().+\-x#ext]{7,40}$/i.test(f.phone) ? 'Check your phone number.' : f.reach === 'Phone call' && !f.phone ? 'Add a phone number, or choose email.' : '';
  if (need) return {f, error: need};
  const details = [`Space: ${f.space}`, f.goals.length && `Goal: ${f.goals.join('; ')}`, f.who && `They are: ${f.who}`, `Reach them by: ${f.reach}`, f.message && `\n${f.message}`, f.include && f.board && `\nOn their project board (not verified):\n${f.board}`].filter(Boolean).join('\n');
  return {f, send: {p_name: `${f.space === 'Not sure yet' ? 'New project' : f.space} for ${f.company || f.name}`.slice(0, 160), p_company_name: f.company, p_contact: [f.name, f.email, f.phone].filter(Boolean).join(', '), p_details: details, p_key: f.key}};
}

const attrs = o => html`${Object.entries(o).filter(([, v]) => v !== false && v != null).map(([k, v]) => v === true ? html` ${k}` : html` ${k}="${v}"`)}`;
const field = (label, name, o) => html`<label class="field"><span>${label}</span><input name="${name}"${attrs(o)}></label>`;
const choices = (legend, name, list, value, required) => html`<fieldset><legend>${legend}</legend><div class="picks">${list.map(t => html`<label class="check"><input type="radio" name="${name}" value="${t}"${t === value ? html` checked` : ''}${required ? html` required` : ''}> ${t}</label>`)}</div></fieldset>`;
const call = html`<a href="tel:+14082530985">(408) 253-0985</a>`, mail = html`<a href="mailto:support@omcal.com">support@omcal.com</a>`;

export const startPage = ({f = {}, error, test}) => html`<h1>Start a project</h1><p class="lede">Tell us about your space. A person at Cal Ergonomics reads it and gets back to you. It costs nothing and you don’t need an account.</p>
${test ? html`<p class="notice">This is a test copy of the website. For a real project, call ${call} or email ${mail}.</p>` : ''}${error ? html`<p class="error" role="alert">${error}</p>` : ''}
<form method="post" action="/portal/start" class="form start" data-once><input type="hidden" name="key" value="${f.key || randomUUID()}">
<section class="card form"><h2>Your space</h2>${choices('What kind of space is it?', 'space', SPACES, f.space, true)}</section>
<section class="card form"><h2>Your goal</h2><fieldset><legend>What do you want to do? Pick all that fit.</legend><div class="picks">${GOALS.map((t, i) => html`<label class="check"><input type="checkbox" name="goal${i}" value="1"${f.goals?.includes(t) ? html` checked` : ''}> ${t}</label>`)}</div></fieldset>
<label class="field"><span>Anything else we should know?</span><textarea name="message" rows="4" maxlength="2000" placeholder="City, number of people, dates, products you like">${f.message}</textarea></label>
<div data-start-board hidden><label class="check"><input type="checkbox" name="include" value="1" checked> Send the products on my project board too</label><ul data-start-lines></ul><input type="hidden" name="board" value=""></div></section>
<section class="card form"><h2>Your details</h2><div class="cols">${field('Your name', 'name', {required: true, maxlength: 100, autocomplete: 'name', value: f.name})}${field('Company (optional)', 'company', {maxlength: 160, autocomplete: 'organization', value: f.company})}</div>
<div class="cols">${field('Email', 'email', {type: 'email', required: true, maxlength: 120, autocomplete: 'email', value: f.email})}${field('Phone (optional)', 'phone', {type: 'tel', maxlength: 40, autocomplete: 'tel', value: f.phone})}</div>
<label class="field"><span>You are (optional)</span><select name="who"><option value="">Choose</option>${WHO.map(t => html`<option${t === f.who ? html` selected` : ''}>${t}</option>`)}</select></label>
${choices('How should we reach you?', 'reach', REACH, f.reach || 'Email')}
<div class="vh" aria-hidden="true"><label>Leave this empty <input name="website" tabindex="-1" autocomplete="off"></label></div>
<p class="fine">We use your details only to answer this request.</p><button class="btn go">Send my project</button></section></form>
<p>Prefer to talk? Call ${call}, Monday to Friday, 9 am to 5 pm.</p>`;

export const startedPage = ({number, test}) => html`<h1>${test ? 'Your test project is in' : 'We have your project'}</h1><p class="lede">${number ? html`Your project number is <b>${number}</b>. ` : ''}It is in the team’s inbox, and a rep will reply the way you asked.</p>
${test ? html`<p class="notice">This is a test copy of the website. For a real project, call ${call} or email ${mail}.</p>` : ''}
<p>No confirmation email is sent, so keep the number. Want to add something? Call ${call} or email ${mail}.</p><p class="row start"><a class="btn" href="/products/index.html">Browse products</a><a class="btn quiet" href="/spaces/index.html">See the spaces</a></p>`;
