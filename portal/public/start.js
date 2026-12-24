// The project form offers to send along the products on a visitor's own board. An account's board is never read here:
// this page doesn't belong to anyone, and those projects are sent from the dashboard.
import {identify, onIdentity, read, state} from './store.js';

const box = document.querySelector('[data-start-board]');
function fill() {
  if (!box) return;
  const all = state.status === 'guest' ? read().items : [];
  const lines = all.slice(0, 20).map(i => `${i.qty} × ${i.cfg?.title || i.id}${i.cfg?.head ? ', ' + i.cfg.head : ''}`.slice(0, 140));
  if (all.length > lines.length) lines.push(`and ${all.length - lines.length} more`);
  let text = lines.join('\n');
  while (text.length > 1200) { lines.pop(); text = [...lines, 'and more'].join('\n'); }
  box.hidden = !all.length;
  box.querySelector('[name=board]').value = text;
  box.querySelector('[data-start-lines]').replaceChildren(...text.split('\n').filter(Boolean).map(t => { const li = document.createElement('li'); li.textContent = t; return li; }));
}
onIdentity(fill);
await identify(); fill();
