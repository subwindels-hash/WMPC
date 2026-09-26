# Nigerian-service capability routing runbook

## Purpose

Nigerian-service providers do not all implement the same post-purchase operations. WMPC must never display an action that the owning provider cannot execute, debit a wallet before discovering an unsupported capability, or return HTTP 501 for a fully implemented WMPC endpoint whose selected provider lacks an optional operation.

## Capability source of truth

`backend/src/services/nigeria-providers/index.ts` defines two separate contracts:

- service capabilities identify products a provider can sell, such as `ESIM`, `OTP`, or `VIRTUAL_NUMBER`;
- operation capabilities identify lifecycle actions the adapter can execute: OTP verification, number search/release, eSIM package/usage/instructions, resource top-up, and provider-confirmed refund.

Do not infer operations from the provider name in a client. Add a capability to the matrix only when the corresponding adapter path exists and is covered by tests. `RESOURCE_TOP_UP` and `PROVIDER_REFUND` are additionally checked against the adapter's optional method, preventing declaration/implementation drift.

## Customer action contract

Every customer-safe order includes `available_actions`, derived from all three facts below:

1. the provider advertises the operation;
2. the order is for the applicable service type;
3. the order is in the required lifecycle/resource state.

The `/services` UI renders controls only from this server-owned list. A successful eSIM does not automatically imply top-up support: for example, AIRALO can expose usage and installation while TRUPHONE can additionally expose top-up.

## Failure behavior

Unsupported provider operations return `422 PROVIDER_CAPABILITY_UNAVAILABLE`. This means the WMPC endpoint exists but cannot process the selected provider resource. It replaces misleading HTTP 501 responses.

Money-moving rules:

- top-up capability and eSIM ownership/state are checked before purchase processing or wallet debit;
- only eSIM orders may enter the resource top-up endpoint;
- provider refund capability is checked before calling the provider;
- wallet credit occurs only after a provider returns a confirmed successful refund;
- capability/adapter drift fails closed with `PROVIDER_CAPABILITY_MISCONFIGURED`.

## Operator procedure

When enabling a new provider operation:

1. implement and provider-certify the adapter method/path;
2. add the operation to `OPERATION_CAPABILITIES`;
3. add positive and negative matrix tests;
4. verify customer `available_actions` for each relevant lifecycle state;
5. run the deterministic sandbox journey without live credentials;
6. run credential-gated provider certification before enabling production traffic;
7. monitor provider health, reconciliation, operational alerts, and support escalations.

Never add a capability merely to make a UI button visible. If a provider contract is uncertain, leave the capability absent and document the external certification blocker.
