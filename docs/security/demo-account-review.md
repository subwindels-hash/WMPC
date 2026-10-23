# Demo-account removal — database review (manual)

**Date:** 2026-10-23 · **Scope:** Vendor, Delivery, Admin, Super Admin sign-in

The repository no longer contains demo logins, demo credentials, a demo-account seeder or any
demo-authentication switch. Code changes cannot remove rows that earlier versions of the seeders
already wrote to a database, so this note lists what to look for. **Nothing in this repository
deletes or modifies existing user records**, and nothing should do so automatically: a row is not
a demo record merely because of its role or e-mail pattern.

## Identities the former seeders created

| Created by (removed) | E-mail | Role | Known password it used |
|---|---|---|---|
| `prisma/seed.ts` | `superadmin@windels.com` | SUPER_ADMIN | published in README/seed output |
| `prisma/seed.ts` | `vendor@windels.com`, `foodvendor@windels.com` | VENDOR | published |
| `prisma/seed.ts` | `delivery@windels.com` | DELIVERY | published |
| `prisma/seed.ts` | `customer@windels.com`, `customer2@windels.com` | CUSTOMER | published |
| `scripts/seed-demo-accounts.mjs` | `{customer,testcustomer,vendor,delivery,admin,superadmin,controladmin}@windels.test` | per name | published |
| `scripts/seed-professional-services.ts` | `{adaora.web,ibrahim.design,chinedu.plumbing,ngozi.cleaning,tunde.photography,grace.repairs}@windels.test` | VENDOR | published (now created with an unusable random secret) |

Every password listed above was published in the repository, so **any database that ever ran one of
those seeders has accounts whose credentials are public.** `superadmin@windels.com` is the most
serious: it is a Super Admin.

## Read-only audit query

Run against each environment (staging, production, long-lived dev databases). It only reads.

```sql
SELECT u.id, u.email, r.name AS role, u.account_status, u.created_at, u.last_login_at,
       (SELECT count(*) FROM orders o       WHERE o.customer_id = u.id OR o.vendor_id = u.id) AS orders,
       (SELECT count(*) FROM products p     WHERE p.vendor_id = u.id)                      AS products,
       (SELECT count(*) FROM wallets w      WHERE w.user_id = u.id)                        AS wallets
FROM users u
JOIN roles r ON r.id = u.role_id
WHERE u.email IN (
  'superadmin@windels.com','vendor@windels.com','foodvendor@windels.com','delivery@windels.com',
  'customer@windels.com','customer2@windels.com',
  'customer@windels.test','testcustomer@windels.test','vendor@windels.test','delivery@windels.test',
  'admin@windels.test','superadmin@windels.test','controladmin@windels.test',
  'adaora.web@windels.test','ibrahim.design@windels.test','chinedu.plumbing@windels.test',
  'ngozi.cleaning@windels.test','tunde.photography@windels.test','grace.repairs@windels.test'
)
ORDER BY r.name, u.email;
```

(Table and column names match the Prisma schema at the time of writing; the first six
columns are what matter.)

## What to do with each match — decide per row, with its owner

1. **Established the row is a throw-away seeded record** (no orders, wallet balance, products,
   payouts or audit history, and nobody claims it): an operator with explicit authorization may remove
   it through the normal admin tooling, or suspend it (`account_status`) which keeps every foreign key intact.
2. **Has business data, or ownership cannot be established:** do **not** delete. Suspend the account
   and/or force a password reset, then record the decision. Deleting would orphan orders, ledger
   entries, settlements and audit rows.
3. **`superadmin@windels.com` or any seeded `ADMIN`/`SUPER_ADMIN`:** treat as compromised. Make sure a
   real Super Admin exists first (so the platform is never left without one), then rotate the password
   and revoke refresh tokens, or suspend/replace the account.
4. After remediation, existing sessions for those users should be revoked (`refresh_tokens.is_revoked = true`);
   access tokens expire on their own (15 minutes by default).

Seeded sample **data** (products, the "Lagos Fashion Week Live" event, the "Ada Fashion Hub" affiliate
program and commission rule, notification preferences) hangs off those vendor accounts. It is listed here
for the same reason — review before removing, because it may now be referenced by real orders.

## Fresh installs

- `npm run db:seed` creates reference data only (tenant, roles, permissions, rules, templates) and **no users**.
- Create the first Super Admin through `/super-admin/login` → *First Super Admin Sign-Up*
  (`POST /api/v1/auth/register` with `bootstrapFirstSuperAdmin: true`). It is refused once any Super Admin exists.
- All other Admin / Control Admin accounts are created by a Super Admin (`POST /api/v1/admin/accounts`).
- Re-run `npm run db:seed` after bootstrap if you want the sample blog articles (they are attributed to the Super Admin).
