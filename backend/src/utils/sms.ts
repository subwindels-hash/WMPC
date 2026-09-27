// ============================================================
// WMPC — SMS transport.
//
// There were two `sendSms` functions. Phase 11 hardened the one in
// `queue/notification.worker.ts` — unconfigured became a failure in
// production, and the dev sink stopped printing message bodies, because SMS
// bodies are where one-time codes live. The copy in
// `services/giftCardDelivery.service.ts` was not touched and kept the
// original behaviour:
//
//   if (!env.SMS_API_URL || !env.SMS_API_KEY) return true;
//
// `SMS_API_URL` and `SMS_API_KEY` are optional in every environment, so a
// production deploy that forgot them took that branch, `deliverDistribution`
// read `ok === true`, set the distribution to SENT and wrote a lifecycle
// event. A gift card is money: the platform recorded a bearer code as
// delivered to its recipient while nothing had been sent, and the evidence
// trail said otherwise. That is the same substitution phase 11 set out to
// remove, surviving in the call site the fix did not reach.
//
// Fixing a duplicated primitive at one call site leaves the defect alive at
// the other, so the primitive is now shared. `smsTransport.test.ts` fails if
// a third copy appears.
// ============================================================

import { env } from '../config/env.js';
import { maskPhone, redactError } from './redact.js';

/**
 * Send one SMS through the configured HTTP provider.
 *
 * Returns `true` only when a provider accepted the message, or when a
 * non-production environment deliberately sank it. Never returns `true` for
 * a production send that did not happen — callers write delivery records from
 * this value.
 *
 * @param channel short label used in log lines, so an operator can tell which
 *                subsystem failed to send without reading a stack trace.
 */
export async function sendSms(phone: string, message: string, channel = 'sms'): Promise<boolean> {
  if (!env.SMS_API_URL || !env.SMS_API_KEY) {
    if (env.NODE_ENV === 'production') {
      console.error(`[${channel}] no provider configured — message not sent (set SMS_API_URL and SMS_API_KEY)`);
      return false;
    }
    // Masked number, message LENGTH only. The body is where one-time codes
    // and gift-card bearer codes live; printing it to stdout publishes the
    // credential to every log reader.
    console.log(`[${channel}] (dev, no provider) to=${maskPhone(phone)} :: ${message.length} chars`);
    return true;
  }

  try {
    const res = await fetch(env.SMS_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.SMS_API_KEY}`,
      },
      body: JSON.stringify({
        to: phone,
        from: env.SMS_SENDER,
        message,
      }),
    });
    return res.ok;
  } catch (error) {
    // Fetch failures carry the request — URL, headers, and the body holding
    // the recipient and the message. Logging the raw object publishes all of
    // it, including the bearer token in the Authorization header.
    console.error(`[${channel}] send failed:`, redactError(error));
    return false;
  }
}
