#!/usr/bin/env node
import {readFileSync} from 'node:fs';
import {CITIES} from './lib/permits.mjs';
import {importLeads, openStore, Refused} from './lib/store.mjs';
import {attach, importContacts} from './lib/contacts.mjs';
import {score} from './lib/score.mjs';

const [cmd, ...args] = process.argv.slice(2), opt = (name, or) => { const i = args.indexOf('--' + name); return i < 0 ? or : Number(args[i + 1]); };
const report = r => { console.log(`${r.added} new, ${r.updated} updated, ${r.same} already known, ${r.refused.length} refused`); for (const m of r.refused) console.log('  refused: ' + m); };
const add = (d, list) => { const r = importLeads(d, list); attach(d); return r; };
try {
  const store = openStore();
  if (cmd === 'permits' && CITIES[args[0]]) {
    const days = opt('days', 30), min = opt('min', 100000);
    if (!(days > 0 && min >= 0)) throw new Refused('--days and --min need a number.');
    const {read, leads} = await CITIES[args[0]]({days, min});
    console.log(`${read} permits read, ${leads.length} look like a fit-out`); report(store.change(d => add(d, leads)));
  } else if (cmd === 'import' && args[0]) report(store.change(d => add(d, JSON.parse(readFileSync(args[0], 'utf8')))));
  else if (cmd === 'contacts' && args[0]) {
    const r = store.change(d => importContacts(d, JSON.parse(readFileSync(args[0], 'utf8')))), {leads} = store.read();
    console.log(`${r.added} contacts saved, ${leads.filter(l => l.contacts).length} of ${leads.length} leads have one`); for (const m of r.refused) console.log('  refused: ' + m);
  }
  else if (cmd === 'list') for (const l of store.read().leads.map(l => ({...l, s: score(l)})).sort((a, b) => (b.s?.total ?? -1) - (a.s?.total ?? -1))) console.log([l.s ? `${l.s.total} ${l.s.band}` : l.kind, l.org || l.address, l.city, l.foundOn].join('\t'));
  else { console.log('Usage: node leads/cli.mjs permits sf|sj [--days 30] [--min 100000] | import file.json | contacts file.json | list'); process.exitCode = 1; }
} catch (e) { if (!(e instanceof Refused)) throw e; console.error(e.message); process.exitCode = 1; }
