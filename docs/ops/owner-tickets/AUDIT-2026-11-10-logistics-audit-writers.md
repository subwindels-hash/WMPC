# AUDIT-2026-11-10: two logistics audit-log writers that the census does not count

Status: **open. For the owner of the logistics change.** This is a record only.
Nothing in the logistics code, and nothing in the census number for these two
writers, was changed by PR #186.

## Why this document exists

`backend/tests/tenantIsolationBatchAuditLog.test.ts` counts every place in the
backend that writes an audit-log row, and holds that count as a fixed number.
Anyone who adds a writer has to change the number and say why, in a dated
comment. That is the control: no audit writer goes in unnoticed.

On `main` the number is 66 and the code has 68. Two writers went in without the
number being changed. PR #186 (Meta Pixel) adds one writer of its own and
accounts for that one only: its number is 67, and the code has 69.

Owner decision, 10 November 2026: PR #186 must not set the number to 69,
because that would approve two writers it did not add. They are to be
documented separately. This is that document.

## The two writers

Both are in `backend/src/services/logisticsNetwork.service.ts`.

| | Courier created | Route created |
| --- | --- | --- |
| Line | 83 | 112 |
| Function | `createCourier` | `createRoute` |
| Audit action | `logistics.courier.created` | `logistics.route.created` |
| Record type | `courier_integration` | `delivery_route` |
| API call | `POST /api/v1/logistics/couriers` | `POST /api/v1/logistics/routes` |
| Who may call it | SUPER_ADMIN | ADMIN, SUPER_ADMIN |
| Fields written | acting user, action, record type, record id | the same four |

Both came in with commit `f519959`, "Global logistics controls, authorization
hardening, and release gates (F-01…F-07)", 5 November 2026, 21:14 UTC. That
commit changed the service, its controller and its routes. It did not change
the census test.

## Count history

| Commit | In the code | Number in the test |
| --- | --- | --- |
| `33358ae` (1 November) | 66 | 66 |
| `0ce18ad` | 66 | 66 |
| `f519959` (5 November) | 68 | 66 |
| `main` at `60964a5` | 68 | 66 |
| PR #186 | 69 | 67 |

## What was checked on 10 November 2026

**Reading the code.** Each writer runs in the same tenant-scoped database
transaction as the record it describes, so the record and its audit row are
saved together or not at all. Each passes its data through `withTenantId()`,
which is what the census test looks for. Neither runs from a job, a queue or a
webhook, so the test's count of out-of-request writers stays at 3.

**Calling both endpoints.** Run against a disposable copy of the demo database,
which was deleted afterwards. The demo database itself was not touched.

| Call | Result |
| --- | --- |
| Create courier, no session | 401 |
| Create courier, customer | 403 |
| Create route, customer | 403 |
| Create courier, ADMIN | 403 |
| Create courier, SUPER_ADMIN | 201, one audit row |
| Same courier name again, SUPER_ADMIN | 409, no second audit row |
| Create courier with an extra `tenant_id` field | 400 |
| Create route, ADMIN | 201, one audit row |
| Create route with no waypoints | 400 |

The two audit rows that were stored:

| Field | Courier row | Route row |
| --- | --- | --- |
| Action | `logistics.courier.created` | `logistics.route.created` |
| Acting user | 6 (the SUPER_ADMIN) | 5 (the ADMIN) |
| Record | `courier_integration` 1 | `delivery_route` 1 |
| Tenant | **empty** | 1 |
| Role, IP address, device, details | all empty | all empty |

**The census with the number set to 69.** Run on a temporary copy of the test,
which was deleted afterwards. It passes in full: no writer lacks a tenant
stamp, and the out-of-request count is 3.

## Points for the owner to decide

These are observations. Whether any of them needs a change is the owner's call.

1. **The courier audit row has no tenant.** The courier catalogue is
   platform-wide: the courier record itself is stored without a tenant, and so
   is its audit row. The code calls `withTenantId()`, which satisfies the census
   test, but for this writer the stored value is empty. Please confirm that an
   audit row with no tenant is intended here. Not checked: which audit-log
   screens and reports show a row that has no tenant.
2. **The rows say who and what, and nothing else.** No role, IP address, device
   or details such as the courier's name. If the courier or route is deleted
   later, the audit row will hold only its number.
3. **No automated test covers either row.** No file in `backend/tests` names
   either action.

## What closes this

1. The owner of `f519959` reviews the two writers and settles the three points
   above.
2. That owner then changes the number in the census test, in their own change,
   with a dated comment as the test's other entries have. The number to set is
   whatever the code has at that moment: 69 if PR #186 has been merged, 68 if
   it has not.

Until then the census test fails, on `main` and on PR #186 alike. While it
fails it stops at the count, so its two real checks — every writer stamps a
tenant, and out-of-request writers name one explicitly — do not run on either
branch. That is the cost of leaving this open.
