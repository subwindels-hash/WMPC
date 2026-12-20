#!/usr/bin/env node
/**
 * WMPC — development SMTP sink.
 *
 * A dependency-free, localhost-only SMTP server that accepts every message and
 * records it to a JSONL capture file. It exists so the email-verification
 * delivery path (nodemailer transport → sendMail → capture → token redemption)
 * can run and be proven end-to-end in sandboxes and dev machines where no real
 * SMTP provider is reachable. It is NOT a relay: nothing is forwarded anywhere.
 *
 * Usage:
 *   node scripts/dev-smtp-sink.mjs                  # 127.0.0.1:2525
 *   SMTP_SINK_PORT=2526 node scripts/dev-smtp-sink.mjs
 *
 * Environment:
 *   SMTP_SINK_HOST     bind address (default 127.0.0.1 — keep it local)
 *   SMTP_SINK_PORT     bind port (default 2525)
 *   SMTP_SINK_CAPTURE  JSONL capture path (default backend/.cache/smtp-capture.jsonl)
 *
 * Point the app at it with SMTP_HOST=127.0.0.1 SMTP_PORT=2525 (no auth).
 * Each captured message is one JSON line: {ts, from, to, subject, text, html, raw}.
 */
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const host = process.env.SMTP_SINK_HOST ?? '127.0.0.1';
const port = Number(process.env.SMTP_SINK_PORT ?? 2525);
const capturePath = process.env.SMTP_SINK_CAPTURE
  ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.cache', 'smtp-capture.jsonl');
fs.mkdirSync(path.dirname(capturePath), { recursive: true });

// ---- RFC 2045/2047-light message parsing (enough for nodemailer output) ----

function unfoldHeaders(block) {
  return block.replace(/\r\n[ \t]+/g, ' ');
}

function decodeQuotedPrintable(input) {
  return input
    .replace(/=\r\n/g, '')
    .replace(/=([0-9A-Fa-f]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function decodePart(part) {
  const split = part.indexOf('\r\n\r\n');
  const headerBlock = unfoldHeaders(split === -1 ? part : part.slice(0, split));
  const body = split === -1 ? '' : part.slice(split + 4);
  const cte = (headerBlock.match(/^Content-Transfer-Encoding:\s*(\S+)/mi) ?? [])[1]?.toLowerCase() ?? '7bit';
  let decoded = body;
  if (cte === 'base64') decoded = Buffer.from(body.replace(/\s+/g, ''), 'base64').toString('utf8');
  else if (cte === 'quoted-printable') decoded = decodeQuotedPrintable(body);
  return { headers: headerBlock, body: decoded };
}

export function parseMessage(raw) {
  const split = raw.indexOf('\r\n\r\n');
  const headerBlock = unfoldHeaders(split === -1 ? raw : raw.slice(0, split));
  const body = split === -1 ? '' : raw.slice(split + 4);
  const header = (name) => (headerBlock.match(new RegExp(`^${name}:\\s*(.+)$`, 'mi')) ?? [])[1]?.trim();
  const contentType = header('Content-Type') ?? 'text/plain';
  const boundary = (contentType.match(/boundary="?([^";]+)"?/i) ?? [])[1];

  let text = body;
  let html;
  if (boundary) {
    text = '';
    for (const part of body.split(`--${boundary}`).slice(1)) {
      if (part.startsWith('--')) continue;
      const { headers: partHeaders, body: decoded } = decodePart(part);
      const type = (partHeaders.match(/^Content-Type:\s*([^;\r\n]+)/mi) ?? [])[1]?.trim().toLowerCase() ?? 'text/plain';
      if (type === 'text/html') html = decoded;
      else if (type === 'text/plain') text = decoded;
    }
  } else {
    const { body: decoded } = decodePart(raw);
    text = decoded;
    if (contentType.toLowerCase().startsWith('text/html')) html = decoded;
  }

  const to = (header('To') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return { from: header('From'), to, subject: header('Subject'), date: header('Date'), text, html, raw };
}

// ---- Minimal SMTP server (RFC 5321 subset; no auth, no TLS, no relay) ----

function capture(record, file) {
  fs.appendFileSync(file, JSON.stringify(record) + '\n');
  console.log(`[smtp-sink] captured message from=${record.from} to=${record.to.join(',')} subject=${JSON.stringify(record.subject)} -> ${file}`);
}

function createSink(captureFile) {
  return net.createServer((sock) => {
  sock.on('error', () => {});
  let buffer = '';
  let inData = false;
  let dataBuffer = '';
  let mailFrom = null;
  let rcptTo = [];

  const reply = (line) => sock.write(line + '\r\n');
  reply('220 wmpc-dev-smtp-sink ESMTP ready');

  const handleLine = (line) => {
    const verb = line.slice(0, 4).toUpperCase();
    const arg = line.slice(4).trim();
    switch (verb) {
      case 'EHLO':
        reply('250-wmpc-dev-smtp-sink');
        reply('250-PIPELINING');
        reply('250-8BITMIME');
        reply('250-SMTPUTF8');
        reply('250 SIZE 26214400');
        return;
      case 'HELO':
        reply('250 wmpc-dev-smtp-sink');
        return;
      case 'MAIL':
        if (/^FROM:/i.test(arg)) { mailFrom = arg.replace(/^FROM:\s*/i, '').replace(/^<|>$/g, '').split(/\s+/)[0]; reply('250 OK'); }
        else reply('501 Syntax: MAIL FROM:<address>');
        return;
      case 'RCPT':
        if (/^TO:/i.test(arg)) { rcptTo.push(arg.replace(/^TO:\s*/i, '').replace(/^<|>$/g, '').split(/\s+/)[0]); reply('250 OK'); }
        else reply('501 Syntax: RCPT TO:<address>');
        return;
      case 'DATA':
        if (!mailFrom || rcptTo.length === 0) { reply('503 Error: need MAIL and RCPT'); return; }
        inData = true;
        dataBuffer = '';
        reply('354 End data with <CR><LF>.<CR><LF>');
        return;
      case 'RSET':
        mailFrom = null; rcptTo = []; reply('250 OK');
        return;
      case 'NOOP':
        reply('250 OK');
        return;
      case 'QUIT':
        reply('221 Bye');
        sock.end();
        return;
      default:
        reply('502 Command not implemented');
    }
  };

  sock.on('data', (chunk) => {
    buffer += chunk.toString('utf8');
    for (;;) {
      if (inData) {
        const terminator = buffer.indexOf('\r\n.\r\n');
        if (terminator === -1) return;
        dataBuffer += buffer.slice(0, terminator);
        buffer = buffer.slice(terminator + 5);
        inData = false;
        const raw = dataBuffer.replace(/^\.\./gm, '.'); // dot-unstuffing
        capture({ ts: new Date().toISOString(), from: mailFrom, to: rcptTo, ...parseMessage(raw) }, captureFile);
        mailFrom = null;
        rcptTo = [];
        reply('250 OK: message captured');
        continue;
      }
      const eol = buffer.indexOf('\r\n');
      if (eol === -1) return;
      const line = buffer.slice(0, eol);
      buffer = buffer.slice(eol + 2);
      handleLine(line);
    }
  });

  sock.on('close', () => {});
});
}

export function startSink({ host: sinkHost = host, port: sinkPort = port, captureFile = capturePath } = {}) {
  const server = createSink(captureFile);
  return new Promise((resolve) => {
    server.listen(sinkPort, sinkHost, () => {
      const actual = server.address();
      console.log(`[smtp-sink] dev SMTP sink listening on ${sinkHost}:${actual.port} (capture: ${captureFile})`);
      resolve({
        port: actual.port,
        captureFile,
        close: () => new Promise((done) => server.close(() => done())),
      });
    });
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const sink = await startSink();
  console.log(`[smtp-sink] point the app at it with SMTP_HOST=${host} SMTP_PORT=${sink.port}`);
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, async () => {
      console.log('[smtp-sink] shutting down');
      await sink.close();
      process.exit(0);
    });
  }
}
