// Reads the first useful table out of a CSV, pasted rows or an Excel file (.xlsx), as plain text cells. No formulas are
// run and nothing in the file is opened or followed. Limits keep a damaged or hostile file from filling the memory.
import {inflateRawSync} from 'node:zlib';
import {HttpError} from './backend.mjs';

const ROWS = 5000, COLUMNS = 60, PART = 40e6;
const bad = why => { throw new HttpError(422, why); };

export function readText(text) {
  text = String(text).replace(/^\uFEFF/, '');
  // the separator is the one that splits some early line into most cells: files often open with a title
  const lines = text.slice(0, 20000).split(/\r?\n/, 25), mark = ['\t', ';', ','].map(c => [Math.max(...lines.map(l => l.split(c).length)), c]).sort((a, b) => b[0] - a[0])[0][1];
  const rows = []; let row = [], cell = '', quoted = false;
  const end = () => { row.push(cell); cell = ''; }, close = () => { end(); if (row.some(c => c.trim())) rows.push(row.slice(0, COLUMNS).map(c => c.trim())); row = []; if (rows.length > ROWS) bad(`That is more than ${ROWS} rows. Split the file and upload the parts.`); };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === mark) end();
    else if (c === '\n') close();
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) close();
  return rows;
}

function unzip(buf) {
  let at = buf.length - 22; const stop = Math.max(0, at - 65535);
  while (at >= stop && buf.readUInt32LE(at) !== 0x06054b50) at--;
  if (at < stop || at < 0) bad('That Excel file could not be opened. Save it again as .xlsx or .csv.');
  const files = new Map(), n = buf.readUInt16LE(at + 10); let p = buf.readUInt32LE(at + 16);
  for (let i = 0; i < n && p + 46 <= buf.length && buf.readUInt32LE(p) === 0x02014b50; i++) {
    const name = buf.toString('utf8', p + 46, p + 46 + buf.readUInt16LE(p + 28));
    files.set(name, {how: buf.readUInt16LE(p + 10), size: buf.readUInt32LE(p + 20), at: buf.readUInt32LE(p + 42)});
    p += 46 + buf.readUInt16LE(p + 28) + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
  }
  return name => {
    const f = files.get(name); if (!f) return null;
    const start = f.at + 30 + buf.readUInt16LE(f.at + 26) + buf.readUInt16LE(f.at + 28), part = buf.subarray(start, start + f.size);
    return (f.how === 0 ? part : inflateRawSync(part, {maxOutputLength: PART})).toString('utf8');
  };
}
const plain = s => s.replace(/&(lt|gt|quot|apos|amp|#\d+|#x[0-9a-f]+);/gi, (_, e) => ({lt: '<', gt: '>', quot: '"', apos: "'", amp: '&'})[e.toLowerCase()] ?? String.fromCodePoint(Math.min(0x10ffff, /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1))));
const texts = xml => [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => plain(m[1])).join('');
const column = ref => [...ref.replace(/\d+$/, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

// every visible sheet, in the workbook's own order
export function readWorkbook(buf) {
  try {
    const part = unzip(buf), book = part('xl/workbook.xml'), links = part('xl/_rels/workbook.xml.rels') || '';
    if (!book) bad('That is not an Excel workbook.');
    const shared = [...(part('xl/sharedStrings.xml') || '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => texts(m[1]));
    const target = new Map([...links.matchAll(/<Relationship\b[^>]*>/g)].map(([t]) => [/\bId="([^"]+)"/.exec(t)?.[1], /\bTarget="([^"]+)"/.exec(t)?.[1]]));
    return [...book.matchAll(/<sheet\b[^>]*>/g)].filter(([t]) => !/\bstate="(?:very)?hidden"/i.test(t)).map(([t]) => {
      const to = target.get(/\br:id="([^"]+)"/.exec(t)?.[1]) || '', xml = part(to.startsWith('/') ? to.slice(1) : 'xl/' + to) || '', rows = [];
      for (const [, body] of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
        const row = [];
        for (const [, attrs, inner = ''] of body.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
          const at = column(/\br="([A-Z]+\d+)"/.exec(attrs)?.[1] || 'A1'), type = /\bt="(\w+)"/.exec(attrs)?.[1], v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1] ?? '';
          if (at < COLUMNS) row[at] = (type === 's' ? shared[+v] ?? '' : type === 'inlineStr' ? texts(inner) : type === 'e' ? '' : plain(v)).trim();
        }
        if (row.some(Boolean)) rows.push(Array.from(row, c => c || ''));
        if (rows.length > ROWS) bad(`That is more than ${ROWS} rows. Split the file and upload the parts.`);
      }
      return rows;
    }).filter(rows => rows.length);
  } catch (e) { if (e instanceof HttpError) throw e; bad('That Excel file could not be read. Save it again as .xlsx or .csv.'); }
}
