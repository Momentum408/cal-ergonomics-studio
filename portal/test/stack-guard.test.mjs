// Proves the stack script never operates on something that isn't ours. A stub stands in for `docker` and
// writes down every call, and the script runs from a throwaway copy, so nothing real is contacted.
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {EXPECTED} from '../server/config.mjs';
import {instanceLabel} from '../scripts/docker-guard.mjs';

const portal = fileURLToPath(new URL('..', import.meta.url));
const ACTIONS = ['up', 'migrate', 'seed', 'status', 'down', 'reset'];
const ENV = {...EXPECTED, CAL_DB_PASSWORD: 'p'.repeat(40), CAL_JWT_SECRET: 'j'.repeat(40), CAL_COOKIE_KEY: 'c'.repeat(40), CAL_INSTANCE_ID: 'i'.repeat(40)};
const ours = {'com.docker.compose.project': 'cal-portal-local', 'cal-portal.instance': instanceLabel(ENV.CAL_INSTANCE_ID)};
let dir, socket, server;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'cal-guard-'));
  socket = join(dir, 'docker.sock');
  server = createServer(); await new Promise(r => server.listen(socket, r));
  mkdirSync(join(dir, 'bin')); mkdirSync(join(dir, 'home/.docker'), {recursive: true});
  // the active context points off-machine; the script must never consult it
  writeFileSync(join(dir, 'home/.docker/config.json'), '{"currentContext":"foreign-cloud"}');
  writeFileSync(join(dir, 'bin/docker'), `#!${process.execPath}
const fs = require('fs'), a = process.argv.slice(2), s = JSON.parse(fs.readFileSync(${JSON.stringify(join(dir, 'state.json'))}));
fs.appendFileSync(${JSON.stringify(join(dir, 'calls'))}, JSON.stringify({a, env: Object.keys(process.env)}) + '\\n');
const c = a.slice(2).join(' ');
const names = {volume: 'cal-portal-local_db', network: 'cal-portal-local_default', container: 'cal-portal-local-db-1'};
for (const [kind, list] of [['volume', 'volume ls'], ['network', 'network ls'], ['container', 'ps ']]) {
  // like docker: the label filter only finds labelled things, the name filter finds look-alikes too
  if (c.startsWith(list) && s[kind] && (c.includes('name=cal-portal-local') || s[kind]['com.docker.compose.project'] === 'cal-portal-local')) console.log(names[kind]);
  if (c.startsWith(kind + ' inspect')) console.log(JSON.stringify([kind === 'container' ? {Config: {Labels: s[kind]}} : {Labels: s[kind]}]));
}
if (c.includes(' exec -T db ')) console.log(s.db || '');
`);
  chmodSync(join(dir, 'bin/docker'), 0o755);
});
after(() => { server.close(); rmSync(dir, {recursive: true}); });

function run(action, {env = {}, file = ENV, state = {}, through} = {}) {
  const copy = mkdtempSync(join(dir, 'portal-'));
  for (const d of ['scripts', 'server', 'compose.yml', 'db']) cpSync(join(portal, d), join(copy, d), {recursive: true});
  if (file) writeFileSync(join(copy, '.env.local'), Object.entries(file).map(([k, v]) => `${k}=${v}`).join('\n'));
  writeFileSync(join(dir, 'state.json'), JSON.stringify(state)); writeFileSync(join(dir, 'calls'), '');
  if (through) symlinkSync(copy, through = copy + '-link');
  const r = spawnSync(process.execPath, [join(through || copy, 'scripts/stack.mjs'), action], {encoding: 'utf8', timeout: 20000, env: {PATH: join(dir, 'bin'), HOME: join(dir, 'home'), DOCKER_HOST: 'unix://' + socket, ...env}});
  const calls = readFileSync(join(dir, 'calls'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
  return {...r, calls, compose: calls.filter(c => c.a.includes('compose')), envFile: existsSync(join(copy, '.env.local'))};
}

test('a remote host or a named context is refused before docker runs at all', () => {
  for (const env of [{DOCKER_HOST: 'tcp://10.0.0.9:2375'}, {DOCKER_HOST: 'ssh://ops@foreign.test'}, {DOCKER_HOST: 'https://foreign.test'}, {DOCKER_HOST: 'unix://relative.sock'}, {DOCKER_HOST: 'unix:///nonexistent.sock'}, {DOCKER_CONTEXT: 'foreign-cloud'}]) {
    for (const action of ACTIONS) {
      const r = run(action, {env});
      assert.equal(r.status, 1, action); assert.match(r.stderr, /Refused/); assert.deepEqual(r.calls, [], `${action} ${JSON.stringify(env)}`);
    }
  }
});
const foreign = {...ours, 'cal-portal.instance': instanceLabel('someone-else')}, otherProject = {...ours, 'com.docker.compose.project': 'something-else'}, unmarked = {'com.docker.compose.project': 'cal-portal-local'};
for (const kind of ['volume', 'network', 'container']) {
  test(`an unlabelled or foreign ${kind} is refused by every action, before any write`, () => {
    for (const labels of [{}, unmarked, foreign, otherProject]) {
      const state = {volume: ours, network: ours, container: ours, [kind]: labels};
      for (const action of ACTIONS) {
        const r = run(action, {state});
        assert.equal(r.status, 1, action); assert.match(r.stderr, new RegExp(`Refused: ${kind} `)); assert.deepEqual(r.compose, [], action);
        assert.ok(r.calls.every(c => /^((volume|network) (ls|inspect)|ps |container inspect)/.test(c.a.slice(2).join(' '))), 'only read-only calls');
      }
    }
  });
}
test('a leftover network alone is enough to refuse, with or without an env file', () => {
  for (const file of [ENV, null]) for (const action of ACTIONS) {
    const r = run(action, {file, state: {network: file ? unmarked : ours}});
    assert.equal(r.status, 1, action); assert.match(r.stderr, /Refused: network/); assert.deepEqual(r.compose, []); assert.equal(r.envFile, !!file);
  }
});
test('started through a symlinked folder, commands still run and are still checked', () => {
  const good = run('status', {state: {volume: ours, network: ours, container: ours}, through: true});
  assert.equal(good.status, 0, good.stderr); assert.equal(good.compose.length, 1, 'it did something');
  const bad = run('reset', {state: {network: foreign}, through: true});
  assert.equal(bad.status, 1); assert.match(bad.stderr, /Refused/); assert.deepEqual(bad.compose, []);
  assert.equal(run('nonsense', {through: true}).status, 2);
});
test('a missing env file never adopts an existing volume, and never creates new secrets beside it', () => {
  for (const action of ACTIONS) {
    const r = run(action, {file: null, state: {volume: ours}});
    assert.equal(r.status, 1, action); assert.match(r.stderr, /Refused/); assert.deepEqual(r.compose, []); assert.equal(r.envFile, false);
  }
});
test('a database with another identity is refused after one read and no writes', () => {
  const r = run('migrate', {state: {volume: ours, db: 't|t'}}); // the identity query then answers "t|t", which is not our id
  assert.equal(r.status, 1); assert.match(r.stderr, /different Cal portal instance/); assert.equal(r.compose.length, 2);
  const unnamed = run('migrate', {state: {volume: ours, db: 'f|t'}});
  assert.match(unnamed.stderr, /without an identity/); assert.equal(unnamed.compose.length, 1);
});
test('our own stack: every call names the local socket, and no secret appears in arguments or leaks from the shell', () => {
  for (const action of ['down', 'status', 'migrate']) {
    const r = run(action, {state: {volume: ours, network: ours, container: ours, db: 't|t'}, env: {SUPABASE_URL: 'https://foreign.test', DATABASE_URL: 'postgres://foreign.test'}});
    if (action !== 'migrate') assert.equal(r.status, 0, r.stderr);
    assert.ok(r.compose.length);
    for (const c of r.calls) {
      assert.deepEqual(c.a.slice(0, 2), ['--host', 'unix://' + socket]);
      for (const k of ['CAL_DB_PASSWORD', 'CAL_JWT_SECRET', 'CAL_COOKIE_KEY', 'CAL_INSTANCE_ID']) assert.ok(!c.a.join(' ').includes(ENV[k]), k);
      assert.ok(!c.env.some(k => /^(SUPABASE|DATABASE|DOCKER)/.test(k)));
    }
  }
});
