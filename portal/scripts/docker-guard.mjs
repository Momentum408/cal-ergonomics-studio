// Decides whether it is safe to touch Docker at all. Every stack command goes through guard() first.
// 1. The target must be a Unix socket on this machine. Remote hosts and named contexts are refused, and
//    every call passes --host, so the active context in Docker's own config is never consulted.
// 2. Anything already using this project's name must carry this instance's label, or nothing is touched.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {statSync} from 'node:fs';

export const PROJECT = 'cal-portal-local';
export const LABEL = 'cal-portal.instance';
export const instanceLabel = id => createHash('sha256').update('cal-portal-label:' + id).digest('hex').slice(0, 32);

export function localSocket(env = process.env) {
  if (env.DOCKER_CONTEXT) throw new Error('Refused: DOCKER_CONTEXT is set. Unset it; the Cal portal only uses a local Docker socket.');
  let candidates = ['/var/run/docker.sock', `${env.HOME}/.docker/run/docker.sock`, `${env.HOME}/.orbstack/run/docker.sock`, `${env.HOME}/.colima/default/docker.sock`];
  if (env.DOCKER_HOST) {
    if (!/^unix:\/\/\/[^\s?#]+$/.test(env.DOCKER_HOST)) throw new Error('Refused: DOCKER_HOST is not a local Unix socket. Nothing was contacted.');
    candidates = [env.DOCKER_HOST.slice('unix://'.length)];
  }
  for (const path of candidates) {
    let s; try { s = statSync(path); } catch { continue; }
    if (!s.isSocket()) continue;
    if (s.uid !== 0 && s.uid !== process.getuid()) throw new Error(`Refused: the Docker socket ${path} belongs to another user.`);
    return path;
  }
  throw new Error('Refused: no local Docker socket was found.');
}

// Runs docker with only PATH and HOME from the caller, always against the verified socket.
export function dockerCli(socket, env = process.env) {
  const clean = {PATH: env.PATH, HOME: env.HOME};
  return (args, opts = {}) => execFileSync('docker', ['--host', 'unix://' + socket, ...args], {env: clean, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', ...opts});
}

// Read-only look at everything compose would reuse or remove: found by project label, and by the names compose
// gives them, so a look-alike without our labels is seen too.
const KINDS = {
  volume: {list: ['volume', 'ls', '--format', '{{.Name}}'], labels: x => x.Labels},
  network: {list: ['network', 'ls', '--format', '{{.Name}}'], labels: x => x.Labels},
  container: {list: ['ps', '--all', '--format', '{{.Names}}'], labels: x => x.Config.Labels},
};
export function existing(docker) {
  const out = [];
  for (const [kind, {list, labels}] of Object.entries(KINDS)) {
    const names = new Set();
    for (const filter of [`label=com.docker.compose.project=${PROJECT}`, `name=${PROJECT}`]) for (const n of docker([...list, '--filter', filter]).split('\n').filter(Boolean)) names.add(n);
    for (const name of names) out.push({what: `${kind} ${name}`, labels: labels(JSON.parse(docker([kind, 'inspect', name]))[0]) || {}});
  }
  return out;
}

export function checkOwnership(found, instanceId) {
  for (const {what, labels} of found) {
    if (!instanceId) throw new Error(`Refused: ${what} already exists but portal/.env.local is missing, so it can't be shown to be ours. Restore that file, or look at the ${PROJECT} resources and remove them yourself.`);
    if (labels['com.docker.compose.project'] !== PROJECT || labels[LABEL] !== instanceLabel(instanceId)) throw new Error(`Refused: ${what} belongs to a different or unlabelled instance. Nothing was changed.`);
  }
}
