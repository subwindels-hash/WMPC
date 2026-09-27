# Log Hygiene & Delivery Honesty Runbook

**Status:** implemented and guarded. **Not** audited — see [Known gaps](#known-gaps).
**Scope:** personal data in application logs; notification delivery reporting.
**Owner:** platform engineering / compliance.

---

## Why this exists

Phase 9 classified 120 tables of personal data, built erasure around them and
gated the registry so a new table cannot escape classification. None of that
helps if the same data is printed to stdout, because **logs are a data store**
— copied into whatever aggregator the deployment uses, retained on a schedule
nobody classified, and readable by anyone with log access. An erasure that
clears the database while the logs still name the person is not an erasure.

The platform already shipped masking: `dataGovernance.service.maskField` is
offered to merchants for their own exports. It had never been applied to the
platform's own output. That is the same pattern as the previous phases — a
feature *about* a quality attribute, not applied to the system shipping it.

## What was leaking

| Site | Leak |
|---|---|
| `auth.service.ts` | Password-reset logs named the account by full email; the failure path printed the **live reset link** in development |
| `notification.worker.ts` | SMS dev sink logged the phone number **and the full message body** — which is exactly where one-time codes live |
| `giftCardDelivery.service.ts` | Phone number, plus raw provider error objects |
| `utils/email.ts` | Raw nodemailer rejection, which carries the envelope (recipient, sometimes the body) |
| **`middleware/errorHandler.ts`** | **Every unhandled 500 logged the raw error** — frequently carrying the request payload that caused it |
| 8 further sites | Raw caught error objects in order, fraud, subscription, worker and queue paths |

The error handler was the largest single exposure: one line, reached by every
unhandled failure in the application.

## The delivery bug found alongside it

`sendSms` returned `true` when no provider was configured:

```ts
if (!env.SMS_API_URL || !env.SMS_API_KEY) {
  console.log(`[sms] (dev, no provider) to=${phone} :: ${message}`);
  return true;          // <-- reported as delivered
}
```

`SMS_API_URL` and `SMS_API_KEY` are **optional in every environment** —
`env.ts` requires `REDIS_URL`, `TRUST_PROXY_HOPS` and `MALWARE_SCAN_HOST` in
production, but not these. So a production deploy that forgot them took the
development branch: the caller pushed `'sms'` onto the delivered channels and
the **audit log recorded a dispatch**. Password resets, verification codes and
order updates were dropped while the retained evidence said delivered.

That is the same failure as marking an erasure complete without erasing: the
record of the work substituted for the work.

## What changed

1. **`backend/src/utils/redact.ts`** — masking primitives in a module with no
   database import, so the logging path never pulls in a Prisma client.
   `dataGovernance.service.maskField` now delegates to it: one implementation,
   unchanged public API.
   - `maskEmail` keeps the domain (useful for per-provider deliverability, not
     personal on its own) and drops the mailbox.
   - `maskPhone` keeps the last four digits.
   - `redact(unknown)` walks objects, masks personal keys, replaces secret
     keys with `[redacted]`, and **drops stacks** — stacks routinely embed
     interpolated arguments.
   - `redactText` catches emails and long digit runs in free text, where key
     names give no hint.
   - `pseudonym` gives a stable handle for correlating log lines about one
     person without naming them.
2. **All 17 leaking sites fixed**, including the global error handler.
3. **Unconfigured SMS is a failure in production**, not a success. The
   development sink survives but logs a masked number and the message
   **length**, never its contents.
4. **The audit trail records `failedChannels`.** Recording only successes made
   a total delivery failure and a successful dispatch produce indistinguishable
   evidence.

## Enforcement

`backend/tests/logRedaction.test.ts` — 13 tests, run by the existing
`backend-gates` CI job:

- No log statement interpolates a raw email, phone, reset link or message body.
- No log statement passes a raw caught error object.
- The production branch of `sendSms` returns `false`.
- The dev sink logs `message.length`, not `message`.
- The audit trail carries `failedChannels`.
- The redaction primitives behave, including on cyclic objects.

Both guards were verified by reintroducing the original code and confirming a
red test.

> The scan deliberately ignores comment lines. A guard that matches the
> sentence explaining it produces a failure nobody can fix.

## Known gaps

1. **Static, not runtime.** The guard reads source for log statements that
   *look* wrong. A value that is personal only at runtime — a user-supplied
   field interpolated through a variable named `detail` — passes.
2. **No structured logging.** All 111 sites are raw `console.*`: no levels, no
   request correlation id, no JSON. Incident response cannot query these logs
   by user, tenant or request. Introducing a logger is a larger change and was
   deliberately not bundled here.
3. **Third-party SDKs log independently.** Nothing prevents a provider client
   writing its own request/response lines.
4. **Existing log storage is not purged.** Data already shipped to an
   aggregator is untouched by this change; retention there is unclassified.
5. **Email is not held to the same standard as SMS.** `sendEmail` returns
   `false` on failure, which is honest, but an unconfigured SMTP host is only
   discovered on first send rather than refused at startup.

## Checking it

```bash
cd backend && npx vitest run tests/logRedaction.test.ts
```
