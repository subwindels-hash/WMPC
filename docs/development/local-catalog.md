# Local catalog backend (development only)

The homepage already renders the product discovery and food quick-order sections.
They use `/api/v1/storefront/feed` and `/api/v1/food/vendors` through the frontend's
existing same-origin proxy. An offline backend cannot provide real listings.

## Start locally

Requires Node 22+, installed backend dependencies and the embedded PostgreSQL
binary package already declared in `backend/package.json`.

1. In one terminal: `npm --prefix backend run db:local`.
2. After the database is ready: `npm --prefix backend run db:local:migrate`.
3. Bootstrap reference data only: `npm --prefix backend run db:local:reference`.
4. In another terminal: `npm --prefix backend run dev:local`.
5. Start the existing frontend on port 3000 (the Arena preview already does this).

The database listens **only on 127.0.0.1:55433**. The isolated database is named
`wmpc_local`. The script creates random database/JWT credentials in the gitignored
`backend/.env.local` with owner-only permissions and never logs them. Existing
configuration is not overwritten. It refuses non-local connection details and
production mode. Runtime uses the existing `wmpc_runtime` role and RLS policies;
no auth, tenant, permission, pricing or payment checks are bypassed.

The local API uses the existing development rate-limit override (5,000 general
requests per 15 minutes because preview traffic shares a proxy IP). Dedicated
auth limits are unchanged. This is not a production configuration.

Database files and the random bootstrap-admin credential are under
`backend/.cache/`. Normal stop/start preserves the database; this was verified.
Cache/config files are intentionally excluded from Git and Arena snapshots.
Export/back up real data securely before resetting the sandbox. This is not
persistent hosted staging or production storage.

## No fictional inventory

`db:local:reference` creates only the platform tenant, roles and existing role
permissions, using the guarded `--reference-only` seed mode. It creates **no
users, shared administrator password, products, food menus, reviews or financial
records**. Do **not** run the general `db:seed` to populate a real marketplace:
that legacy command includes demonstration users and listings.

At initial verification there were **0 users, 0 products and 0 food menus**.
Both public catalog endpoints returned HTTP 200 with empty records. The homepage
therefore shows honest empty states, not API errors or sample kitchens.

To display actual listings, provide an authorized catalog export or publish your
real records through the existing tenant-scoped owner/admin APIs and workflows:

- Products must have their real vendor/category ownership and ACTIVE status.
- Food vendors need a real vendor profile, active food menu/category, available
  dishes and linked ACTIVE products. Quick-add additionally requires valid price,
  positive stock and an open kitchen.
- Stock, prices, verification and ratings must come from authoritative data.
- Account/tenant provisioning and category setup are still required for a fresh
  database; no privileged user was silently created and no tenant was inferred
  for future writes. Do not send passwords/tokens in chat.

## Verification

- 87 existing migrations applied to this isolated local database only; rerunning
  skipped all 87. No migration SQL or production database was changed.
- 6 reference roles and 59 permissions; reference seed is repeatable.
- Local database/API restart succeeded, preserving reference data and migrations.
- Both startup/seed guards reject production mode.
- Real-browser checks at 360, 390, 768, 1024 and 1440 show one product section and
  one food quick-order section, no failed-catalog notice and no sample kitchens.
- A real-backend guest redirect bug was found: the B2B header mounted the private
  notification poller for guests. It now shows a sign-in link instead; signed-in
  notifications retain their existing component. No auth API or interceptor was
  weakened.

Evidence: `release/b2b-redesign/local-catalog-review.json` and its repeatable
`.mjs` runner. Those checks explicitly certify an **empty** local catalog, not
populated product cards, food purchases, payments or staging readiness.
