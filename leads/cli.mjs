#!/usr/bin/env node
import {readFileSync} from 'node:fs';
import {CITIES} from './lib/permits.mjs';
import {importLeads, openStore, Refused} from './lib/store.mjs';
import {score} from './lib/score.mjs';
import {nameOf} from './lib/next.mjs';
import {serve} from './lib/server.mjs';

const [cmd, ...args] = process.argv.slice(2), opt = (name, or) => { const i = args.indexOf('--' + name); return i < 0 ? or : Number(args[i + 1]); };
const report = r => { console.log(`${r.added} new, ${r.updated} updated, ${r.same} already known, ${r.refused.length} refused`); for (const m of r.refused) console.log('  refused: ' + m); };
try {
  const store = openStore();
  if (cmd === 'permits' && CITIES[args[0]]) {
    const days = opt('days', 30), min = opt('min', 100000);
    if (!(days > 0 && min >= 0)) throw new Refused('--days and --min need a number.');
    const {read, leads} = await CITIES[args[0]]({days, min});
    console.log(`${read} permits read, ${leads.length} look like a fit-out`); report(store.change(d => importLeads(d, leads)));
  } else if (cmd === 'import' && args[0]) report(store.change(d => importLeads(d, JSON.parse(readFileSync(args[0], 'utf8')))));
  else if (cmd === 'list') for (const l of store.read().leads.map(l => ({...l, s: score(l)})).sort((a, b) => (b.s?.total ?? -1) - (a.s?.total ?? -1))) console.log([l.s ? `${l.s.total} ${l.s.band}` : l.kind, nameOf(l), l.city, l.stage].join('\t'));
  else if (cmd === 'serve') { const s = await serve(store, {port: opt('port', 4830)}); console.log(`Open http://127.0.0.1:${s.address().port}/`); }
  else { console.log('Usage: node leads/cli.mjs serve | permits sf|sj [--days 30] [--min 100000] | import file.json | list'); process.exitCode = 1; }
} catch (e) { if (!(e instanceof Refused)) throw e; console.error(e.message); process.exitCode = 1; }
