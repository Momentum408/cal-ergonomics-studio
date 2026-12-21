// Library pages: compact phone menu and the project board count in the header (the floating board button is hidden here).
(() => {
  const menu = document.querySelector('[data-menu]');
  const nav = document.getElementById('main-nav');
  if (menu && nav) {
    menu.addEventListener('click', () => {
      const open = menu.getAttribute('aria-expanded') !== 'true';
      menu.setAttribute('aria-expanded', String(open));
      nav.toggleAttribute('data-open', open);
    });
  }
  const btns = document.querySelectorAll('[data-open-board]');
  const paint = () => {
    const n = (window.calBoard?.items || []).reduce((a, i) => a + (+i.qty || 1), 0);
    document.querySelectorAll('[data-board-count]').forEach(b => { b.textContent = n; });
    btns.forEach(b => { b.setAttribute('aria-label', `Open project board, ${n} ${n === 1 ? 'item' : 'items'}`); b.toggleAttribute('data-filled', n > 0); });
  };
  btns.forEach(b => b.addEventListener('click', () => window.calBoard?.open()));
  const ready = () => { if (!window.calBoard) return; paint(); window.calBoard.onChange?.(paint); };
  if (document.readyState === 'complete' || document.readyState === 'interactive') ready(); else document.addEventListener('DOMContentLoaded', ready);
  document.body.classList.add('lib-page');
})();
