// The shared header: menu, project board count and the line under the current link. Markup comes from tools/site/shell.py.
(() => {
  const head = document.querySelector('.site-head');
  if (!head) return;
  const menu = head.querySelector('.sh-menu'), nav = head.querySelector('nav'), boards = head.querySelectorAll('.sh-board');
  document.body.classList.add('lib-page'); // the header has the board, so the floating button stays away

  // ---------- menu ----------
  const show = (open, back) => {
    menu.setAttribute('aria-expanded', String(open)); menu.textContent = open ? 'Close' : 'Menu';
    nav.toggleAttribute('data-open', open);
    if (!open && back) menu.focus();
  };
  menu.addEventListener('click', () => show(menu.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && nav.hasAttribute('data-open')) { e.preventDefault(); show(false, true); } });
  document.addEventListener('pointerdown', e => { if (nav.hasAttribute('data-open') && !head.contains(e.target)) show(false); });
  head.addEventListener('focusout', e => { if (nav.hasAttribute('data-open') && e.relatedTarget && !head.contains(e.relatedTarget)) show(false); });
  nav.addEventListener('click', e => { if (e.target.closest('a')) show(false); });
  matchMedia('(min-width:1200px)').addEventListener('change', () => show(false));

  // ---------- project board ----------
  // Pages with the board open it here. The 3D Studio and the film page have none, so there the same button is a link.
  const KEY = 'cal-project-board-v1';
  const saved = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v : []; } catch { return []; } };
  const paint = () => {
    const n = (window.calBoard?.items || saved()).reduce((a, i) => a + (+i.qty || 1), 0);
    for (const b of boards) { b.querySelector('b').textContent = n; b.setAttribute('aria-label', `Project board, ${n} ${n === 1 ? 'item' : 'items'}`); b.toggleAttribute('data-filled', n > 0); }
  };
  for (const b of boards) b.addEventListener('click', e => {
    if (!window.calBoard || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault(); show(false); window.calBoard.open();
  });
  const ready = () => { paint(); window.calBoard?.onChange?.(paint); };
  if (document.readyState === 'complete') ready(); else addEventListener('load', ready, {once: true});
  addEventListener('storage', e => { if (e.key === KEY || e.key === null) paint(); });
  addEventListener('cal:board', paint);

  // ---------- the line under the current link ----------
  const pill = document.createElement('span'); pill.className = 'sh-pill'; pill.setAttribute('aria-hidden', 'true'); nav.append(pill);
  const home = () => nav.querySelector('[aria-current]');
  const move = a => {
    if (!a || a.classList.contains('sh-start') || !a.offsetWidth) return pill.classList.remove('on');
    const cs = getComputedStyle(a), l = parseFloat(cs.paddingLeft), r = parseFloat(cs.paddingRight);
    pill.style.width = Math.max(0, a.offsetWidth - l - r) + 'px'; pill.style.transform = `translate(${a.offsetLeft + l}px,${a.offsetTop + a.offsetHeight - 7}px)`; pill.classList.add('on');
  };
  nav.addEventListener('pointerover', e => { const a = e.target.closest('a'); if (a) move(a); });
  nav.addEventListener('pointerleave', () => move(home()));
  nav.addEventListener('focusin', e => move(e.target.closest('a')));
  nav.addEventListener('focusout', e => { if (!nav.contains(e.relatedTarget)) move(home()); });
  (document.fonts?.ready || Promise.resolve()).then(() => move(home()));
  addEventListener('resize', () => move(home()));
})();
