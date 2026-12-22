# Cal Ergonomics portal (local development)

One login and role-specific dashboards for clients, designers, dealers, the Cal team and executives.
Everything here runs on one machine. Nothing is deployed, and no cloud project is used.

## Isolation

- Own Docker project (`cal-portal-local`), network and volume. Ports 4810-4814 on loopback only.
- Own hostname, `http://cal-portal.localhost:4810`, so cookies and browser storage are never shared with other local apps.
- `scripts/docker-guard.mjs` runs before every stack command. Docker must be reachable through a Unix socket on this machine, owned by you or root. A remote `DOCKER_HOST` or any `DOCKER_CONTEXT` is refused before Docker is contacted, and every call names the socket, so the active Docker context is never used. (A socket that you have tunnelled to another machine yourself can't be recognised.)
- Volumes, networks and containers carry this instance's label. Anything under our name without it is refused before any write, including when `.env.local` is missing. The database's own instance id is read before migrations write.
- `server/config.mjs` is the only source of configuration. It accepts exactly this local stack and stops on anything missing or different. General variables such as `SUPABASE_URL` or `DATABASE_URL` are never read or passed on.
- Secrets are generated on your machine into `portal/.env.local`, which git ignores, and never appear in command arguments.
- Mail goes to a local test inbox (http://127.0.0.1:4813) that has no relay. People and companies are synthetic and use the reserved `.test` domain.

## Run it

Needs Docker and Node 22 or later. There are no npm dependencies.

```sh
node portal/scripts/stack.mjs up        # Postgres, Supabase Auth, data API, test inbox, migrations
node portal/scripts/stack.mjs seed      # five synthetic people; sign-in details in portal/.tmp/people.json
node portal/server/index.mjs            # http://cal-portal.localhost:4810/portal/ and the public site beside it

node --test portal/test/*.test.mjs      # config, Docker guard (stubbed), and attacks on the data API with real tokens
node portal/test/journey.browser.mjs    # milestone 1 in real browsers; needs Playwright and the server running
node portal/test/privacy.browser.mjs    # whose board is shown: expiry, offline, other accounts, two tabs, back button

node portal/scripts/stack.mjs down      # stop, keep data
node portal/scripts/stack.mjs reset     # delete this stack's data and start again
```

If a command says `Refused`, something already uses this project's name but isn't marked as this instance's own.
The script will not remove it, and neither should a blanket Docker command: find out what it is and who made it first.
(A stack made with revision 1 has no marks and is refused for this reason.)

## How it fits together

- The portal server serves the public site from this folder unchanged and adds one script tag, `board-bridge.js`, on the way out. No public file is edited, so the published site has no login that can't work there.
- The browser holds one encrypted HttpOnly cookie. Tokens never reach page scripts or browser storage. The server has no privileged key: it calls the APIs as the visitor, and the database decides.
- The site's own board keys only ever hold a guest board. A signed-in person's board is a separate entry, encrypted with a key that only their live session can fetch (`public/store.js`). It is shown only after the server confirms who is signed in, and hidden again when a tab is hidden, left for five minutes, goes offline or loses its session. Unsaved edits wait, encrypted, for the same person.
- Signing out deletes that person's board and work from every tab of that browser.
- Known limits: an open, visible tab can take up to about a minute to notice a session that was ended on the server. A spec sheet or configuration left unfinished when a session expires is taken off the pages but stays readable in browser storage until its owner or someone else signs in. An encrypted board stays until its owner signs out.
- Prices on a board come from the visitor's browser. They are labelled as unverified estimates everywhere and are never copied into a proposal or counted in the executive's proposal totals.

## Not built yet

- Designer and dealer tools (samples, CAD, authorized prices, branded proposals). Those companies can be approved and use the shared project tools.
- Appointments, documents, accepting a proposal online, email notifications, comparing versions.
- Forecast, engagement and time saved: the executive page says they are not measured.
- Checking browser prices against a price list on the server.
- Production: needs its own Cal-only origin (not github.io, which other sites share), HTTPS, a mail provider, shared rate limits, backups and an outside security review.

## Who can do what

Signed-in people have `select` only, limited by row policies. Every change goes through a named function in
`db/migrations/0002_actions.sql` that checks the caller. There are no direct writes for anyone, admins included.

| Who | Sees | Can do |
| --- | --- | --- |
| Client, designer, dealer | Own companies, boards, requests, sent proposals | Save boards, submit requests, message the rep; owners also invite and remove people |
| Rep | Unassigned requests and their own | Take a request, write notes, proposals and updates, close as won or lost |
| Executive | All requests, stages, proposals and notes | Nothing: read-only |
| Admin | People, staff roles, trade applications, audit history | Grant or revoke staff access (never their own), review trade applications |

- Once someone has two-step sign-in, a password alone opens nothing. Staff roles only count after it, and can only be granted to someone who has already set it up.
- Signing out, removal from a company and losing a role take effect immediately, before the token expires.
- Staff never see a client's live board, only what was submitted.
- "Not found" and "not yours" give the same answer.
