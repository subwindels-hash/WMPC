#!/usr/bin/env node
/**
 * Acceptance probe for the WMPC website-AI knowledge requirements.
 * Read-only: asks the public assistant endpoint a fixed set of questions and
 * prints the answer + intent so gaps are visible as evidence, not opinion.
 *
 * Usage: node scripts/ai-knowledge-probe.mjs [baseUrl] [tenant]
 */
const base = process.argv[2] || 'http://127.0.0.1:5000';
const tenant = process.argv[3] || '1';

const questions = [
  ['§10 product search', 'Do you sell laptops?'],
  ['§1 categories', 'What categories do you have?'],
  ['§1 subcategory/parent', 'Which subcategory contains the MacBook Air M2?'],
  ['§1 category differences', 'What is the difference between Phones and Computers?'],
  ['§5 live price', 'What is the price of the MacBook Air M2?'],
  ['§5 live stock', 'Is the MacBook Air M2 in stock?'],
  ['§6 vendor lookup', 'Which vendor sells the MacBook Air M2?'],
  ['§2 what is new', 'What is new on the marketplace?'],
  ['§2 events', 'Are there any events coming up?'],
  ['§2 policies', 'What is your refund and return policy?'],
  ['§2 help/faq', 'How do I track my order?'],
  ['§4 anti-hallucination (absent product)', 'Do you sell grand pianos?'],
  ['§4 anti-hallucination (absent vendor)', 'Does vendor Bluewave Robotics sell drones?'],
  ['§2 blog', 'What does your blog say about fashion?'],
];

const ask = async (message) => {
  const response = await fetch(`${base}/api/v1/ai/assistant/public/turn`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenant },
    body: JSON.stringify({ message, history: [] }),
  });
  const payload = await response.json().catch(() => ({}));
  return { status: response.status, payload };
};

for (const [label, message] of questions) {
  const { status, payload } = await ask(message);
  const data = payload?.data ?? {};
  const answer = String(data.answer ?? payload?.error?.message ?? '').replace(/\s+/g, ' ').slice(0, 320);
  const counts = Object.entries(data.groups ?? {})
    .filter(([, rows]) => Array.isArray(rows) && rows.length)
    .map(([key, rows]) => `${key}:${rows.length}`)
    .join(' ');
  console.log(`\n${label}\n  Q: ${message}\n  HTTP ${status} | intent=${data.intent ?? '?'} ${counts ? `| ${counts}` : ''}\n  A: ${answer}`);
}
