# API-reference fingerprint review: five changed backend files

Status: **awaiting human approval.** The fingerprints in `backend/docs/api-reference-review.json` have NOT been updated. Accepting them is a human decision (`api-reference:generate -- --accept-source-changes`), and this review does not make that decision.

> **Superseded in part (2026-11-05, Session 2).** This review covered five files. The current gate reports **six** mismatched pins, adding `src/services/auth.service.ts` (intended refresh-token security change `2eb5f44b`). The recommendation to "approve all five" below is **withdrawn**: approvals are not independent (`publicApiReference` checks all six together), and pin 3 (`event.service.ts`) is a runtime break in the pinned file (`entityId` unbound, `ReferenceError`), so it may be approved only as a repair with the regression test `eventUpdateWebsiteSyncDb`. The current per-pin decisions are in [`fingerprint-approval-register-2026-11-05.md`](fingerprint-approval-register-2026-11-05.md). **No pin has been changed or approved.**

Review date: 2026-11-05. Branch `arena/bc854844-wmpc`. Reviewed HEAD: `f884a9c`.

## Summary

All five files drifted in one commit, `d4ec75f5` (2026-11-04, "Harden WMPC staging and certification gates"). That commit changed 90 files. Its message does not explain the per-file changes, so the reasons below are inferred from the diffs, not stated by the author.

None of the five changes alters runtime behaviour or the public REST, GraphQL, or SDK surface. The main risk is process: the pinned review gate exists to force a human to read these changes, and they were never reviewed.

## Per-file analysis

| File | Pinned commit | Pinned SHA-256 | Current SHA-256 |
|---|---|---|---|
| `backend/src/config/database.ts` | `e62117ca` | `01cb21e0c0c16a2d12bc6b8542383e66bd0547ed7e1e705e2ab5483de0464ef8` | `ebf1f28da7e0bf707aebe8860cc6a4da8d8bb08c5bde6ed6f05cad92a77ce04a` |
| `backend/src/middleware/developerApiAuth.middleware.ts` | `b0c046e7` | `c8756b148e4d5f89579ad6dfe159d99b1cb610ef1a96fb3c54f7cbaf839bd579` | `0e38c536e0e8bb273f3c94582e1c98c2e0490e3731cc3f952af09fd04a2b6f5e` |
| `backend/src/services/event.service.ts` | `1e96f0d3` | `5948b05dfe6ec44310daf51539b9f15759f83b7bc9608ed3bba7850a2040bfeb` | `3a1a9c7a0e6690808618c39e187bd631b001640326f5adad21991760f1253b71` |
| `backend/src/services/order.service.ts` | `6c7345ec` | `9614dba09ba97e68c132fb4eec412b0e05a9ebb835fb4e6cb62128dc5fb89522` | `ed673063e85268dcac3b38d95c2e9391e57f897f42516a67ffee72212fa598f3` |
| `backend/src/services/product.service.ts` | `1e96f0d3` | `c259b050dd3c90a694d23419e43832bd3c982dc7d1467d975c79a7d48d687e58` | `ca29e967f43c17bb58e1bc682ee09b0c8c99dfe23ea85162992b8659a05abda3` |

### 1. `backend/src/config/database.ts`

- Pinned version: `e62117ca 2026-11-01 fix(ai): index after commit, not before; vendor registration hook`
- Changed by: `d4ec75f5` (only later commit touching this file)
- Change: Type-only: `new PrismaClient<Prisma.PrismaClientOptions>(...)` in getBasePrisma. Comment says it stops option inference from expanding the generated client type. No runtime change.
- API and runtime implications: None at runtime. Compile-time only. Public API unaffected.

<details><summary>Exact diff (pinned → current)</summary>

```diff
diff --git a/backend/src/config/database.ts b/backend/src/config/database.ts
index 8268edca..5ae7bb68 100644
--- a/backend/src/config/database.ts
+++ b/backend/src/config/database.ts
@@ -54,7 +54,12 @@ export function getCurrentUserId(): number | null {
 let basePrisma: PrismaClient | null = null;
 
 export function getBasePrisma(): PrismaClient {
-  if (!basePrisma) basePrisma = new PrismaClient(prismaClientOptions());
+  if (!basePrisma) {
+    // Keep constructor option inference from expanding the generated client
+    // surface for all 864 models in memory-constrained strict checks. The
+    // adapter is still checked against Prisma's complete options contract.
+    basePrisma = new PrismaClient<Prisma.PrismaClientOptions>(prismaClientOptions());
+  }
   return basePrisma;
 }
```

</details>

### 2. `backend/src/middleware/developerApiAuth.middleware.ts`

- Pinned version: `b0c046e7 2026-10-24 feat(gift-cards): harden public gift card API and ship developer docs`
- Changed by: `d4ec75f5` (only later commit touching this file)
- Change: DeveloperPrincipal interface and the global Express.Request augmentation moved to src/types/express.d.ts. The middleware file now imports the type and re-exports it.
- API and runtime implications: None at runtime. The type is still exported from this module, so existing type imports resolve. Only src/types/express.d.ts declares the augmentation now.

<details><summary>Exact diff (pinned → current)</summary>

```diff
diff --git a/backend/src/middleware/developerApiAuth.middleware.ts b/backend/src/middleware/developerApiAuth.middleware.ts
index f1351984..4de64050 100644
--- a/backend/src/middleware/developerApiAuth.middleware.ts
+++ b/backend/src/middleware/developerApiAuth.middleware.ts
@@ -29,25 +29,8 @@ import crypto from 'crypto';
 import { verifyApiKey, hashApiKey } from '../services/developerPlatform.service.js';
 import { withTenantContext, getServiceContext, withTenantId, tenantContextStorage } from '../config/database.js';
 import { createError } from '../middleware/errorHandler.js';
-
-export interface DeveloperPrincipal {
-  apiKeyId: number;
-  userId: number;
-  name: string;
-  scopes: string[];
-  environment: 'SANDBOX' | 'PRODUCTION';
-  rateLimitPerMin: number | null;
-  quotaPerDay: number | null;
-}
-
-declare global {
-  // eslint-disable-next-line @typescript-eslint/no-namespace
-  namespace Express {
-    interface Request {
-      developer?: DeveloperPrincipal;
-    }
-  }
-}
+import type { DeveloperPrincipal } from '../types/express.js';
+export type { DeveloperPrincipal } from '../types/express.js';
 
 export const DEFAULT_RATE_LIMIT_PER_MIN = 60;
```

</details>

### 3. `backend/src/services/event.service.ts`

- Pinned version: `1e96f0d3 2026-11-01 feat(ai): marketplace knowledge coverage, live sync hooks and admin console (phases 2-3)`
- Changed by: `d4ec75f5` (only later commit touching this file)
- Change: (a) getEventQueue imported from queue/queueProducers.js instead of queue/queue.js. (b) scheduleWebsiteContentSync entityId: entityId replaced by updated.id.
- API and runtime implications: (a) queue.ts re-exports the same function from queueProducers.js, so the same function is used. (b) prisma.event.update uses where { id: eventId }, so updated.id === entityId. No behavioural change.

<details><summary>Exact diff (pinned → current)</summary>

```diff
diff --git a/backend/src/services/event.service.ts b/backend/src/services/event.service.ts
index cc48bf02..eccc367a 100644
--- a/backend/src/services/event.service.ts
+++ b/backend/src/services/event.service.ts
@@ -9,7 +9,7 @@ import { createError } from '../middleware/errorHandler.js';
 import { generateQrDataUrl, buildTicketPayload } from '../utils/qr.js';
 import { ensureWallet } from './wallet.service.js';
 import { notify } from './notification.service.js';
-import { getEventQueue } from '../queue/queue.js';
+import { getEventQueue } from '../queue/queueProducers.js';
 import { getPagination, paginationMeta } from '../utils/pagination.js';
 import { recordAdminAudit } from './adminAudit.service.js';
 import { appendWalletInvalidation } from './wallet.service.js';
@@ -193,7 +193,7 @@ export async function updateEvent(eventId: number, vendorId: number, data: Parti
   // event, and a cancellation must withdraw it from "upcoming events".
   scheduleWebsiteContentSync({
     entityType: 'EVENT',
-    entityId,
+    entityId: updated.id,
     action: updated.status === 'CANCELLED' ? 'UNPUBLISH' : 'UPSERT',
     tenantId: updated.tenant_id ?? null,
   });
```

</details>

### 4. `backend/src/services/order.service.ts`

- Pinned version: `6c7345ec 2026-11-01 feat(tripgic): add fail-closed travel service control plane`
- Changed by: `d4ec75f5` (only later commit touching this file)
- Change: Adds optional variationId?: number to the PricedOrderLine interface.
- API and runtime implications: Additive, optional, type-level. Nothing changes at runtime from this diff. Code that constructs PricedOrderLine values is unchanged.

<details><summary>Exact diff (pinned → current)</summary>

```diff
diff --git a/backend/src/services/order.service.ts b/backend/src/services/order.service.ts
index 8f742bad..7f98ca28 100644
--- a/backend/src/services/order.service.ts
+++ b/backend/src/services/order.service.ts
@@ -241,6 +241,7 @@ export interface OrderPricingProduct {
 
 export interface PricedOrderLine {
   productId: number;
+  variationId?: number;
   productName: string;
   quantity: number;
   unitPrice: number;
```

</details>

### 5. `backend/src/services/product.service.ts`

- Pinned version: `1e96f0d3 2026-11-01 feat(ai): marketplace knowledge coverage, live sync hooks and admin console (phases 2-3)`
- Changed by: `d4ec75f5` (only later commit touching this file)
- Change: Removes a duplicate animal_extension: true key from the executeGetProduct Prisma include. The pinned version had the key twice (lines 389 and 401).
- API and runtime implications: Runtime no-op. The object literal keeps animal_extension: true, so GET product responses still include the relation. Verified with node: a duplicate key with the same value serialises identically.

<details><summary>Exact diff (pinned → current)</summary>

```diff
diff --git a/backend/src/services/product.service.ts b/backend/src/services/product.service.ts
index dd4381b0..85330d79 100644
--- a/backend/src/services/product.service.ts
+++ b/backend/src/services/product.service.ts
@@ -398,7 +398,6 @@ async function executeGetProduct(productId: number, includeInactive: boolean, cu
       service_extension: true,
       course_extension: true,
       membership_extension: true,
-      animal_extension: true,
       digital_product: true,
       demo_metadata: true,
       dishes: { include: { menu_category: true } },
```

</details>

## Recommendation

- Approve all five. Each change is either type-only, additive and optional, or runtime-equivalent.
- Approve only after a reviewer reads the diffs above. Then run `npm run api-reference:generate -- --accept-source-changes` and commit the new `docs/api-reference-review.json` as its own change.
- Do not accept in CI.
