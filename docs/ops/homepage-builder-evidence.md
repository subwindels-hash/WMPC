# Homepage Builder: evidence report

Branch `arena/466c98d3-wmpc`, compared with `main` at `cd9f414`. Run on 2026-12-23/24 in a
4 GB development sandbox with embedded PostgreSQL, miniredis and Chromium.

**Verdict: not ready for production approval.** CI will fail on licensing drift, and staging,
malware scanning, real vendor listings and browser coverage are not verified. A pull request
would also carry the Supplier Network Phase 1 work, which is on the same branch.

## Requested items

| # | Item | Status |
| - | ---- | ------ |
| 1 | Header and footer site-wide | Done for public pages. Dashboards, profile and the B2B storefront keep their own headers. |
| 2 | Search repositioning | Done for the homepage header: in the row, above, below or hidden. |
| 3 | Account icon visibility | Done for cart, account, wishlist and notifications on the homepage header. A hidden icon is listed in the site menu. |
| 4 | Product sections with real vendor listings | **Not verified.** Every source was tested with non-demo test records. The development catalogue holds only demo products, so custom sections are empty there. |
| 5 | Malware scanning | **Not verified.** Browser runs used a stub that passes every file. The ClamAV integration exists but was never run against ClamAV. |
| 6 | Staging database tests | **Not verified.** Local PostgreSQL only. |
| 7 | Safari, Firefox, real phones | **Not verified.** Chromium only, at desktop, tablet and phone window sizes. |
| 8 | `loading:check` | Fixed. 11 loading files added for pages that already lacked them on `main`. |
| 9 | Feature freeze approval | **Pending the owner.** `freeze:check` passes with entries marked "OWNER SIGN-OFF PENDING"; a pass is not approval. |

## Results

| Check | Result |
| ----- | ------ |
| Backend tests, without database | 6594 passed, 1 failed, 1072 skipped. The failure was a stale documentation portal; regenerated, and that file then passed 8/8. The full suite was not repeated afterwards. |
| Database suites, all in one database | 1682 passed, 70 failed, 29 skipped (160 files). See below. |
| Frontend tests | 3459/3459 |
| Frontend lint, typecheck, production build | Passed (386 static pages) |
| Backend lint | Passed |
| Backend typecheck | **Partial.** No errors in the 21 changed source files or in the files the chunked run reached (0–809, 811–813). The whole project runs out of memory here. |
| Backend build, release gate (`npm run gate`) | **Not run** |
| Browser workflow (`homepage-builder-live-check.cjs`) | Passed twice in a row, no page errors, no horizontal overflow |
| Freeze, capability, docs, SDK, OpenAPI, GraphQL and other drift checks | Passed |
| `license:drift` | **Fails** (passes on `main`) |

### The 70 database failures

- 67 were in `licenseActivation`, which needs its own database. On one, 3 still fail.
- 2 were in `licensing`.
- 1 was caused by this branch: the restore drill expected 926 tables, and the supplier
  migration adds 3. The expected count is corrected and the file passes 6/6.

The remaining 3 activation and 2 licensing failures also occur on a clean export of `main`.

## Defects found and fixed in this round

- Vendor cards linked to `/stores/{profile id}`; the store page takes the seller's user id.
- The seed created a Super Admin with a published password in any environment.

## Open issues

- **`license:drift` needs a review.** It reports changes to scope, dependencies, backend, SDK
  and checks. `docs/licensing/acceptance.md` requires a recorded review before the reference
  is replaced, so it was left unchanged.
- The automotive source lists parts and bicycles only. Vehicles for sale are not shown.
- Store pages request `/storefront/vendors/:id` for their search metadata and get 404. This
  code is unchanged from `main`.

## Needed from the owner

1. Rotate the Super Admin and demo passwords on every deployed account. Re-seeding does not
   change existing passwords.
2. Approve or reject the freeze exceptions, including the new routes and pages.
3. Have the licensing changes reviewed.
4. Provide staging with ClamAV and private S3, then run uploads and the database tests there.
5. Check product sections against real vendor listings.
6. Test Safari, Firefox and real phones.
7. Confirm that the Admin role now needs a grant to edit or publish the homepage.
