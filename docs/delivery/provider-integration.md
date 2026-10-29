# Provider integration options (research, not a contract)

Status: **no carrier is integrated for WMPC in production.** Everything below is desk
research into publicly published developer documentation, recorded so the commercial and
engineering teams can start from facts instead of guesses. Nothing here is an endorsement, a
price commitment, or a claim that WMPC has access to any of these systems.

Rules this document follows, and that the code enforces:

1. WMPC does **not** scrape carrier portals, and does not invent endpoints.
2. An adapter declares the operations it supports. Calling an unsupported operation raises
   `ProviderOperationUnsupportedError` instead of silently "succeeding".
3. A provider row exists as configuration only. It is inert until an authorised administrator
   records a commercial reference and enables it.
4. Provider status codes are mapped per account by an operator
   (`delivery_providers.config.statusMap`). There is no built-in guessed mapping.
5. No rate card is displayed to a customer unless it comes from a live provider quote or from
   a WMPC-owned pricing rule an operator configured and can stand behind.

---

## 1. Options examined

| Option | What is publicly documented | Operations that would be available | What WMPC still needs |
| --- | --- | --- | --- |
| **GIG Logistics (GIGL)** | REST API with an account-specific bearer token; shipment/waybill booking, tracking by waybill, rate calculation, service-centre lookup; webhooks registered in the account settings | quote, create shipment, label/waybill, track, cancel (per contract), webhook | Corporate account, token issuance, agreed rate card, webhook contract in writing |
| **Sendbox (aggregator)** | OAuth `client_credentials`, multi-carrier rate list, quote by origin/destination state code + weight + delivery type/priority, shipment creation returning a tracking code, tracking | quote, create shipment, track, label; multi-carrier under one integration | Contract, sandbox credentials, wallet funding model confirmed, per-carrier capability matrix |
| **GIGA / Agility Systems** | Third-party shipping API used by the GIGL WooCommerce plugin: rates, shipment scheduling, tracking, COD | quote, create shipment, pickup request, track | Which entity WMPC would contract with, and whether the account supports WMPC's own credentials |
| **Jumia Delivery (benchmark only)** | Vendor-facing **manual** drop-off service for off-Jumia orders: drop at a vendor drop-off or pickup station, published size-class rate card, 1–2 to 3–5 day windows, no public API offered to third-party marketplaces | none programmatically | Nothing to integrate. It is used here only as a **structural benchmark** (size classes × route × drop-off vs doorstep) |
| **Manual / in-house rider** | No API | Shipment creation, handover recording, operator-entered events, COD collection | Operational process, rider identity checks, cash reconciliation |

### What the benchmark told us (not copied)

Jumia's public materials show delivery priced by **parcel size class × route** and a delivery
experience built around **pickup stations** rather than doorsteps, with most orders collected
from a station. WMPC implements the same structural ideas it needs — size classes, route-based
rules, verified pickup points with collection codes and deadlines — on its own schema, pricing
engine and UI. No Jumia branding, copy, UI, rate table or proprietary logic is used, and no
Jumia endpoint is called or assumed to exist for WMPC.

## 2. Adapters implemented now

| Adapter key | File | Capabilities | Enable rule |
| --- | --- | --- | --- |
| `manual` | `backend/src/services/delivery/adapters/manual.ts` | shipment creation record, operator-recorded events | needs no credentials; this is what WMPC uses today |
| `generic_http` | `backend/src/services/delivery/adapters/genericHttp.ts` | only what the operator declares in the config (base URL, method/path per operation, auth header, response field paths) | needs credentials + commercial reference |
| `sandbox` | `backend/src/services/delivery/adapters/sandbox.ts` | full simulated set: quote, create, label, track, cancel, webhook | refused in production (`is_sandbox`) |

`generic_http` is deliberately configuration-driven: an operator maps WMPC's operations onto
the paths and response fields that the carrier's own, contracted documentation specifies. That
is how a new carrier is adopted **without** hard-coding a guessed endpoint into the codebase.

## 3. What must be true before any carrier goes live

1. **Commercial agreement** with the entity that owns the API, recorded as
   `delivery_providers.commercial_reference`.
2. **Credentials** issued for WMPC (not borrowed from a plugin installation), sealed with
   AES-256-GCM by `backend/src/services/delivery/credentials.ts`; the API only ever returns
   which fields exist.
3. **Capability matrix signed off** per provider: serviceability, quotation, shipment
   creation, pickup request, label, tracking, cancellation, webhook, COD.
4. **Status map** agreed in writing (carrier code → WMPC status), including which codes mean
   "exception" and "returning to sender".
5. **Webhook contract**: signature scheme, replay window, retry policy, event id semantics.
   The endpoint refuses unsigned payloads and deduplicates on
   `provider_id + event_ref` (`backend/src/services/delivery/webhook.service.ts`).
6. **Rate card** agreed, then loaded as WMPC pricing rules (or left to live quotes) — never
   typed into a frontend component.
7. **Invoice/reconciliation format** agreed: the billing table compares the provider's charge
   with the customer's charge per shipment and stores the variance.
8. **Sandbox certification**: quote → create → label → webhook → track → deliver → cancel →
   invoice, evidenced by test output, before the provider is enabled.
9. **One small live shipment** on a controlled order, with the carrier's tracking reference
   visible on the public tracking page.

Until all nine are done, WMPC's delivery options come from operator-configured WMPC rules (or
from the manual workflow), and the product surfaces must say so rather than implying a carrier
integration exists.

## 4. Open commercial dependencies

- Contracting entity and payout terms per carrier (including COD remittance, if any).
- Which routes each carrier actually services — WMPC's zones are WMPC's own; a carrier's
  coverage must be mapped onto them, not assumed.
- Insurance/liability for loss and damage, and the claim window (drives the returns policy).
- Data-protection terms for recipient name, phone and address shared with the carrier.
- SLA credit terms, if any, and how they reconcile against the invoice.
