# Meta Pixel — real-browser verification evidence (PR #186)

What this folder is: the output of one complete run of the real-browser
verification, and of the race check, both described in the
[verification report](../../meta-pixel-verification.md), and the scripts that
produced them.

**This is not evidence of what Meta receives.** Meta's library was replaced by
a stand-in and nothing left the machine. It does not count towards the
[Events Manager runbook](../../meta-pixel-events-manager-runbook.md), which has
not been run.

Everything here was produced again on 10 November 2026, after the owner
decided that consent is prospective only. The earlier run, made under the
72-hour look-back, is no longer in this folder; it is in the Git history at
commit `8741336`.

| File | What it is |
| --- | --- |
| [results.json](results.json) | Every check with its result and the data it was judged on; the orders used and which were released; the server's release records; the consent records; every request to a Meta host. |
| [network-log.json](network-log.json) | Every Meta-related request, in the order the pages made them: requests to Meta hosts, and calls to the Pixel configuration, claim, consent and admin settings endpoints, with request body, status and answer. |
| [screenshots/](screenshots) | Ten screenshots taken by the run: admin settings (with the note that Sign Up is never sent), the consent prompt, the Privacy page before any answer and before and after withdrawal, and others. |
| [scripts/verify.cjs](scripts/verify.cjs) | The scenarios and checks. |
| [scripts/harness.cjs](scripts/harness.cjs) | Browser set-up, request logging, sign-in. |
| [scripts/fbevents-stand-in.js](scripts/fbevents-stand-in.js) | The stand-in served in place of Meta's library. |
| [scripts/db.cjs](scripts/db.cjs), [scripts/reset-db.cjs](scripts/reset-db.cjs) | Connection to, and re-creation of, the verification database. |
| [race-results.json](race-results.json) | The race check: 40 claims at the same instant, three rounds, with one order paid before consent that must never be handed out. |
| [race-control-results.json](race-control-results.json) | The same check with the server's per-user lock taken out on purpose. **It is meant to show failures.** |
| [scripts/race.cjs](scripts/race.cjs) | The race check. |

## The run recorded here

- 178 checks, 178 passed, 0 failed. Run on 10 November 2026, 13:06 UTC.
- Chromium 153 (headless), driven by Playwright 1.63.
- Website: production build of this branch. API: this branch.
- Database: `wmpc_verify`, a fresh copy of the clean demo database. The demo
  database itself was not touched.
- Pixel ID: `123456789012345`, a placeholder. It is not a real Pixel.

### What it shows about consent being prospective only

Most scenarios have two halves: something done before "Allow", which must
stay unreported, and the same thing done after it.

- 30 orders were created. 7 were reported, each paid after the consent that
  covered it. The other 23 were not:
  - 15 were dated before the consent that could have covered them: 8 that were
    waiting when customer A first allowed (2 of them completed sales, which the
    earlier rule would have reported), 2 from the time customer A had
    withdrawn, 1 paid before a second browser's own opt-in, and 4 of customer
    B's from before B allowed;
  - 6 were paid after consent but were not completed sales (pending, cancelled,
    refunded, a demo order, a refund in progress, a cancellation time);
  - 1 was paid before the Pixel was switched on, and 1 while it was off.
- In scenario S4, customer A had a paid order and a delivered order waiting
  when they clicked "Allow". Neither was reported, then or later. Under the
  earlier rule both would have been.
- In scenario S12 the Pixel counts as having been on for 200 hours, and three
  payments made 80 hours, 60 hours and one hour before the customer allowed
  are all left out.
- In scenario S10 a new account allows: no sign-up is reported, although the
  admin has Sign Up switched on.
- The last block of checks reads every release record back from the database
  and compares two times: when the order, request or booking happened, and the
  consent moment written in its release record. All 9 happened after.
  `results.json` lists both times for each under `releaseTimes`.
- Events sent in the whole run: 7 purchases, 1 lead, 1 booking, no sign-up.

## The race check

A separate, shorter run with no browser. It asks one question: if many requests
for the same customer's conversions arrive at the same instant, is each
conversion handed out once?

- Consent first — the account's and both devices' — then 12 orders paid, then
  40 claims sent together from two sessions of the same customer. Three rounds.
  Real API, real PostgreSQL. One further order was paid before consent.
- Result: 22 checks, 22 passed. In every round exactly 12 conversions were
  handed out, no event ID twice, and the release ledger had one row per order.
  The order paid before consent was never handed out, to any of the 120 claims.
- Control: the same run with the per-user lock removed from the server code.
  It handed conversions out two and six times over (24 and 72 instead of 12)
  and failed 8 of the 22 checks. So the check does notice a double release, and
  the lock is what prevents one. Even then the order paid before consent was
  not handed out: that rule does not depend on the lock. The lock was put
  back; the file checksum was compared before and after.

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
  sourcing requests went through the real API. Two refunds were then set to
  REJECTED in the database, and for one scenario (S12) the Pixel's activation
  time was moved back in the database and put back afterwards; both are marked
  in the script.
- "Before" and "after" are seconds apart in this run. That is enough to test
  the rule, which compares times, but it is not a test over days.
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
and a Pixel that has never been switched on. A full run takes about five
minutes and exits with code 0 only if every check passed.

The race check needs steps 1 to 3 only: `node scripts/race.cjs` from this
folder. It takes a few seconds.
