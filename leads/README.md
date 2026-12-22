# Lead desk

Finds companies that are about to need furniture, ranks them, and prepares emails for a Cal rep to approve and send.
It runs on one computer, needs Node 22 and nothing else. **It can't send email.** An approved email opens in the rep's own
Gmail, and the rep presses Send.

```sh
node leads/cli.mjs serve                       # the desk, at http://127.0.0.1:4830/
node leads/cli.mjs permits sf --days 30        # San Francisco building permits (jobs of $100,000 and up; add --min 250000 to see fewer)
node leads/cli.mjs permits sj                  # San José permits, the city's own last-30-days list
node leads/cli.mjs import leads.json           # leads from the weekly search, see FINDER.md
node --test leads/test/*.test.mjs
```

## How a lead moves

1. **Found.** A permit, or a news item with a link. No source, no lead.
2. **Checked.** A person opens the source and confirms it. City permits count as checked.
3. **Person added.** The rep adds a name and work email, and where the address came from.
4. **Drafted, read, approved.** Any change after approval cancels it.
5. **Sent by the rep**, then recorded. Follow-ups are due after 5 and 8 working days, and stop after three emails.
6. **Replied, meeting, won or not a fit.**

Every email carries Cal's address and a way to say no. "They asked us to stop" removes drafts and blocks that address for
good; add a web domain on the Do not contact page to block a whole company. This follows the FTC's
[CAN-SPAM guide](https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business), which covers
business email too. It is not legal advice.

## Good to know

- Real leads live in `leads/.data/` (or the folder in `CAL_LEADS_DATA`), which git ignores. This repository is public, so
  never commit them.
- Scores come from `rules.json`. They are a starting guess until Cal has wins and losses to compare.
- The desk has no sign-in, so it only answers the computer it runs on. Several reps sharing it needs the portal's sign-in.
- It is not connected to the portal on branch `ce-portal`. `lib/next.mjs` uses the same to-do shape, to make that easy later.
- San Francisco permits do not name the tenant. San José ones often do. Behind a proxy, set `NODE_USE_ENV_PROXY=1`.
- "Sent" and "Replied" are recorded by hand. Nothing reads a mailbox.
