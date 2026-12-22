// Local Cal-only stack: node portal/scripts/stack.mjs up | migrate | seed | status | down | reset
// Always a command, never imported, so it does not have to work out how it was started.
import {guard, migrate, up} from './stack-lib.mjs';

const actions = {
  up,
  migrate: () => migrate(guard().env),
  seed: async () => { guard(); await (await import('./seed.mjs')).seed(); },
  status: () => guard().compose(['ps']),
  down: () => guard().compose(['down']),
  reset: async () => { guard().compose(['down', '--volumes']); await up(); },
};
const action = Object.hasOwn(actions, process.argv[2] || '') && actions[process.argv[2]];
if (!action) { console.error('Usage: node portal/scripts/stack.mjs ' + Object.keys(actions).join('|')); process.exit(2); }
try { await action(); } catch (e) { console.error(e.message); process.exit(1); }
