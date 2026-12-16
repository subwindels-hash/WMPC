# Provider certification runbook

## Purpose and evidence levels

Adapter existence is not provider certification. The `Provider certification` workflow makes real sandbox/network calls and emits redacted JSON plus Markdown evidence per provider.

- Connectivity: sandbox-key guard, initiation, pending verification where supported, webhook positive/negative/duplicate normalization, disputes/chargebacks read access, object round-trip, malware scanning, SMTP acceptance, and AI health/generation.
- Full: all connectivity checks plus explicitly configured sandbox refund mutations. Full mode fails when any requested mutation fixture is missing or any check is skipped.

A green unit test proves deterministic adapter behavior. Only a green credentialed workflow run proves provider connectivity. Neither proves a customer completed an interactive hosted checkout unless the evidence contains the corresponding paid sandbox fixture.

## Security rules

- Put credentials in the protected GitHub environment `provider-certification`; never repository variables, source files, workflow inputs, artifacts, or chat.
- Use sandbox/test credentials only. The runner rejects recognizable live Paystack and Stripe keys and non-test Flutterwave keys.
- Protect the environment with reviewers. `full` plus `allow_mutations=true` can issue refunds against the configured sandbox transactions.
- Evidence redacts known key formats. Still review artifacts before sharing externally.
- Use a dedicated certification mailbox and synthetic customer identity.
- The storage job uses a distinct short-lived OIDC role scoped to `s3:PutObject`, `s3:GetObject`, and `s3:DeleteObject` under the `certification/*` prefix. Never grant the provider-certification environment the staging deploy role or static AWS keys.

## GitHub environment configuration

Variables:

- `CERTIFICATION_CUSTOMER_EMAIL`
- `CERTIFICATION_EMAIL_TO`
- `EMAIL_FROM`
- `CERTIFICATION_AWS_ROLE_ARN` (CloudFormation `CertificationRoleArn`; separate from the staging deploy role)
- `STAGING_AWS_REGION`
- `CERTIFICATION_S3_BUCKET` (must match the bootstrap `CertificationBucketName`)
- `CERTIFICATION_MALWARE_SCAN_HOST`, optionally `CERTIFICATION_MALWARE_SCAN_PORT`
- `CERTIFICATION_AI_BASE_URL`, optionally `CERTIFICATION_AI_MODEL`
- `STAGING_URL`

Secrets:

- `PAYSTACK_SECRET_KEY`
- `FLUTTERWAVE_SECRET_KEY`
- `FLUTTERWAVE_WEBHOOK_SECRET_HASH` (dedicated dashboard webhook hash; never the API key)
- `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`
- Optional `EMAIL_BOUNCE_EVIDENCE_URL`, `EMAIL_BOUNCE_EVIDENCE_TOKEN`
- Full-mode fixtures: `PAYSTACK_CERTIFICATION_TRANSACTION`, `FLUTTERWAVE_CERTIFICATION_TRANSACTION_ID`, `STRIPE_CERTIFICATION_PAYMENT_INTENT`

Storage malware and private AI endpoints must be reachable from the runner. Prefer a short-lived self-hosted runner in the staging VPC or private connectivity; do not expose clamd or Ollama directly to the internet. The committed workflow uses GitHub-hosted runners by default, so private endpoints require changing the runner label under an approved infrastructure change.

## Running certification

Use Actions → Provider certification → Run workflow:

1. Run `connectivity` first.
2. Review all seven provider artifacts. Missing configuration is a failure, not a silent pass.
3. Complete sandbox checkout fixtures for refund tests.
4. Run `full`, check `allow_mutations`, and obtain environment approval.
5. Attach the workflow URL and downloaded reports to release evidence.

The scheduled Tuesday run is connectivity-only and detects credential expiry, API drift and provider outages without financial mutations.

## Runtime provider secrets in staging

Store runtime values in SSM SecureString under `/wmpc-staging/`. Set repository variable `STAGING_PROVIDER_SECRET_PARAMETER_ARNS` to a JSON map of environment names to parameter ARNs, for example:

```json
{
  "PAYSTACK_SECRET_KEY": "arn:aws:ssm:eu-west-1:123456789012:parameter/wmpc-staging/PAYSTACK_SECRET_KEY",
  "FLUTTERWAVE_SECRET_KEY": "arn:aws:ssm:eu-west-1:123456789012:parameter/wmpc-staging/FLUTTERWAVE_SECRET_KEY",
  "FLUTTERWAVE_WEBHOOK_SECRET_HASH": "arn:aws:ssm:eu-west-1:123456789012:parameter/wmpc-staging/FLUTTERWAVE_WEBHOOK_SECRET_HASH",
  "STRIPE_SECRET_KEY": "arn:aws:ssm:eu-west-1:123456789012:parameter/wmpc-staging/STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET": "arn:aws:ssm:eu-west-1:123456789012:parameter/wmpc-staging/STRIPE_WEBHOOK_SECRET"
}
```

For external-provider credentials, Terraform receives only ARNs and ECS resolves values with its execution role, so those provider secret values do not enter Terraform state. This is not true of Terraform-managed database/JWT values; the staging runbook records the current source-level remote-state protections, customer-managed KMS key, and SSE-S3 terminal log-bucket disposition. None is AWS-verified until the bootstrap is reviewed and applied.

## Malware scanning

Hosted API tasks include a pinned ClamAV sidecar. S3 uploads are buffered within the existing 10 MiB upload limit, scanned with clamd `INSTREAM`, and written only after an `OK` result. `FOUND`, timeout, scanner outage, or malformed responses fail closed; an object is never created. Certification verifies a clean file and the standard EICAR test string.

## Nigerian services (`nigeria`)

Nigerian service adapters are the regional core of the product and now have
their own certification target. They differ from the payment gateways in one
important way: their credentials live in encrypted database rows
(`SecretEntry` + `PlatformSetting`), not in the environment. Certification runs
without a database, so it injects env-backed sandbox configuration into the
same adapter code paths that serve production traffic. It does not
re-implement any provider protocol — re-implementation would certify a copy.

### Credentials (all secrets, never repository variables)

| Provider | Secrets | Optional fixtures |
|---|---|---|
| VTPass | `NG_CERT_VTPASS_API_KEY`, `NG_CERT_VTPASS_PUBLIC_KEY`, `NG_CERT_VTPASS_SECRET_KEY` | `NG_CERT_VTPASS_PHONE` (full mode only) |
| Twilio | `NG_CERT_TWILIO_ACCOUNT_SID`, `NG_CERT_TWILIO_AUTH_TOKEN` | `NG_CERT_TWILIO_VERIFY_SERVICE_SID` |
| Vonage | `NG_CERT_VONAGE_API_KEY`, `NG_CERT_VONAGE_API_SECRET` | — |
| Airalo | `NG_CERT_AIRALO_CLIENT_ID`, `NG_CERT_AIRALO_CLIENT_SECRET` | `NG_CERT_AIRALO_ICCID` |
| 1GLOBAL/Truphone | `NG_CERT_TRUPHONE_CLIENT_ID`, `NG_CERT_TRUPHONE_CLIENT_SECRET` | `NG_CERT_TRUPHONE_SUBSCRIPTION_ID` |
| Reloadly | `NG_CERT_RELOADLY_CLIENT_ID`, `NG_CERT_RELOADLY_CLIENT_SECRET` | — |
| HeroSMS | `NG_CERT_HEROSMS_API_KEY` | — (balance-only; no sandbox host) |

Non-secret tuning uses variables: `NG_CERT_TWILIO_COUNTRY`,
`NG_CERT_VONAGE_COUNTRY`, `NG_CERT_VTPASS_PRODUCT_CODE`,
`NG_CERT_VTPASS_AMOUNT`, `NG_CERT_TRUPHONE_API_BASE`.

### Live-credential refusal

The workflow pins `NG_CERT_VTPASS_ENVIRONMENT` and `NG_CERT_AIRALO_ENVIRONMENT`
to sandbox, and the runner refuses both live values outright rather than
warning. A malformed Twilio account SID is rejected before any request is sent.

### What is never executed

Five operations are recorded as permanent skips, *before any credential is
inspected*, so the boundary stays visible even when nothing is configured:

- `nigeria.twilio.number-provision-release`
- `nigeria.vonage.number-provision-release`
- `nigeria.airalo.order-issue`
- `nigeria.reloadly.topup`
- `nigeria.herosms.number-provision-release`

They provision numbers, issue eSIMs, or move money. Exercise them in a
supervised staging drill, never in an automated schedule.

### Capability-registry truthfulness

`nigeria.capability-registry-has-evidence-path` fails when
`providerOperationCapabilities()` advertises an operation that has no
certification check behind it. This is the guard against the failure mode
this repository already hit once: a capability that looks active in the API
while nothing proves it works. Adding a capability to the registry without
an evidence path now turns the certification run red.

### Interpreting the Nigerian report

- VTPass `balance` and `service-categories` prove authenticated sandbox
  access, not that a top-up will succeed.
- `idempotency-key-stability` is a pure-function proof that a transport retry
  cannot become a second airtime purchase. It is the most financially
  important check in this target.
- A zero-inventory number search is a valid provider answer, not a failure.
- A skipped eSIM usage lookup means no ICCID fixture was configured; the
  capability remains uncertified.

The deterministic behaviour of this harness — unconfigured providers failing
rather than passing, live credentials refused, mutations never executed — is
covered offline by `backend/tests/providerCertificationNigeria.test.ts`.

The `nigeria` workflow job keeps its historical combined `nigeria.json` and
`nigeria.md` reports and also emits separate JSON/Markdown evidence files:
`nigeria-vtpass`, `nigeria-twilio`, `nigeria-vonage`, `nigeria-airalo`,
`nigeria-1global`, `nigeria-reloadly`, and `nigeria-herosms`. Each individual file has its own
check results and pass/fail/skip counts; the shared capability-registry check
is included in each slice. `1GLOBAL` is still implemented under the legacy
`truphone` adapter/check prefix. These files are separate reports within the
existing `provider-certification-nigeria-<run_id>` artifact; they do not imply
that any provider was credentialed or certified.

## Interpreting gaps

- A skipped refund means initiation is certified but refund is not.
- A successful dispute/chargeback list proves authenticated API access, not operational handling of a real dispute.
- SMTP `accepted` proves provider acceptance, not inbox placement. Bounce certification requires the evidence endpoint.
- AI health/generation proves the configured private runtime. Timeout/fallback behavior is fault-injected in the deterministic CI suite rather than disrupting the shared model.
- Duplicate webhook normalization is tested twice at the adapter boundary; database settlement remains protected by the existing gateway-reference uniqueness and conditional order transition tests.
