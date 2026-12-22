// Synthetic people for trying the dashboards by hand, made through the real sign-up, email and two-step flows.
// Passwords are random per machine and are written to portal/.tmp/people.json, which git ignores.
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {createPerson, enrolMfa, must, rpc} from './local-client.mjs';
import {sql} from './stack-lib.mjs';

const dir = fileURLToPath(new URL('../.tmp/', import.meta.url)), file = dir + 'people.json';
export async function seed() {
  if (sql(`select count(*) from auth.users where email = 'client@northlight.test'`, {tuples: true}) !== '0') { console.log('Already seeded. Sign-in details are in portal/.tmp/people.json'); return JSON.parse(readFileSync(file, 'utf8')); }
  const make = async (email, name, {company, role} = {}) => {
    let p = await createPerson({email, name, password: randomBytes(12).toString('base64url')});
    if (company) await must(rpc(p.token, 'create_company', {p_name: company}));
    if (role) { p = await enrolMfa(p); sql(`insert into portal.staff_roles (user_id, role) values ('${p.id}', '${role}')`); }
    return {name, email, password: p.password, ...(p.secret && {authenticatorKey: p.secret}), use: company ? `Client, ${company}` : `Cal team, ${role}`};
  };
  const people = await Promise.all([make('client@northlight.test', 'Ana North', {company: 'Northlight Clinic (test)'}), make('client@southbay.test', 'Sol South', {company: 'Southbay Labs (test)'}),
    make('rep@cal-team.test', 'Rae Rep', {role: 'rep'}), make('executive@cal-team.test', 'Eli Executive', {role: 'executive'}), make('admin@cal-team.test', 'Ada Admin', {role: 'admin'})]);
  mkdirSync(dir, {recursive: true}); writeFileSync(file, JSON.stringify(people, null, 2) + '\n', {mode: 0o600});
  console.log('Created 5 synthetic people. Sign-in details are in portal/.tmp/people.json');
  return people;
}
