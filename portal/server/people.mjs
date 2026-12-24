// "Find people": asks People Data Labs, a business contact database, who holds a job title at one company. Only the company
// and the titles are sent, and only name, title, company, place and LinkedIn link are asked for. LinkedIn itself is never read.
// Each person returned costs one credit and a search with no match is free (docs.peopledatalabs.com, December 2026).
import {plain} from '../../leads/lib/score.mjs';
import {known, profile} from './linkedin.mjs';
import {HttpError} from './backend.mjs';

export const MAX_PEOPLE = 5; // so one press costs at most five credits
const URL_ = 'https://api.peopledatalabs.com/v5/person/search', KEEP = 7 * 864e5;
const FIELDS = 'full_name,job_title,job_company_name,linkedin_url,location_name,job_last_verified';
const cased = s => typeof s === 'string' ? s.toLowerCase().replace(/(^|[\s\-(/.&])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/\b([od]['’])(\p{L})/giu, (_, a, b) => a.toUpperCase() + b.toUpperCase()).replace(/\b(Of|And|The|For)\b/g, (w, _, at) => at ? w.toLowerCase() : w).trim() : '';
const SKIP = new Set(['of', 'the', 'and']);

// every word of a title in any order, so "Facilities Director" also finds "director of facilities"
const titled = t => ({bool: {must: t.toLowerCase().split(/\W+/).filter(w => w && !SKIP.has(w)).map(w => ({match: {'job_title.text': w === 'facilities' ? 'facilities facility' : w}}))}});
// Their search wants the whole Elasticsearch request, its own "query" included, as the value of "query".
// the exact company in California, then names that start with it, then the exact company anywhere in the country
export function queries(firm, titles) {
  const short = known(firm).toLowerCase().trim(), full = firm.toLowerCase().trim(), names = [...new Set([short, full, short.replace(/[.,]/g, ''), full.replace(/[.,]/g, '')])].filter(Boolean);
  const exact = {terms: {job_company_name: names}}, starts = {prefix: {job_company_name: short + ' '}}, state = {term: {location_region: 'california'}}, country = {term: {location_country: 'united states'}};
  const ask = (company, place) => ({query: {bool: {must: [company, place, country, {exists: {field: 'linkedin_url'}}, {bool: {should: titles.map(titled)}}]}}});
  return [ask(exact, state), ...short.length > 2 ? [ask(starts, state)] : [], {query: {bool: {must: ask(exact, state).query.bool.must.filter(q => q !== state)}}}];
}
// text only: on the free plan a hidden value comes back as true or false
export const person = p => ({name: cased(p.full_name), title: cased(p.job_title), firm: cased(p.job_company_name), place: cased(p.location_name).replace(/, United States$/, ''), url: profile(p.linkedin_url), checked: /^\d{4}-\d\d/.test(p.job_last_verified) ? p.job_last_verified.slice(0, 10) : ''});

const WHY = {
  401: 'People Data Labs did not accept the key. Check CAL_PDL_KEY in Render.', 403: 'People Data Labs did not accept the key. Check CAL_PDL_KEY in Render.',
  402: 'This month’s People Data Labs credits are used up. The LinkedIn searches on the lead still work.', 429: 'People Data Labs is busy. Wait a minute and try again.',
};
// Answers are remembered for a week while the server runs, so pressing twice does not cost twice.
export function peopleFinder(key, now = Date.now) {
  const kept = new Map(), asking = new Map(), id = g => plain(known(g.firm)) + '|' + g.titles.map(t => t.title).join('|');
  const recall = g => { const k = kept.get(id(g)); return k && now() - k.at < KEEP ? k : null; };
  const send = async body => {
    let res, data;
    try { res = await fetch(URL_, {method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000), headers: {'x-api-key': key, 'content-type': 'application/json', accept: 'application/json'}, body: JSON.stringify(body)}); data = await res.json(); }
    catch { throw new HttpError(502, 'People Data Labs did not answer. Try again in a minute.'); }
    if (res.status !== 200 && res.status !== 404) { console.error('People Data Labs answered', res.status, String(data?.error?.message || '').replaceAll(key, '…').slice(0, 300)); throw new HttpError(502, WHY[res.status] || 'People Data Labs could not run this search. Try again later.'); }
    const left = res.headers.get('x-totallimit-remaining');
    return {rows: res.status === 200 && Array.isArray(data?.data) ? data.data : [], left: /^\d+$/.test(left || '') ? +left : null};
  };
  const search = async g => {
    let rows = [], left = null;
    for (const q of queries(g.firm, g.titles.map(t => t.title))) { const r = await send({query: q, size: MAX_PEOPLE, data_include: FIELDS}); left = r.left ?? left; if ((rows = r.rows).length) break; }
    if (kept.size > 500) kept.clear();
    const found = {at: now(), left, people: rows.slice(0, MAX_PEOPLE).map(person).filter(p => p.name)}; kept.set(id(g), found); return found;
  };
  return {on: !!key, recall, async find(g) {
    if (!key) throw new HttpError(422, 'Find people is not switched on yet.');
    const k = id(g); if (recall(g)) return recall(g);
    if (!asking.has(k)) asking.set(k, search(g).finally(() => asking.delete(k)));
    return asking.get(k);
  }};
}
