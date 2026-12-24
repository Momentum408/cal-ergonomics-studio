// Every ${value} in html`` is escaped unless it is itself html``.
class Html { constructor(s) { this.s = s; } toString() { return this.s; } }
export const asHtml = s => new Html(s); // only for text that already came out of html``
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const out = v => v instanceof Html ? v.s : Array.isArray(v) ? v.map(out).join('') : v === false || v == null ? '' : esc(v);
export const html = (parts, ...values) => new Html(parts.reduce((s, p, i) => s + p + (i < values.length ? out(values[i]) : ''), ''));

export const money = n => n == null ? 'Price on request' : new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD', minimumFractionDigits: Number.isInteger(+n) ? 0 : 2}).format(n);
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const date = v => v ? new Date(v.length === 10 ? v + 'T12:00:00Z' : v).toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/Los_Angeles'}) : '';
export const when = v => new Date(v).toLocaleString('en-US', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Los_Angeles'});
// Totals work in cents and never count an unpriced line as zero.
export function totals(lines, price) {
  let cents = 0, priced = 0;
  for (const l of lines) { const p = price(l); if (p != null) { cents += Math.round(p * 100) * l.qty; priced++; } }
  return {lines: lines.length, units: lines.reduce((s, l) => s + l.qty, 0), priced, open: lines.length - priced, sum: cents / 100};
}
