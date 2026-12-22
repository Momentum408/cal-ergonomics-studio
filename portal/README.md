# Cal Ergonomics portal (local development)

One login and role-specific dashboards for clients, designers, dealers, the Cal team and executives.
Everything here runs on one machine. Nothing is deployed, and no cloud project is used.

## Isolation

- Own Docker project (`cal-portal-local`), network and volume. Ports 4810-4814 on loopback only.
- Own hostname, `http://cal-portal.localhost:4810`, so cookies and browser storage are never shared with other local apps.
- `server/config.mjs` is the only source of configuration. It accepts exactly this local stack and stops on anything missing or different. General variables such as `SUPABASE_URL` or `DATABASE_URL` are never read, and Docker Compose receives no variables from your shell.
- Secrets are generated on your machine into `portal/.env.local`, which git ignores. The database stores an instance id, checked before every migration.
- Mail goes to a local test inbox (http://127.0.0.1:4813) that has no relay. People and companies are synthetic and use the reserved `.test` domain.

## Run it

Needs Docker and Node 22 or later. There are no npm dependencies.

```sh
node portal/scripts/stack.mjs up        # Postgres, Supabase Auth, data API, test inbox, migrations
node --test portal/test/*.test.mjs      # attacks the data API directly with real tokens
node portal/scripts/stack.mjs down      # stop, keep data
node portal/scripts/stack.mjs reset     # delete this stack's data and start again
```

## Who can do what

Signed-in people have `select` only, limited by row policies. Every change goes through a named function in
`db/migrations/0002_actions.sql` that checks the caller. There are no direct writes for anyone, admins included.

| Who | Sees | Can do |
| --- | --- | --- |
| Client, designer, dealer | Own companies, boards, requests, sent proposals | Save boards, submit requests, message the rep; owners also invite and remove people |
| Rep | Unassigned requests and their own | Take a request, write notes, proposals and updates, close as won or lost |
| Executive | All requests, stages, proposals and notes | Nothing: read-only |
| Admin | People, staff roles, trade applications, audit history | Grant or revoke staff access (never their own), review trade applications |

- Staff roles only count in a session that passed two-step sign-in, and can only be granted to someone who has already set it up.
- Signing out, removal from a company and losing a role take effect immediately, before the token expires.
- Staff never see a client's live board, only what was submitted.
- "Not found" and "not yours" give the same answer.
