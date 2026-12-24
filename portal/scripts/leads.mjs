// Puts the finder's leads into the local portal: node portal/scripts/leads.mjs [leads.json]
// The file replaces what was there. Without a name it reads the finder's own data file.
import {readFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {openStore} from '../../leads/lib/store.mjs';
import {sql} from './stack-lib.mjs';

const {leads} = JSON.parse(readFileSync(process.argv[2] || openStore().file, 'utf8')), tag = `$l${randomBytes(8).toString('hex')}$`;
sql(`begin;
create temp table found on commit drop as select (x->>'id')::uuid as id, x as lead, (x->>'foundOn')::date as found_on from jsonb_array_elements(${tag}${JSON.stringify(leads)}${tag}::jsonb) x;
delete from portal.leads where id not in (select id from found);
insert into portal.leads select id, lead, found_on from found on conflict (id) do update set lead = excluded.lead, found_on = excluded.found_on; -- people saved to a lead stay with it
commit;`);
console.log(`${leads.length} leads loaded`);
