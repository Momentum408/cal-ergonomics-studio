// Header menu: an underline slides to the link under the pointer (or keyboard focus) and rests on the current page.
(() => {
  const nav = document.getElementById('main-nav') || document.querySelector('header nav');
  if (!nav || !matchMedia('(min-width:901px)').matches) return;
  nav.setAttribute('data-navfx', '');
  const items = [...nav.querySelectorAll(':scope > a, :scope > button.wide')].filter(a => !a.classList.contains('project'));
  items.forEach((a, i) => a.style.setProperty('--n', i));
  const pill = document.createElement('span'); pill.className = 'nav-pill'; pill.setAttribute('aria-hidden', 'true');
  nav.prepend(pill);
  const here = location.pathname.replace(/index\.html$/, '');
  const home = items.find(a => a.getAttribute('aria-current') === 'page')
    || items.find(a => a.href && new URL(a.href).pathname.replace(/index\.html$/, '') === here);
  const move = el => {
    if (!el) { pill.classList.remove('on'); return; }
    const cs = getComputedStyle(el), pl = parseFloat(cs.paddingLeft) || 0, pr = parseFloat(cs.paddingRight) || 0, pb = parseFloat(cs.paddingBottom) || 0;
    pill.style.width = Math.max(0, el.offsetWidth - pl - pr) + 'px';
    pill.style.transform = `translate(${el.offsetLeft + pl}px, ${el.offsetTop + el.offsetHeight - pb + 3}px)`; pill.classList.add('on');
  };
  items.forEach(a => { a.addEventListener('pointerenter', () => move(a)); a.addEventListener('focus', () => move(a)); });
  nav.addEventListener('pointerleave', () => move(home));
  nav.addEventListener('focusout', e => { if (!nav.contains(e.relatedTarget)) move(home); });
  const settle = () => { pill.style.transition = 'none'; move(home); pill.offsetWidth; pill.style.transition = ''; };
  (document.fonts?.ready || Promise.resolve()).then(() => setTimeout(settle, 650));
  addEventListener('resize', settle);
})();
