// Scroll catalogue for one product section (products/sections/<slug>/). Page scroll moves the lineup;
// rail names, arrows and arrow keys jump to a product. Text comes from the JSON block on the page.
(() => {
  const root = document.querySelector('[data-sc]');
  if (!root) return;
  const data = JSON.parse(root.querySelector('[data-sc-data]').textContent);
  const items = [...root.querySelectorAll('.sc-item')];
  const names = [...root.querySelectorAll('[data-go]')];
  const n = items.length;
  const maker = root.dataset.mode === 'maker';
  const pills = [...root.querySelectorAll('[data-sc-cat-go]')];
  const q = s => root.querySelector(s);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  let active = -1, pos = 0, raf = 0;

  // the site header stays on top; the stage fills the rest of the screen
  const hdr = document.querySelector('.lib-header');
  const setH = () => document.documentElement.style.setProperty('--hdr', (hdr ? hdr.offsetHeight : 0) + 'px');
  setH(); addEventListener('resize', setH);
  document.querySelector('[data-sc-pick]')?.addEventListener('change', e => { location.href = e.target.value; });

  const range = () => {
    const top = root.getBoundingClientRect().top + scrollY;
    return {top, len: Math.max(1, root.offsetHeight - innerHeight)};
  };
  function layout() {
    raf = 0;
    const {top, len} = range();
    const t = Math.min(1, Math.max(0, (scrollY - top) / len));
    pos = t * (n - 1);
    const phone = innerWidth <= 700;
    items.forEach((el, i) => {
      const o = i - pos, a = Math.abs(o);
      const x = o * (phone ? 104 : 56), s = 1 - Math.min(a, 1.6) * (phone ? 0.1 : 0.28);
      el.style.transform = `translate3d(${x}%,0,0) scale(${s})`;
      el.style.opacity = String(Math.max(0, 1 - a * (phone ? 1.6 : 1.3)));
      el.style.zIndex = String(100 - Math.round(a * 10));
      if (a < 2.5) { const im = el.querySelector('img[data-src]'); if (im) { if (im.dataset.srcset) im.srcset = im.dataset.srcset; im.src = im.dataset.src; im.removeAttribute('data-src'); im.removeAttribute('data-srcset'); } }
    });
    q('[data-sc-line]').style.transform = `scaleX(${n > 1 ? pos / (n - 1) : 1})`;
    const i = Math.round(pos);
    if (i !== active) show(i);
  }
  function show(i) {
    active = i;
    const d = data[i];
    q('[data-sc-name]').innerHTML = d.name.replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'}[c])).replace(/([®™])/g, '<sup class="tm">$1</sup>') + `<span class="vh">, product ${i + 1} of ${n}</span>`;
    q('[data-sc-cat]').textContent = maker ? d.cat : `${d.maker} · ${d.cat.replace(/ seating$/, '')}`;
    pills.forEach(p => p.setAttribute('aria-pressed', String(p.dataset.scCatGo === d.cat)));
    const ap = pills.find(p => p.dataset.scCatGo === d.cat), rail = ap?.parentElement;
    if (ap && rail && rail.scrollWidth > rail.clientWidth) rail.scrollTo({left: rail.scrollLeft + ap.getBoundingClientRect().left - rail.getBoundingClientRect().left - (rail.clientWidth - ap.offsetWidth) / 2, behavior: 'smooth'});
    const src = q('[data-sc-src]');
    if (src) { src.href = d.src; src.hidden = !d.src; }
    q('[data-sc-text]').textContent = d.text;
    q('[data-sc-facts]').innerHTML = d.facts.map(x => `<li>${esc(x)}</li>`).join('');
    q('[data-sc-link]').href = `../../${d.id}/index.html`;
    const add = q('[data-sc-add]');
    add.dataset.scAdd = d.id;
    add.textContent = window.calBoard?.has?.(d.id) ? 'On your board' : 'Save to board';
    root.querySelectorAll('[data-sc-step]').forEach(b => { const end = +b.dataset.scStep < 0 ? i === 0 : i === n - 1; b.setAttribute('aria-disabled', String(end)); });
    q('[data-sc-count]').textContent = maker ? `${i + 1} / ${n}` : `${i + 1} of ${n}`;
    const jp = q('[data-sc-jump]'); if (jp && document.activeElement !== jp) jp.value = String(i);
    items.forEach((el, k) => el.setAttribute('aria-hidden', String(k !== i)));
    names.forEach((b, k) => b.setAttribute('aria-current', String(k === i)));
    const b = names[i], nav = b?.parentElement;
    if (nav) nav.scrollLeft = b.offsetLeft - nav.offsetLeft - (nav.clientWidth - b.offsetWidth) / 2;
  }
  function go(i) {
    i = Math.max(0, Math.min(n - 1, i));
    const {top, len} = range();
    scrollTo({top: top + (n > 1 ? i / (n - 1) : 0) * len, behavior: reduce.matches ? 'auto' : 'smooth'});
  }
  const schedule = () => { if (!raf) raf = requestAnimationFrame(layout); };
  // settle on the nearest product when scrolling stops inside the catalogue, so one product is centered
  let idle = 0;
  const settle = () => {
    clearTimeout(idle);
    idle = setTimeout(() => {
      const {top, len} = range();
      if (scrollY <= top + 2 || scrollY >= top + len - 2) return;
      const want = Math.round(pos);
      if (Math.abs(pos - want) > 0.04) go(want);
    }, 180);
  };
  addEventListener('scroll', settle, {passive: true});
  addEventListener('scroll', schedule, {passive: true});
  addEventListener('resize', schedule);
  root.addEventListener('change', e => { const j = e.target.closest('[data-sc-jump]'); if (j) go(+j.value); });
  root.addEventListener('click', e => {
    const g = e.target.closest('[data-go]');
    const pc = e.target.closest('[data-sc-cat-go]');
    if (pc) go(data.findIndex(d => d.cat === pc.dataset.scCatGo));
    if (g) go(+g.dataset.go);
    const st = e.target.closest('[data-sc-step]');
    if (st) go(active + +st.dataset.scStep);
    const fig = e.target.closest('.sc-item');
    if (fig && +fig.dataset.i !== active) go(+fig.dataset.i);
    else if (fig) location.href = q('[data-sc-link]').href;
    const add = e.target.closest('[data-sc-add]');
    if (add && window.calBoard) { window.calBoard.add(add.dataset.scAdd, '', ''); add.textContent = 'On your project board'; }
  });
  addEventListener('keydown', e => {
    if (e.target.closest('input, select, textarea')) return;
    const r = root.getBoundingClientRect();
    if (r.top > 1 || r.bottom < innerHeight - 1) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); go(active + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(active - 1); }
  });
  // a hash like #3 or #<family id> opens that product
  const h = location.hash.slice(1);
  const start = /^\d+$/.test(h) ? +h - 1 : data.findIndex(d => d.id === h);
  layout();
  if (start > 0) requestAnimationFrame(() => { const {top, len} = range(); scrollTo(0, top + start / (n - 1) * len); });
})();
