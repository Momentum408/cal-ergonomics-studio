# Lead finder

Finds companies in the Bay Area that are about to need furniture, from building permits and news, and ranks them for the
Leads section of the dashboard (`/portal/team/leads`). It needs Node 22 and nothing else. It contacts nobody.

```sh
node leads/cli.mjs permits sf --days 30        # San Francisco building permits (jobs of $100,000 and up; add --min 250000 for fewer offices)
node leads/cli.mjs permits sj                  # San José permits still open
node leads/cli.mjs import leads.json           # leads from the weekly news search, see FINDER.md
node leads/cli.mjs contacts contacts.json      # who to reach at each company, see FINDER.md
node leads/cli.mjs list
node --test leads/test/*.test.mjs
```

FINDER.md is the weekly run, step by step.

## What a lead says

Who and where, what the work is, its budget or size, how far the permit is, the architect, contractor and building owner
where the city names them, which of Cal's lines fit, a score with its reasons, and a link to the source. No source, no lead.

## Good to know

- Real leads live in `leads/.data/` (or the folder in `CAL_LEADS_DATA`), which git ignores. This repository is public, so
  never commit them.
- Only company names are kept from permits. The people named there are left out. Contacts are business details that a company
  publishes itself, each with a link to the page. Those from a directory are marked to confirm.
- The dashboard drafts a phone pitch and an email for each contact. It never dials or sends: the rep does, from their own phone and email.
- "LinkedIn tools" on a lead opens people searches by job title (`titles` in `rules.json`) and drafts a message to copy. LinkedIn does
  not allow automated activity, so nothing here signs in, reads or sends there. A rep saves the right person by hand.
- Scores come from `rules.json`. They are a starting guess until Cal has wins and losses to compare.
- Offices are searched by `--days` and `--min`. Healthcare, education and labs file far fewer permits, so they always go back
  180 days from $100,000 (`OTHER` in `lib/permits.mjs`).
- The dashboard's "Find new leads" button runs the same two permit searches (`portal/server/lead-search.mjs`) and gives a lead the
  same id as the weekly run. It doesn't read the news or look for contacts.
- `items_when` in `rules.json` puts items for the rooms a project mentions first, before the usual ones for its sector.
- Finding a lead again refreshes it and keeps the day it was first found. An older story only adds its link.
- San Francisco permits rarely name the tenant. San José ones often do. Behind a proxy, set `NODE_USE_ENV_PROXY=1`.
