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
