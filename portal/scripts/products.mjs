// Puts the website's own products into the shared record: node portal/scripts/products.mjs [--check] [--sql]
//   (nothing)  loads or refreshes the local portal's record from the website's files
//   --check    changes nothing; says whether every unedited product is still exactly what the files say
//   --sql      prints the same load as SQL, for a person to run in the online test's database
// A product someone edited in the dashboard is never overwritten; it is listed instead.
import {isDeepStrictEqual} from 'node:util';
import {fileURLToPath} from 'node:url';
import {siteData} from '../server/catalogue.mjs';

const siteRoot = fileURLToPath(new URL('../../', import.meta.url));
export const fileProducts = () => siteData(siteRoot).calCatalog.families;

export function loadSQL(families) {
  const text = JSON.stringify(families);
  if (text.includes('$cal$')) throw new Error('Unexpected text in the catalogue files.');
  return `begin;
create temp table found on commit drop as select x ->> 'id' as id, x as data from jsonb_array_elements($cal$${text}$cal$::jsonb) x;
create temp table fresh on commit drop as select f.id, f.data, coalesce(p.version, 0) + 1 as version from found f left join portal.products p on p.id = f.id where p.id is null or not p.edited and p.data <> f.data;
insert into portal.products (id, data, version) select id, data, version from fresh on conflict (id) do update set data = excluded.data, version = excluded.version, updated_at = now();
insert into portal.product_versions (product_id, version, data, status, edited, change, source) select id, version, data, 'live', false, 'import', 'The website’s own files' from fresh;
commit;`;
}
// what differs between the record and the files; empty lists mean nothing was lost
export function compare(families, rows) {
  const have = new Map(rows.map(r => [r.id, r])), ids = new Set(families.map(f => f.id));
  return {missing: families.filter(f => !have.has(f.id)).map(f => f.id), different: families.filter(f => have.has(f.id) && !have.get(f.id).edited && !isDeepStrictEqual(have.get(f.id).data, f)).map(f => f.id),
    edited: rows.filter(r => r.edited).map(r => r.id), gone: rows.filter(r => !r.edited && !ids.has(r.id)).map(r => r.id)};
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const families = fileProducts();
  if (process.argv.includes('--sql')) process.stdout.write(loadSQL(families) + '\n');
  else {
    const {sql} = await import('./stack-lib.mjs');
    if (!process.argv.includes('--check')) sql(loadSQL(families));
    const d = compare(families, JSON.parse(sql("select coalesce(jsonb_agg(jsonb_build_object('id', id, 'data', data, 'edited', edited)), '[]') from portal.products", {tuples: true})));
    console.log(`${families.length} products in the website’s files. ${d.missing.length} missing from the record, ${d.different.length} different.`);
    if (d.edited.length) console.log('Edited in the dashboard, left alone: ' + d.edited.join(', '));
    if (d.gone.length) console.log('In the record but no longer in the files: ' + d.gone.join(', '));
    if (d.missing.length || d.different.length) { console.log([...d.missing, ...d.different].join(', ')); process.exitCode = 1; }
  }
}
