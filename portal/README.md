# Cal Ergonomics portal (local development)

One login and role-specific dashboards for clients, designers, dealers, the Cal team and executives.
Development runs on one machine. A private, invitation-only online test can also be set up; see "Online test".

## Isolation

- Own Docker project (`cal-portal-local`), network and volume. Ports 4810-4814 on loopback only.
- Own hostname, `http://cal-portal.localhost:4810`, so cookies and browser storage are never shared with other local apps.
- `scripts/docker-guard.mjs` runs before every stack command. Docker must be reachable through a Unix socket on this machine, owned by you or root. A remote `DOCKER_HOST` or any `DOCKER_CONTEXT` is refused before Docker is contacted, and every call names the socket, so the active Docker context is never used. (A socket that you have tunnelled to another machine yourself can't be recognised.)
- Volumes, networks and containers carry this instance's label. Anything under our name without it is refused before any write, including when `.env.local` is missing. The database's own instance id is read before migrations write.
- `server/config.mjs` is the only source of configuration. It accepts exactly this local stack, or a complete online-test set-up when `CAL_PORTAL_ENV=hosted-test`, and stops on anything missing or different. General variables such as `SUPABASE_URL` or `DATABASE_URL` are never read or passed on.
- Secrets are generated on your machine into `portal/.env.local`, which git ignores, and never appear in command arguments.
- Mail goes to a local test inbox (http://127.0.0.1:4813) that has no relay. People and companies are synthetic and use the reserved `.test` domain.

## Run it

Needs Docker and Node 22 or later. There are no npm dependencies.

```sh
node portal/scripts/stack.mjs up        # Postgres, Supabase Auth, data API, test inbox, migrations
node portal/scripts/stack.mjs seed      # five synthetic people; sign-in details in portal/.tmp/people.json
node portal/scripts/leads.mjs file.json # the Leads section, from the weekly search (see leads/README.md)
node portal/scripts/products.mjs        # the website's own products into the shared record; --check compares, --sql prints it
node portal/server/index.mjs            # http://cal-portal.localhost:4810/portal/ and the public site beside it

node --test portal/test/*.test.mjs      # config, Docker guard (stubbed), and attacks on the data API with real tokens
node portal/test/journey.browser.mjs    # milestone 1 in real browsers; needs Playwright and the server running
node portal/test/privacy.browser.mjs    # whose work is shown: expiry, offline, other accounts, lost access, two tabs, back button

node portal/test/designer.browser.mjs   # an approved design studio's whole workflow, with a rep answering
node portal/test/dealer.browser.mjs     # a dealer, a rep and an admin: prices, quotes, revisions, customer copy and its PDF

node portal/test/home.browser.mjs       # every role's first page, proposal answers, hand-over, sign-in return paths
node portal/test/public.browser.mjs     # the public site with sign-in: guest, same product again, save, proposal, each role's home
node portal/test/tools.browser.mjs      # loans, claims, orders, downloads, and who is refused each file
node portal/test/start.browser.mjs      # the public Start a Project form, from the button to the rep's inbox
node portal/test/sales.browser.mjs      # inbox, pipeline, check-ins, order steps, commission, the week and the forecast
node portal/test/mailbox.browser.mjs    # connecting a mailbox at a made-up Google and Microsoft; see "Connected mailboxes"
node portal/test/leads.browser.mjs      # the Leads section: sectors, filters, one lead, and who is refused
node portal/test/additions.browser.mjs  # access log, system health, agent rules, quote memory, past quotes
node portal/test/website.browser.mjs    # the website editor: upload, review, publish, find it on every catalogue page, take it back
node portal/test/sliders.browser.mjs    # a slider photo: build it with mouse and keyboard, publish, use it as a visitor, take it off
node portal/test/pages.browser.mjs      # the page editor: words and a photo on About, preview, publish, back to the original
node portal/test/loop.browser.mjs       # website and sales: a wanted product leaves the website, and the rep is told
node portal/test/colors.browser.mjs     # the website's colors: an admin chooses, every visitor sees it, catalogs stay white
node portal/test/sign-in-switch.browser.mjs   # the authenticator switch, off and on again; run it on its own

node portal/scripts/stack.mjs down      # stop, keep data
node portal/scripts/stack.mjs reset     # delete this stack's data and start again
```

## Online test

`render.yaml` runs the same server against one Supabase project. There is no sign-up and no mail: each person is invited by a link that works once.
`node portal/scripts/hosted.mjs setup <instance id>` and `invite <email> <origin> [roles]` print the SQL for that project. They connect to nothing.
The project's data API must also serve the `portal` schema. Nobody but invited addresses can be added, even straight through Supabase.
This is a test, not the launch: no backups, mail or monitoring are set up, and it sleeps when nobody uses it.

### Six test accounts

`scripts/demo-seed.sql` fills a fresh test database so each role can be tried by hand. It also works on PostgreSQL without Docker:

```sh
psql -X -v ON_ERROR_STOP=1 -d <database> -f portal/scripts/demo-seed.sql
```

It checks these first, and changes nothing if one is missing:

- PostgreSQL 15 or newer over a local socket or loopback, migrations 0001 to 0011 applied, and no companies yet. It runs once.
- `client`, `designer`, `dealer`, `rep`, `executive` and `admin`, each `@cal-demo.test`, exist in `auth.users`: lowercase, confirmed, and not banned, deleted or anonymous. Every other account is also a `.test` address.
- None of the six has a staff role other than its own. The seed gives the last three theirs.

It must run as the owner of the `portal` tables, able to add and remove rows in `auth.sessions` (`id`, `user_id`, `aal`). `auth.jwt()` must read
the `request.jwt.claims` setting, and `auth.mfa_factors` must exist. The sessions it adds are gone before it commits. It never changes
accounts, passwords or two-step sign-in, so rep, executive and admin still need two-step sign-in to open their pages.

To only look at the pages, no Docker, database or account is needed:

```sh
node portal/scripts/preview.mjs           # every page from made-up data; open portal/.tmp/preview/index.html
node portal/scripts/preview.mjs --shots   # also pictures at 1280, 390 and 320 wide, a fit check and two PDFs; needs Playwright
node portal/scripts/preview.mjs --site --leads=leads.json   # the same as one page to publish privately, with real leads
```

It uses the portal's own view and style code with `test/fixtures-preview.mjs`, writes plain files and serves nothing.
It proves how pages look, not that anything is saved or protected.

If a command says `Refused`, something already uses this project's name but isn't marked as this instance's own.
The script will not remove it, and neither should a blanket Docker command: find out what it is and who made it first.
(A stack made with revision 1 has no marks and is refused for this reason.)

## How it fits together

- The portal server serves the public site from this folder unchanged and adds two script tags on the way out: `gate.js` first, `board-bridge.js` last. No public file is edited, so the published site has no login that can't work there.
- The browser holds one encrypted HttpOnly cookie, plus `cal_portal_hint`, which only says that this browser has been signed in. Tokens never reach page scripts or browser storage. The server has no privileged key: it calls the APIs as the visitor, and the database decides.
- The site's own storage keys only ever hold a guest's work. A signed-in person's board, unfinished spec sheets, product and chair configurations, compare list and recently viewed products are one entry, encrypted with a key that only their live session can fetch. `gate.js` answers the page's reads and writes; `store.js` decides for whom.
- In a browser that has been signed in, the public page's scripts are sent held back and start once identity is settled, so nothing is drawn and then removed. Guests get the page as it is, with no cookie and no wait.
- What you make as a guest moves into your account when you sign in. Where the account already has its own version, that one stays and the guest copy is left alone.
- Signing out deletes that person's board and work from every tab of that browser, after a warning if something is unfinished.

### When private work leaves the screen

| What happens | Private portal page | Public page showing someone's unfinished work |
| --- | --- | --- |
| Tab hidden, page left, or gone offline | At once: everything is taken out of the document | At once: covered, and not printable or focusable |
| Five minutes without use | Same | Same |
| Signed out, or another account, in another tab | At once, then on to sign-in or the other workspace | At once, then the page loads again from nothing |
| Session, membership, role or assignment ended on the server | Within about 5 seconds while the page is in view, and at once when the tab is shown again | Session: same. Memberships don't affect it |
| Back or forward button | Emptied when left, loaded again from the server | Covered until confirmed |

The same person with the same access gets the page back as it was, half-typed answers included. Actions never depend on
these checks: the server and database decide each one again, and a form left open by one account is refused under another (409).

- How the 5 seconds work: the page asks `/portal/api/mark` for one hash of the person's live session, memberships, trade approval, roles and assignments. That is one small indexed query. It doesn't build the page, renew the session or count as use, and it stops when the tab is hidden or unused for five minutes. Only a changed answer triggers the full check.
- **Print or save as PDF** confirms access first and does nothing if it has ended. The browser's own print command can't wait for an answer, so it follows the 5 seconds. A PDF or printout already made can't be taken back.
- Known limits. A private page in view can stay for about 5 seconds after access ended on the server, or up to about 12 if the server stops answering without refusing. A public page only checks the session, every 45 to 55 seconds. A withdrawn price or a changed quote is newer data rather than lost access, so an open page shows it when it is loaded again. Under the cover of a public page the text is still in that tab's memory until identity is settled. A public page waits up to four seconds for an identity answer, then starts without the account's work; an unfinished spec started in that state is not kept. A shared link can carry a configuration in its address, and that stays in the browser's history. Work locked for someone stays in the browser, encrypted, until they sign out there. Work that revision 3 left readable is locked on the first page load that reaches the server.
- Prices on a board come from the visitor's browser. They are labelled as unverified estimates everywhere and are never copied into a proposal or counted in the executive's proposal totals.

## Sign-in on the public site

The public files carry no login link, so the copy on GitHub Pages never shows one that can't work. When this server sends a
public page it adds one entry to the shared menu: "Sign in", or "My projects" once someone is signed in.

- From a product, the 3D Studio or a selection schedule, signing in returns to that exact address, model and quantity included.
- From any other page it opens the person's own home.
- Only addresses on this site are accepted. An address with a shared board in it isn't kept.

## Home, for each role

The first page after signing in answers "what should I do next?" from records that person may already read (`server/home.mjs`,
pure functions with their own tests). Nothing is estimated. An empty account says how to start.

- **Client**: a proposal to answer, a message not yet opened, a project to finish or send; the latest proposal, open quotes with the rep's name, saved configurations that open again in the configurator, recent projects. Designers and dealers also get their boards, samples, quotes and prices.
- **Answering a proposal**: approve with an optional PO number, ask for changes, or decline. An approval is final for that revision. An expired, replaced or partly unpriced proposal can't be approved. Cal staff can't answer.
- **Changes after a request**: while a request is open, every saved change to its project reaches it at once (migration 0011). The rep sees the new products and quantities, and who changed what from what to what.
  - A draft proposal moves to the new lines and keeps the prices of products that are still there.
  - A sent proposal keeps its own lines and total. If products, options or quantities differ, it can't be approved until the rep sends a new revision.
  - An approved proposal and its order never change. Both sides are told that the later change needs a new revision.
  - A closed request no longer follows its project.
- **Rep**: approved orders first, then the queue by waiting time, changes asked for, unread messages, follow-ups due, unsent drafts, proposals about to expire, samples and dealer quotes. A rep can hand a request to a colleague or back to the queue with a required note; access moves at once.
- **Executive**: what is waiting too long, median time to a rep and to the first proposal with the number of records behind each, and a CSV export. Read-only.
- **Admin**: applications, prices to check and dealers without a rep. No sales data.
- **How it works** (`/portal/how`, `server/how.mjs`): the steps of a project, where each one happens and what each status means, for the reader's own kind of account only.
- Next steps come before numbers on every home. Once a client has answered, staff see that answer instead of "Proposal sent". On a phone every table becomes a list, except the product comparison, which scrolls.
- "Unread" is set when a person opens a record, never by an open page checking its own access.

## The designer's workspace

Opens when an admin approves a company as Architect / Designer, and closes at once if the admin ends that access. Work is
kept, out of reach, in case access is approved again.

- **Spec boards**: rooms in order, with a reference, quantity, role (selected or alternate), a note for the client and a private note on each line. A board can start from a saved project. A stale copy never overwrites a colleague's.
- **Library**: exact configurations. Two configurations of one product are two variants. They come from boards, projects, or an unfinished configuration on a product page, which is checked against the published models and options first.
- **Compare**: two to four products from the public catalogue's published facts. It says which gap it is: no model chosen, a chosen model the maker hasn't published, or no published figure. Models match by the maker's exact code only. A renamed one ("TY67b8 (formerly TY678)") is found by its current code, and a code that two models share matches neither.
- **CAD and files**: the links each manufacturer publishes, read from this site's own product pages. Of 95 products, 22 have published CAD and 7 have Revit. Files cover the product family unless their name says otherwise. Anything missing becomes a request that a rep answers, including "it doesn't exist".
- **Samples**: requested per product, answered by a rep, with status and history on both sides.
- **Present or print**: a branded client page with no price and no private note in it. The browser's own print dialog makes the PDF.
- Prices attached by the browser are removed by the database before anything is stored here. Price lists are left out of the files.

## The dealer's workspace

Opens when an admin approves a company as Dealer, and closes at once if the admin ends that access.

- **Authorized prices**: an admin assigns a rep to the dealer. The rep prepares a dated price schedule (typed, or pasted from a spreadsheet), and a different person, an admin, approves it. Only then can that one dealer see it. Approved prices are never edited: copy, change, approve again, or withdraw.
- **Which price counts**: decided in the database for the business day in California. Project pricing for one quote comes before the company's, an exact configuration before "any configuration", and the newest schedule first. Nothing matching means "No authorized price". No price is guessed, and a price sent by a browser is ignored.
- **Quotes**: from a saved project or from nothing, with room, quantity, selling price, a note for the customer and a private note per line. If an authorized price changes, the draft says so and can't be issued until it is saved again.
- **Revisions**: issuing freezes the lines, authorized prices, selling prices and customer details. A database trigger refuses changes. Later price changes, withdrawals or ended access never alter them.
- **Customer copy**: built only from `portal.customer_proposal()`, which never selects a cost, schedule, margin or private note. The preview, print and PDF are that one page, under the dealer's own brand.
- **Working with Cal**: writing to the rep shares that quote. The rep sees products, quantities and authorized prices, and not the customer, selling prices or private notes. The rep can price just that quote.
- No real rates are in this repository. The tests and the preview use made-up ones.

## Loans, claims, orders and files

- **Loans and claims** (`/portal/c/:id/service`): a client, studio or dealer asks for a demo loan or reports a problem with a product, from their saved lines or the catalogue. An unsafe product goes to the top of every rep's day. A loan can't be marked out without a return date.
- **Approved is not ordered.** Approving a proposal records the decision and the PO number. The request then says "Approved, order not placed yet" until the rep records the manufacturer's order number and dates.
- **Files.** Every file is made on request, checked against the same row policies as its page, and sent as a download. Cells that a spreadsheet could run as a formula are neutralized.

| File | Who | Never contains |
| --- | --- | --- |
| Order sheet (CSV) | The rep who has the approved request | |
| Schedule (CSV) | The studio that owns the board | Prices, private notes |
| Cost worksheet (CSV) | The dealer that owns the quote; its name starts with `private-costs` | |
| SIF order file | The same dealer | Any price, customer name or private note |

The SIF file is held back until every line has a model number and every manufacturer a code. It carries no list price, because none here is verified. SIF differs between ordering programs: **it has not been imported into one yet**.

## Sales tools

Migration `0015_sales.sql`, `server/sales.mjs` (arithmetic), `sales-views.mjs`, `sales-routes.mjs` and `order-views.mjs`.

- **Saved boards** (migration 0028): on the website, saving the project board needs an account. The button leads to sign-up and, after the email is confirmed, straight back to the save page. A client's new board then waits in the Inbox (source "Saved project board") and in "Your next steps" as "Reach out to ...", with the person's name, email and the board as it is now. A client who already has a rep goes to that rep. When they ask for a quote it moves to that request by itself, with the same rep. The save page tells people the team can see the board and may reach out. Nothing is sent automatically. Boards of designers and dealers are never shown, and one company waits for a first reply at most five times. A test server without sign-up sends people to the sign-in page instead.
- **Start a Project** (`/portal/start`): the public form behind the website's button, open to anyone. It asks what Cal's own form asks, can include the products on a guest's project board, and leaves the project in the Inbox without a rep (source "Website form"). Limits: 10 an hour from one address and 30 an hour in all, then it asks people to call. It sends no email to anyone. The public files still link to `cal-ergonomics.com/start-a-project/`; `server/site.mjs` points them here only when the portal serves the site, so GitHub Pages keeps the working external form.
- **Email log**: removed on request. Migration 0027 closes it; what was written stays in the database (`email_log`, `email_days`).
- **Inbox** (`/portal/team/inbox`): everything that still needs a first reply, from the website and from calls, emails and visits a rep logs. Each has a rep, or says nobody yet, and a reply time in working days (Monday to Friday; holidays are not known). A private note is not a reply.
- **Design firms** (`/portal/team/leads/firms`, `server/firms.mjs`): the architects and designers named on leads, ranked by projects from the last year, then by cost of work, with contacts, Find people and the projects. Different spellings of one firm are joined; `same_firm` in `leads/rules.json` holds the ones no rule can tell.
- **My email** (`/portal/team/mail`, admins `/portal/admin/mail`): see "Connected mailboxes" below.
- **What to pursue and consider** (`server/lead-summary.mjs`): shown after “Find new leads”. Pursue holds strong matches with nothing in the way; Consider holds leads with one open question, named first. Each has a reason, items to pitch and the quickest way in. It comes from the points in `leads/rules.json`, uses no outside service, and leaves out leads already in the pipeline.
- **Weekly people lookup** (`server/firm-lookup.mjs`, migration `0017`): the first rep to open the dashboard after Monday 6 AM starts it with their own access; it runs behind the page, asks about the busiest design firms nobody has looked up, and stops at 20 credits a week and 80 a calendar month. To change the cap: `update portal_private.lookup_settings set monthly_cap = 80, weekly_cap = 20;`. Every credit, automatic or by hand, is in `portal.people_credits`.
- **Find people** (`/portal/team/leads/<id>/find`): asks People Data Labs who holds the sector's job titles at one company on the lead. It sends the company and the titles, asks for at most five people, and shows name, title, company and LinkedIn link; the rep opens the profile and saves the right one. LinkedIn itself is never read. Each person returned costs one credit; no match is free. What was found is kept in `people_searches` (migration `0016`), so opening it again is free; a list can be searched again after a month. It needs `CAL_PDL_KEY` (optional, a private server setting, never in the repository). `test/people.test.mjs` uses made-up answers only.
- **Pipeline** (`/portal/team/pipeline`): website requests and projects a rep adds, in one list with value, stage, next step and date. `/pipeline/new?lead=<id>` starts from a lead; its value stays empty, because a permit's cost is not a furniture budget. A project that turns into a website request is linked and counted once.
- **Forecast** (`/portal/executive/forecast`, CSV): the value is the sent proposal's total, or the rep's estimate. A project without a value is listed as missing one and not counted. Weighted is value times chance. An ordered project is shown on its own and left out of the estimate, here and in the week.
- **Check-ins** (`/portal/team/checkins`): designers, dealers and clients, one rep each, with who is due. Nothing is sent from here.
- **This week** (`/portal/executive/week`): what came in, reply times, quotes, wins, check-ins and stuck work, by rep. Goals show only once an admin sets them.
- **Commission** (`/portal/admin/commission`, read-only for executives): each manufacturer's rate times the approved net price, at the rate that counted on the order day, against recorded payments. No rate means "No rate set", never an estimate. A wrong payment is cancelled with a reason, not erased. The agreement with each manufacturer decides; this base is an assumption to check.
- **Orders** (`/portal/c/:id/orders`): clients, designers and dealers follow ordered, confirmed, shipped and delivered, with late dates and every date change. The rep records each step by hand.
- **Sales rules** (`/portal/admin/rules`): reply time, check-in gap, chance by stage and weekly goals. The first values are placeholders and every page that uses them says so until an admin saves the rules.

No real commission rate, sales figure or goal is in this repository.

## Access log, system health, agent rules and quote memory

Migrations 0024 to 0026. Nothing here uses AI, sends anything or calls an outside service.

- **Access log** (`/portal/admin/audit`, admins). `portal.access_log` holds each Cal team page someone opened, once per record in ten minutes, and `portal.audit_log` holds the changes. Neither can be edited or deleted. Records are named by number. It can't see someone who works directly in the database or the hosting account.
- **System health** (`/portal/system`, developers). The server counts pages, slow pages (over 1.5 seconds) and errors, and reports once a minute through `portal.report_system`, which needs the instance id. An error is kept as its type and the line of our own code, never its text. Kept for 60 days. The server can't report while the database is away; it keeps the numbers and sends them after.
- **Developer role**: an admin gives it on the People page. Nobody can give themselves a role, so a sole admin adds it in the database: `insert into portal.staff_roles (user_id, role) values ('<user>', 'developer');`
- **Agent rules** (`/portal/admin/agents`, admins). What Cal wants from each planned assistant, with every earlier version. Nothing is connected. Code added later must read `portal.agent_rules` before each run and stop when `allowed` is false. The fixed limits are in `server/agents.mjs`, not in a setting.
- **Quote memory** (`/portal/team/memory`). When a proposal is sent, a trigger keeps its prices, the first draft and the revision before; the rep adds why. A rep sees the requests they may open, an executive sees all of it. While a rep prices a request, each line shows the last price quoted for that product.
- **Past quotes** (`/portal/team/memory/past`). A rep brings in an Excel or CSV file or pasted rows (`server/past-read.mjs`), checks each quote and then adds the list. Cost, margin, markup and commission columns are left out before anything is saved. A product is matched only by its whole name. PDFs are not read.

## Connected mailboxes

Migration 0040, `server/mailbox*.mjs`. A rep presses "Connect my email", signs in on Google's or Microsoft's own page, and emails with clients are filed under the right request (quote and order), project, firm or lead.

- **What is read:** who, when, the subject and a link, from the inbox and sent mail, 14 days back at first. The permissions are `gmail.metadata` and `Mail.ReadBasic`: with them the text and attachments can't be read, and nothing can be sent, changed or deleted.
- **Filing by itself** only when an order number, a conversation, or a known address with one possible place leaves no doubt (`match` in `mailbox.mjs`). Anything else waits under "To file" with suggestions. Mail inside Cal and newsletters are skipped.
- **Who sees it:** a filed email follows the rules of its record. An unfiled or private one is its owner's alone and is deleted after 30 days. Subjects about pay, commission or legal matters start as private. Admins see who is connected, never an email.
- **What a sent email does:** it is the first reply to a request or project, and a check-in with a firm, at most one history line a day. Taking it off the record undoes that.
- **When it reads:** every five minutes at most, while the rep uses the dashboard, with the rep's own access. There is no reading at night, because this server has no key of its own to the data. At most 300 emails a folder each time; the page says if there were more.
- **The key** to a mailbox is sealed with `CAL_COOKIE_KEY` before it is stored. Changing that value means everyone connects again. Disconnecting deletes it, and so does losing the rep role. Google also gets it back when a rep disconnects; Microsoft has no way to do that for one app.
- **The assistant is off** (`ASSISTANT` in `mailbox.mjs`), and nothing is behind the switch yet. It needs an approved Claude API budget, wider permissions (`gmail.readonly`, `Mail.Read`) and a new consent from each person.

Set-up, by someone at Cal, in Cal's own Google Workspace (audience "Internal") or Microsoft Entra ("this organization only"). `/portal/admin/mail` lists the steps and the exact redirect address. Then in Render:
`CAL_MAIL_ALLOWED` (addresses or domains that may connect; without it nobody can), and `CAL_GOOGLE_ID` + `CAL_GOOGLE_SECRET` or `CAL_MICROSOFT_ID` + `CAL_MICROSOFT_SECRET` + `CAL_MICROSOFT_TENANT`.

To try it without any account, add these to `portal/.env.local`, restart the portal, and run the browser test, which starts `test/fake-mail.mjs` itself. No real mailbox has been connected yet.

```
CAL_MAIL_TEST=http://127.0.0.1:4815
CAL_GOOGLE_ID=made-up
CAL_GOOGLE_SECRET=made-up
CAL_MICROSOFT_ID=made-up
CAL_MICROSOFT_SECRET=made-up
CAL_MICROSOFT_TENANT=cal
CAL_MAIL_ALLOWED=mailbox.example
```

## What a page says after saving

`server/said.mjs` lists each form whose result is otherwise easy to miss, with one sentence for it. After a save the browser holds the name of that sentence in a cookie for a minute, and the next page shows it once. A new form needs a line there, unless its page has its own `?done=` or `?saved=` message. Amounts that can't be worked out say “Not known”, never $0.

## The website editor

Migrations 0021 to 0023 and 0031. Workspace `/portal/website`, for people with a Cal staff role whom an admin made a website editor on the People page. Nobody can do that for themselves, so a company with one admin adds the first editor in the database:
`insert into portal.site_editors (user_id, granted_by) values ('<user>', '<user>');`

1. **The record** (`portal.products`) holds the 85 families from `products/catalog-data.js`. Every change adds a row to `product_versions`, so any version can come back. A new database is filled from those files the first time an editor opens the workspace (migration 0022), or by `scripts/products.mjs`.
2. **Upload** one manufacturer's catalog: `.xlsx`, `.csv` or pasted rows are read by `server/catalog-read.mjs`. Price columns are left out and amounts are taken out of descriptions; the database refuses unknown keys as well. Photos are made smaller in the browser.
3. **Review**: new, changed, unclear and, for a complete range, missing products. The same name is a match; a likeness is only ever a question. A person approves, skips or corrects each one.
4. **Publish**: `server/site-overlay.mjs` lays the approved changes over the library, the maker's page, the scroll catalogs, the lists of catalogs, the product page and the project board as this server sends them. `server/site-record.mjs` gives the dashboard the same copy. Papers sent earlier keep the names they were sent with.
5. **Take back** a whole catalog, or one product to an earlier version. A newer change is never overwritten: it has to be taken back first.

**Slider photos** (migration 0023, `/portal/website/sliders`): a photo of a room, an outline around each piece, and the products each piece stands for, with an optional second photo of the same view. `public/sliders.js` is the builder; `server/room-photo.mjs` draws the result for the website and the preview alike. A published one has its own page at `/rooms/<name>/`, is listed under Spaces, and shows on the page of every maker and product in it. Drafts are private, every published version is kept, and a product that leaves the website leaves the photo too.

**Pages** (migration 0031, `/portal/website/pages`): the words on Home, About, Showroom, Spaces and Manufacturers, and the photos on About and Spaces. `server/site-pages.mjs` finds the pieces in the page itself, so there is no second copy of the page to keep in step: headings, texts, list items and captions that hold nothing but words, bold, slanted words and line breaks. A change is stored against a fingerprint of the words it replaced. If those words are later changed in the file, the change stops applying and the editor says so. The preview is the real page with the draft in it, for editors only. Links, menus, counts, the footer, phone and address, and adding or removing a team member still need the files.

Limits: the site's own files, and so the copy on GitHub Pages, don't change. A PDF is kept beside the draft and typed in by hand (`readPdf` in `catalog-read.mjs` is where an assistant would go; none is connected). The seven rooms on the homepage are still changed by hand; a new product joins a room through a slider photo. Models can be added and changed, and leave only by going back to an earlier version. Files and photos are kept in the database, up to 150 MB each, which is enough for a test and not for the launch.

## Website and sales, both ways

Migrations 0032 and 0033, `server/loop.mjs`. Reps have **Product changes** (`/portal/team/products`): what differs on the website from 60 days ago, with their own open requests and the leads it would be pitched to. A product that left the website while a client waits is also a next step on Home. Website editors have **Suggestions** (`/portal/website/ideas`): what clients asked for in 12 months, what of that no room or slider photo shows, and which kinds of space the leads need.

- Only requests a client sent are counted. Saved boards are the client’s own and are left out. Editors see counts, never a client or lead name.
- The homepage rooms offer ten products under older ids. Six count with the product they belong to (`calSectionOf`); the other four have no page and are listed on their own.
- Nothing is sent to anyone, and nothing on the website changes by itself.
- Not here: searches without a result and page views. The website records neither, and collecting them needs Cal’s decision on consent first.

## Website colors

Migration 0030. `/portal/admin/colors`, admins only. One choice sets the colour template of the whole public site as this server sends it, and is written to the audit history. `server/site-colors.mjs` writes it into each page that loads `assets/templates.js`; product, catalogue, maker and library pages don't, so they stay white. `/?template=navy` previews a template without choosing it.

- The colours come from the site's own stylesheets. After editing one, run `python3 tools/theme/templates.py` (`--check` says whether that is needed).
- The copy on GitHub Pages doesn't change. Its colours are `SITE_DEFAULT` in `assets/templates.js`.

## Not built yet

- Dealers can't send a proposal from here or have it accepted online: they send the PDF. Dealers place their own orders: the SIF file is a starting point, not a submission. There is no tax or freight calculation, no volume breaks and one currency.
- Designers can't share a presentation by link: they send the PDF. Sample shipping isn't connected to a carrier. Manufacturer links open other sites and aren't rechecked here.
- Photos on a claim (people describe the problem in words), carrier tracking, email notifications, appointments, comparing versions.
- Engagement and time saved: the executive page says they are not measured. Commission shares for each rep, and importing a manufacturer's statement.
- Checking browser prices against a price list on the server.
- Production: needs its own Cal-only origin (not github.io, which other sites share), HTTPS, a mail provider, shared rate limits, backups and an outside security review.

## Who can do what

Signed-in people have `select` only, limited by row policies. Every change goes through a named function in
`db/migrations` that checks the caller. There are no direct writes for anyone, admins included.

| Who | Sees | Can do |
| --- | --- | --- |
| Architect / Designer (approved) | Also own spec boards, library, comparisons, sample and file requests | Everything on them; owners set the brand |
| Client, designer, dealer | Own companies, boards, requests, sent proposals | Save boards, submit requests, answer proposals, message the rep, ask for loans, report problems; owners also invite and remove people |
| Dealer (approved) | Also own authorized prices, quotes and margins | Quote, issue, message the rep; owners set the brand |
| Rep | Also unassigned inquiries, projects and firms and their own; never commission | Log inquiries, keep projects and check-ins, hand them over |
| Rep | Unassigned quote, sample and file requests and their own; never a studio's boards. For assigned dealers: price schedules and shared quotes without the customer or selling prices | Take a request, write notes, proposals, updates and follow-ups, record the order after approval, answer loans and claims, hand over, close as won or lost; prepare dealer prices |
| Executive | All requests, projects, stages, proposals, notes, check-ins, forecast and commission | Nothing: read-only |
| Admin | People, staff roles, trade applications, submitted dealer prices, the access log. For commission: request and order numbers, products and amounts, never the client | Choose the website’s colors, set commission rates and sales rules, record commission payments, Grant or revoke staff access (never their own), review trade applications, end trade access, assign dealer reps, approve dealer prices prepared by someone else, write the agent rules |
| Developer | System health only: error codes, slow pages, background jobs. No client, name, price or message | Nothing |

- The authenticator step has one switch, `portal_private.sign_in.two_step`, on by default (migration 0012). Only the private online test may turn it off. **Turn it on before launch**; people keep their authenticators.
- Once someone has two-step sign-in, a password alone opens nothing. Staff roles only count after it, and can only be granted to someone who has already set it up.
- Signing out, removal from a company and losing a role take effect immediately, before the token expires.
- Staff see a client's project only through a request: what was submitted, and changes saved to it while the request is open. They never see projects without a request, or unsaved changes in a browser.
- "Not found" and "not yours" give the same answer.
