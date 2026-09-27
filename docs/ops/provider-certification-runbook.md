# Provider certification runbook

## Purpose and evidence levels

Adapter existence is not provider certification. The `Provider certification` workflow makes real sandbox/network calls and emits redacted JSON plus Markdown evidence per provider.

- **Connectivity**: sandbox-key guard, initiation, pending verification where supported, webhook positive/negative/duplicate normalization, disputes/chargebacks read access, object round-trip, malware scanning, SMTP acceptance, and AI health/generation.
- **Full**: all connectivity checks plus explicitly configured sandbox refund mutations. Full mode fails when any requested mutation fixture is missing or any check is skipped.

A green unit test proves deterministic adapter behavior. Only a green credentialed workflow run proves provider connectivity. Neither proves a customer completed an interactive hosted checkout unless the evidence contains the corresponding paid sandbox fixture.

## Security rules

- Put credentials in the protected GitHub environment `provider-certification`; never repository variables, source files, workflow inputs, artifacts, or chat.
- Use sandbox/test credentials only. The runner rejects recognizable live Paystack and Stripe keys and non-test Flutterwave keys.
- Protect the environment with reviewers. `full` plus `allow_mutations=true` can issue refunds against the configured **sandbox** transactions.
- Evidence redacts known key formats. Still review artifacts before sharing externally.
- Use a dedicated certification mailbox and synthetic customer identity.

## GitHub environment configuration

Variables:

- `CERTIFICATION_CUSTOMER_EMAIL`
- `CERTIFICATION_EMAIL_TO`
- `EMAIL_FROM`
- `STAGING_AWS_ROLE_ARN`, `STAGING_AWS_REGION`
- `CERTIFICATION_S3_BUCKET`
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

Use **Actions → Provider certification → Run workflow**:

1. Run `connectivity` first.
2. Review all six provider artifacts. Missing configuration is a failure, not a silent pass.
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

Terraform receives only ARNs. ECS resolves values with its execution role, so secret values do not enter Terraform state.

## Malware scanning

Hosted API tasks include a pinned ClamAV sidecar. S3 uploads are buffered within the existing 10 MiB upload limit, scanned with clamd `INSTREAM`, and written only after an `OK` result. `FOUND`, timeout, scanner outage, or malformed responses fail closed; an object is never created. Certification verifies a clean file and the standard EICAR test string.

## Interpreting gaps

- A skipped refund means initiation is certified but refund is not.
- A successful dispute/chargeback list proves authenticated API access, not operational handling of a real dispute.
- SMTP `accepted` proves provider acceptance, not inbox placement. Bounce certification requires the evidence endpoint.
- AI health/generation proves the configured private runtime. Timeout/fallback behavior is fault-injected in the deterministic CI suite rather than disrupting the shared model.
- Duplicate webhook normalization is tested twice at the adapter boundary; database settlement remains protected by the existing gateway-reference uniqueness and conditional order transition tests.
