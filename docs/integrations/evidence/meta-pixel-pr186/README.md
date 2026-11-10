# Meta Pixel — real-browser verification evidence (PR #186)

What this folder is: the output of one complete run of the real-browser
verification, and of the race check, both described in the
[verification report](../../meta-pixel-verification.md), and the scripts that
produced them.

| File | What it is |
| --- | --- |
| [results.json](results.json) | Every check with its result and the data it was judged on; the orders used and which were released; the server's release records; the consent records; every request to a Meta host. |
| [network-log.json](network-log.json) | Every Meta-related request, in the order the pages made them: requests to Meta hosts, and calls to the Pixel configuration, claim, consent and admin settings endpoints, with request body, status and answer. |
| [screenshots/](screenshots) | Nine screenshots taken by the run: admin settings, the consent prompt, the Privacy page before and after withdrawal, and others. |
| [scripts/verify.cjs](scripts/verify.cjs) | The scenarios and checks. |
| [scripts/harness.cjs](scripts/harness.cjs) | Browser set-up, request logging, sign-in. |
| [scripts/fbevents-stand-in.js](scripts/fbevents-stand-in.js) | The stand-in served in place of Meta's library. |
| [scripts/db.cjs](scripts/db.cjs), [scripts/reset-db.cjs](scripts/reset-db.cjs) | Connection to, and re-creation of, the verification database. |
| [race-results.json](race-results.json) | The race check: 40 claims at the same instant, three rounds. |
| [race-control-results.json](race-control-results.json) | The same check with the server's per-user lock taken out on purpose. **It is meant to show failures.** |
| [scripts/race.cjs](scripts/race.cjs) | The race check. |

## The run recorded here

- 149 checks, 149 passed, 0 failed. Run on 10 November 2026, 10:38 UTC.
- Chromium 153 (headless), driven by Playwright 1.63.
- Website: production build of this branch. API: this branch.
- Database: `wmpc_verify`, a fresh copy of the clean demo database. The demo
  database itself was not touched.
- Pixel ID: `123456789012345`, a placeholder. It is not a real Pixel.

## The race check

A separate, shorter run with no browser. It asks one question: if many requests
for the same customer's conversions arrive at the same instant, is each
conversion handed out once?

- 12 paid orders waiting, then 40 claims sent together from two sessions of the
  same customer. Three rounds. Real API, real PostgreSQL.
- Result: 17 checks, 17 passed. In every round exactly 12 conversions were
  handed out, no event ID twice, and the release ledger had one row per order.
- Control: the same run with the per-user lock removed from the server code.
  It handed conversions out two and four times over (24 and 48 instead of 12)
  and failed 7 of the 17 checks. So the check does notice a double release, and
  the lock is what prevents one. The lock was put back; the file checksum was
  compared before and after.

## What it does not show

**Meta's own library was not used.** Meta's servers cannot be reached from the
machine the run was made on. Requests for Meta's script were answered with the
stand-in in this folder, and requests to `facebook.com/tr` were answered
locally. Nothing left the machine.

So this run shows what WMPC asks Meta's library to do, in what order, and what
it does not do. It does not show how Meta's real library behaves, and it shows
nothing about what Meta records. That is what the
[Events Manager runbook](../../meta-pixel-events-manager-runbook.md) is for.

Other things to know when reading the results:

- Orders and appointments were written straight into the verification database,
  because paying for an order needs a payment provider. Refund requests and
  sourcing requests went through the real API. One refund was then set to
  REJECTED in the database, and for one scenario the Pixel's activation time
  was moved back in the database; both are marked in the script.
- Scenario C0 is a control. It makes the forbidden things happen on purpose — a
  request for Meta's script, an event, a request to another third party — to
  prove that the checks would notice them. Its browser is left out of the
  totals.

## Running it again

You need the backend and frontend dependencies installed (`npm ci` in
`backend` and in `frontend`), the local development database, and a Chromium
that Playwright can drive.

1. Start the local database and load the demo data, as for local development:
   `npm run db:local` in `backend` (leave it running), then
   `npm run db:local:migrate`, `npm run db:local:reference` and
   `npm run db:seed:demo`.
2. Make sure nothing is connected to the demo database, then create the
   verification copy: `node scripts/reset-db.cjs` from this folder.
3. Start the API against the copy: in `backend`, run `npm run dev:local` with
   the environment variable `DATABASE_URL` set to the value in the local
   environment file with the database name changed to `wmpc_verify`.
4. Build and start the website: in `frontend`, `npm run build`, then start the
   built site on port 3000.
5. Run `node scripts/verify.cjs` from this folder. Set `WMPC_EVIDENCE` to the
   folder the results should be written to, and `WMPC_CHROMIUM` to a Chromium
   binary if Playwright has none installed.

Run step 2 again before every run: the scenarios assume an empty order table
and a Pixel that has never been switched on. A full run takes about four
minutes and exits with code 0 only if every check passed.

The race check needs steps 1 to 3 only: `node scripts/race.cjs` from this
folder. It takes a few seconds.
