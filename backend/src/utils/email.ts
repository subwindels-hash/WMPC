import nodemailer, { Transporter } from 'nodemailer';
import { env } from '../config/env.js';
import { redactError } from './redact.js';

// ---- Email transport (SMTP) ----
// Provider abstraction per spec §16: transport is swappable (SMTP/SES/SendGrid)
// without touching callers.

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: env.SMTP_USER
        ? { user: env.SMTP_USER, pass: env.SMTP_PASS }
        : undefined,
      // Bounded waits: a hung SMTP handshake must fail the send (callers
      // treat false as "not delivered"), never stall the request path.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 30_000,
    });
  }
  return transporter;
}

interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export async function sendEmail(message: EmailMessage): Promise<boolean> {
  // In test environments we never touch the network.
  if (env.NODE_ENV === 'test') return true;

  // Explicit sender guard: without EMAIL_FROM there is no legitimate
  // envelope sender, and registration/provisioning already refuse to create
  // unverifiable accounts in this state. Report not-delivered instead of
  // letting nodemailer throw (which would log envelope/receipt details).
  if (!env.EMAIL_FROM) {
    console.warn('[email] EMAIL_FROM is not configured — message not sent (subject: %s)', message.subject);
    return false;
  }

  try {
    await getTransporter().sendMail({
      from: env.EMAIL_FROM,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
    return true;
  } catch (error) {
    // nodemailer rejections carry the envelope (recipient, sometimes the
    // body). Logging the raw object publishes it.
    console.error('[email] send failed:', redactError(error));
    return false;
  }
}

// ---- Simple template renderer ({{token}} style) ----

export function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key: string) => vars[key] ?? match);
}
