// "Find people": asks People Data Labs, a business contact database, who holds a job title at one company. Only the company
// and the titles are sent, and only name, title, company, place and LinkedIn link are asked for. LinkedIn itself is never read.
// Each person returned costs one credit and a search with no match is free (docs.peopledatalabs.com, December 2026).
import {createHash} from 'node:crypto';
import {plain} from '../../leads/lib/score.mjs';
import {known, profile} from './linkedin.mjs';
import {HttpError} from './backend.mjs';

export const MAX_PEOPLE = 5; // so one press costs at most five credits
const URL_ = 'https://api.peopledatalabs.com/v5/person/search';
const FIELDS = 'full_name,job_title,job_company_name,linkedin_url,location_name,job_last_verified';
const cased = s => typeof s === 'string' ? s.toLowerCase().replace(/(^|[\s\-(/.&])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/\b([od]['’])(\p{L})/giu, (_, a, b) => a.toUpperCase() + b.toUpperCase()).replace(/\b(Of|And|The|For)\b/g, (w, _, at) => at ? w.toLowerCase() : w).trim() : '';
const SKIP = new Set(['of', 'the', 'and']);

// every word of a title in any order, so "Facilities Director" also finds "director of facilities". "Office" is too common a
// word for that: an office manager is asked for as a phrase.
const titled = t => /^office /i.test(t) ? {match_phrase: {'job_title.text': t.toLowerCase()}} : {bool: {must: t.toLowerCase().split(/\W+/).filter(w => w && !SKIP.has(w)).map(w => ({match: {'job_title.text': w === 'facilities' ? 'facilities facility' : w}}))}};
const OTHER_JOBS = {match: {'job_title.text': 'counsel legal attorney digital software'}};
// Ways a company can be written there. A permit's "Example Semi-Conductor Corp" is "example semiconductor"; "E X Builders" is "exbuilders".
export function namesFor(firm) {
  const short = known(firm).toLowerCase().trim(), full = firm.toLowerCase().trim(), all = [short, full].flatMap(n => [n, n.replace(/[.,]/g, ''), n.replace(/-/g, '')]);
  const base = short.replace(/\s+(architects?|architecture|r&d|bank)$/, '');
  return {short, exact: [...new Set([...all, /^(\w )+/.test(short) ? short.replace(/ /g, '') : ''])].filter(Boolean), base: base !== short && base.length > 2 ? base : ''};
}
// Their search wants the whole Elasticsearch request, its own "query" included, as the value of "query".
// The exact company in California, then names that start with it, then its shorter name, then the exact company anywhere in
// the country. The first that finds someone ends the search.
export function queries(firm, titles) {
  const {short, exact, base} = namesFor(firm), named = names => ({terms: {job_company_name: names}}), california = {term: {location_region: 'california'}};
  const ask = (...where) => ({query: {bool: {must: [...where, {term: {location_country: 'united states'}}, {exists: {field: 'linkedin_url'}}, {bool: {should: titles.map(titled)}}], must_not: [OTHER_JOBS]}}});
  return [ask(named(exact), california), ...short.length > 2 ? [ask({prefix: {job_company_name: short + ' '}}, california)] : [], ...base ? [ask(named([base]), california)] : [], ask(named([...exact, base].filter(Boolean)))];
}
// text only: on the free plan a hidden value comes back as true or false
export const person = p => ({name: cased(p.full_name), title: cased(p.job_title), firm: cased(p.job_company_name), place: cased(p.location_name).replace(/, United States$/, ''), url: profile(p.linkedin_url), checked: /^\d{4}-\d\d/.test(p.job_last_verified) ? p.job_last_verified.slice(0, 10) : ''});

const WHY = {
  401: 'People Data Labs did not accept the key. Check CAL_PDL_KEY in Render.', 403: 'People Data Labs did not accept the key. Check CAL_PDL_KEY in Render.',
  402: 'This month’s People Data Labs credits are used up. The LinkedIn searches on the lead still work.', 429: 'People Data Labs is busy. Wait a minute and try again.',
};
const AGAIN = 30 * 864e5;
// what one search is filed under: the company however the lead writes it, and the titles
export const searchKey = g => createHash('sha256').update(plain(known(g.firm)) + '|' + g.titles.map(t => t.title).join('|')).digest('hex');
// a search that found nobody was free, so it can be repeated; one that found people is only worth repeating after a month
export const mayRepeat = (found, now = Date.now()) => !found.people.length || now - Date.parse(found.ran_at) > AGAIN;
export function peopleFinder(key) {
  const asking = new Map(); // two presses at once share one search
  const send = async body => {
    let res, data;
    try { res = await fetch(URL_, {method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000), headers: {'x-api-key': key, 'content-type': 'application/json', accept: 'application/json'}, body: JSON.stringify(body)}); data = await res.json(); }
    catch { throw new HttpError(502, 'People Data Labs did not answer. Try again in a minute.'); }
    if (res.status !== 200 && res.status !== 404) { console.error('People Data Labs answered', res.status, String(data?.error?.message || '').replaceAll(key, '…').slice(0, 300)); throw Object.assign(new HttpError(502, WHY[res.status] || 'People Data Labs could not run this search. Try again later.'), {busy: res.status === 429}); }
    const left = res.headers.get('x-totallimit-remaining');
    return {rows: res.status === 200 && Array.isArray(data?.data) ? data.data : [], left: /^\d+$/.test(left || '') ? +left : null};
  };
  const search = async (g, size) => {
    let rows = [], left = null;
    for (const q of queries(g.firm, g.titles.map(t => t.title))) { const r = await send({query: q, size, data_include: FIELDS}); left = r.left ?? left; if ((rows = r.rows).length) break; }
    return {left, people: rows.slice(0, size).map(person).filter(p => p.name).map(p => p.firm.length < 5 && plain(p.firm) === plain(known(g.firm)) ? {...p, firm: known(g.firm)} : p)};
  };
  return {on: !!key, async find(g, size = MAX_PEOPLE) {
    if (!key) throw new HttpError(422, 'Find people is not switched on yet.');
    const k = searchKey(g); if (!asking.has(k)) asking.set(k, search(g, size).finally(() => asking.delete(k)));
    return asking.get(k);
  }};
}
