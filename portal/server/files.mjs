// The files people take from here into their own software. Each one says only what is on record: a missing model,
// price or manufacturer code stops the file or is left empty, and is never filled in.
import {totals} from './html.mjs';

// Text that starts like a formula would run in a spreadsheet, so it is written as text.
export const csv = rows => '\ufeff' + rows.map(r => r.map(x => { let t = String(x ?? ''); if (typeof x === 'string' && /^[=+\-@\t\r]/.test(t)) t = "'" + t; return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }).join(',')).join('\r\n') + '\r\n';
export const fileName = (...parts) => parts.join('-').normalize('NFKD').replace(/[^\w.]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 90);
const optionText = (cat, id, cfg) => cat.options(id, cfg).map(([k, v]) => `${k}: ${v}`).join('; ');
const title = (cat, l) => l.cfg?.title || cat.product(l.product_id).name, link = (origin, l) => l.cfg?.link ? origin + l.cfg.link : cat => cat.details(l.product_id).page ? origin + cat.details(l.product_id).page : '';
const linkOf = (origin, cat, l) => { const x = link(origin, l); return typeof x === 'function' ? x(cat) : x; };

// The designer's FF&E schedule: no price and no private note.
export const scheduleCsv = ({b, cat, origin}) => csv([['Ref.', 'Room', 'Role', 'Quantity', 'Manufacturer', 'Product', 'Configuration code', 'Options', 'Note', 'Product page'],
  ...b.rooms.flatMap(r => r.lines.map(l => [l.ref, r.name, l.choice === 'alternate' ? 'Alternate' : 'Selected', l.qty, cat.product(l.product_id).maker, title(cat, l), l.spec || 'To be confirmed', optionText(cat, l.product_id, l.cfg), l.note, linkOf(origin, cat, l)]))]);

// The dealer's own worksheet, private: it has their cost.
export const quoteCsv = ({q, r, cat}) => csv([['Quote', 'Revision', 'Line', 'Room', 'Quantity', 'Manufacturer', 'Product', 'Configuration code', 'Options', 'Authorized cost each USD', 'Selling price each USD', 'Authorized cost USD', 'Selling price USD', 'Note'],
  ...r.dealer_quote_lines.map((l, i) => { const sum = u => u == null ? '' : Math.round(u * 100) * l.qty / 100; return [q.number, r.revision, i + 1, l.room, l.qty, cat.product(l.product_id).maker, title(cat, l), l.spec, optionText(cat, l.product_id, l.cfg), l.unit_net == null ? '' : +l.unit_net, l.unit_sell == null ? '' : +l.unit_sell, sum(l.unit_net), sum(l.unit_sell), l.note]; })]);

// The rep's order sheet for an approved proposal.
export const orderCsv = ({r, p, d, cat, delivery}) => { const net = l => p.proposal_items.find(x => x.request_item_id === l.id)?.unit_net, lines = r.request_items.filter(l => p.proposal_items.some(x => x.request_item_id === l.id)), t = totals(lines, net); // what was approved, even when the project changed later
  return csv([['Request', r.number], ['Company', r.company_name], ['Project', r.project_name], ['Approved by', d.decided_name], ['Approved', d.decided_at], ['PO number', d.po_number], ['Needed by', r.needed_by], ['Delivery', delivery], ['Deliver to', r.deliver_to], ['Proposal revision', p.revision], ['Total USD', t.sum], [],
    ['Line', 'Quantity', 'Manufacturer', 'Product', 'Configuration code', 'Options', 'Price each USD', 'Price USD', 'Client note', 'Proposal note'],
    ...lines.map(l => { const n = net(l); return [l.line_no, l.qty, cat.product(l.product_id).maker, title(cat, l), l.spec || 'To be confirmed', optionText(cat, l.product_id, l.cfg), n == null ? '' : +n, n == null ? '' : Math.round(n * 100) * l.qty / 100, l.note, p.proposal_items.find(x => x.request_item_id === l.id)?.note]; })]); };

// SIF, the plain text format furniture ordering software exchanges: one KEY=value on each line, and a new PN starts a new
// product. Dialects differ, so only the common keys are used. No list price (PL) is written, because none is verified here.
const plain = s => String(s ?? '').replace(/[″”“]/g, '"').replace(/[’‘]/g, "'").replace(/[®™]/g, '').normalize('NFKD').replace(/[^\x20-\x7e]+/g, ' ').replace(/\s+/g, ' ').trim();
const partOf = (cat, l) => cat.model(l.product_id, l.cfg)?.code.replace(/ \(formerly [^()]+\)$/, '') || l.cfg?.opts?.find(([k]) => k === 'Model')?.[1] || l.spec?.split(' · ')[0] || '';
export function sifCheck(lines, cat, codes = {}) {
  const makers = [...new Set(lines.map(l => cat.product(l.product_id).maker))].sort();
  return {makers, uncoded: makers.filter(m => !codes[m]), unmodelled: lines.filter(l => !partOf(cat, l)), empty: !lines.length};
}
export function sif({name, title: about, lines, cat, codes}) {
  const out = [`SF=${plain(name)}`, `ST=${plain(about)}`];
  for (const l of lines) {
    out.push(`PN=${plain(partOf(cat, l))}`, `PD=${plain(title(cat, l))}`, `MC=${codes[cat.product(l.product_id).maker]}`, `QT=${l.qty}`); if (l.room) out.push(`TG=${plain(l.room)}`);
    for (const [k, v] of (l.cfg?.opts || []).filter(([k]) => k !== 'Model')) { const said = cat.options(l.product_id, l.cfg).find(([x]) => x === k)?.[1] || v; out.push(`ON=${plain(v)}`, `OD=${plain(`${k}: ${said}`)}`); }
  }
  return out.join('\r\n') + '\r\n';
}
