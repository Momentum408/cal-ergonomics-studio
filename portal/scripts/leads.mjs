// Puts the finder's leads into the local portal: node portal/scripts/leads.mjs [leads.json]
// The file replaces what was there. Without a name it reads the finder's own data file.
import {readFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {openStore} from '../../leads/lib/store.mjs';
import {sql} from './stack-lib.mjs';

const {leads} = JSON.parse(readFileSync(process.argv[2] || openStore().file, 'utf8')), tag = `$l${randomBytes(8).toString('hex')}$`;
sql(`begin;
delete from portal.leads;
insert into portal.leads (id, lead, found_on) select (x->>'id')::uuid, x, (x->>'foundOn')::date from jsonb_array_elements(${tag}${JSON.stringify(leads)}${tag}::jsonb) x;
commit;`);
console.log(`${leads.length} leads loaded`);
