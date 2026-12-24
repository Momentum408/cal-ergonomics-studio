// Moves the slider on an interactive room photo and lights up a piece and its number together.
for (const room of document.querySelectorAll('[data-room-photo]')) {
  const stage = room.querySelector('.rp-stage'), range = stage.querySelector('.rp-range'), pins = [...stage.querySelectorAll('.rp-pin')];
  // the browser keeps the round handle inside the photo; at both ends the line still reaches the edge
  const show = () => { const v = +range.value; stage.style.setProperty('--at', v <= 0 ? '0%' : v >= 100 ? '100%' : `calc(1.5rem + (100% - 3rem) * ${v / 100})`); range.setAttribute('aria-valuetext', v <= 0 ? 'Outlines hidden' : v >= 100 ? 'All outlines shown' : `Outlines on the left ${v} percent`); for (const pin of pins) { const x = +pin.dataset.x; pin.toggleAttribute('data-left', x > 50 || x > 25 && v - x < 25); } }; // a name never runs under the slider
  for (const pin of pins) {
    const x = +pin.dataset.x; pin.style.left = `clamp(1.2rem, ${x}%, calc(100% - 1.2rem))`; pin.style.top = `clamp(1.2rem, ${+pin.dataset.y}%, calc(100% - 1.2rem))`;
    // a piece reached with the keyboard is never behind the slider
    pin.addEventListener('focus', () => { if (+range.value < Math.min(100, x + 6)) { range.value = x > 90 ? 100 : x + 6; show(); } });
  }
  for (const a of stage.querySelectorAll('[data-piece]')) for (const [on, off] of [['pointerenter', 'pointerleave'], ['focus', 'blur']]) {
    const lit = yes => stage.querySelectorAll(`[data-piece="${a.dataset.piece}"]`).forEach(e => e.toggleAttribute('data-lit', yes)); a.addEventListener(on, () => lit(true)); a.addEventListener(off, () => lit(false));
  }
  // while it is held the handle follows the finger or mouse everywhere, not only where it can be pressed
  range.addEventListener('pointerdown', () => range.setAttribute('data-held', '')); for (const end of ['pointerup', 'pointercancel']) addEventListener(end, () => range.removeAttribute('data-held'));
  range.addEventListener('input', show); range.hidden = false; stage.setAttribute('data-ready', ''); show();
}
