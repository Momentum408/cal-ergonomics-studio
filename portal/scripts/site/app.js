// Shows one page of the preview at a time. The address after # names it.
import {emailDraft, leadFilter} from './leads.js';

const view = document.querySelector('#view'), role = document.querySelector('#role'), note = document.querySelector('#note'), ROLE = {rep: 'home-rep', team: 'home-rep', lead: 'home-rep', client: 'home-client', designer: 'home-designer', dealer: 'home-dealer', executive: 'executive', admin: 'admin'};
let pages, timer, at = {};
const say = text => { note.textContent = text; note.hidden = false; clearTimeout(timer); timer = setTimeout(() => { note.hidden = true; }, 4000); };
let now = '';
function show() {
  const name = location.hash.slice(1), next = pages[name] ? name : name === 'main' && now ? now : 'home-rep';
  if (next === now) return;
  if (now) at[now] = {y: scrollY, q: [...view.querySelectorAll('[data-leads] input, [data-leads] select')].map(e => e.value)};
  now = next; view.innerHTML = pages[now].html; document.title = `${pages[now].title} · Cal Ergonomics`;
  role.value = ROLE[now.replace(/^home-/, '').split('-')[0]] || 'home-rep';
  const old = at[now]; if (old) view.querySelectorAll('[data-leads] input, [data-leads] select').forEach((e, i) => { e.value = old.q[i] ?? ''; }); // back from a lead to the same search
  leadFilter(view); emailDraft(view); scrollTo({top: now === 'team-leads' && old ? old.y : 0, behavior: 'instant'});
}
document.addEventListener('click', e => { const a = e.target.closest('a[href="#"]'); if (a) { e.preventDefault(); say('This page is not in the preview.'); } });
document.addEventListener('submit', e => { e.preventDefault(); if (!e.target.matches('[data-leads]')) say('Nothing is saved in this preview.'); });
role.addEventListener('change', () => { location.hash = role.value; });
addEventListener('hashchange', show);
try { pages = await (await fetch('pages.json')).json(); show(); } catch { view.textContent = 'The dashboard did not load. Reload the page to try again.'; }
