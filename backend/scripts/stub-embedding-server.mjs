#!/usr/bin/env node
/**
 * Minimal OpenAI-compatible embedding service, for development and CI.
 *
 * The vector layer talks to any `POST <url>` that accepts
 * `{ model, input: string[] }` and answers `{ data: [{ embedding, index }] }`.
 * Without credentials you cannot exercise that path against a real vendor, so
 * this stub stands in: same wire format, same batching, same failure modes.
 *
 * It is deliberately NOT a neural model. Instead of hashing surface words it
 * maps tokens onto shared *concepts*, so paraphrases share dimensions:
 *
 *   "cheap computer for school"  ~  "affordable student laptops"
 *
 * That is the property a lexical vectoriser lacks, which makes the stub useful
 * for proving that provider embeddings really are wired end to end and that the
 * assistant only uses them when they are.
 *
 * Usage:
 *   node scripts/stub-embedding-server.mjs            # :4319, 384 dimensions
 *   STUB_PORT=4400 STUB_DIM=384 node scripts/stub-embedding-server.mjs
 *
 * Then:
 *   KNOWLEDGE_EMBEDDING_URL=http://127.0.0.1:4319/v1/embeddings \
 *   KNOWLEDGE_EMBEDDING_MODEL=stub-concept-384 npm run dev
 */
import { createServer } from 'node:http';

/** Surface words → shared concepts. Unknown words fall back to themselves. */
const CONCEPTS = {
  cheap: 'cost', affordable: 'cost', budget: 'cost', inexpensive: 'cost', price: 'cost', priced: 'cost', cost: 'cost', deal: 'cost', discount: 'cost',
  expensive: 'cost-high', costly: 'cost-high', premium: 'cost-high',
  laptop: 'computing', laptops: 'computing', computer: 'computing', computers: 'computing', notebook: 'computing', pc: 'computing', ultrabook: 'computing',
  phone: 'mobile', phones: 'mobile', smartphone: 'mobile', smartphones: 'mobile', iphone: 'mobile', android: 'mobile',
  school: 'education', student: 'education', students: 'education', university: 'education', campus: 'education', study: 'education', learning: 'education',
  refund: 'returns', refunds: 'returns', return: 'returns', returns: 'returns', reimbursement: 'returns', moneyback: 'returns',
  delivery: 'shipping', shipping: 'shipping', dispatch: 'shipping', courier: 'shipping', deliver: 'shipping', logistics: 'shipping',
  vendor: 'seller', vendors: 'seller', seller: 'seller', sellers: 'seller', store: 'seller', shop: 'seller', merchant: 'seller',
  payment: 'payments', pay: 'payments', paying: 'payments', checkout: 'payments', card: 'payments', wallet: 'payments', escrow: 'payments',
  warranty: 'guarantee', guarantee: 'guarantee', guaranteed: 'guarantee',
  fast: 'speed', quick: 'speed', quickly: 'speed', same: 'speed', express: 'speed', instant: 'speed',
};

const STOP = new Set(['the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'for', 'on', 'with', 'is', 'are', 'was', 'be', 'it', 'this', 'that', 'my', 'our', 'your', 'i', 'we', 'you', 'do', 'does', 'can', 'what', 'which', 'how']);

function concepts(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOP.has(token))
    .map((token) => CONCEPTS[token] ?? token.replace(/(?:s|es|ing)$/, ''));
}

function hash32(value) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** Deterministic concept vector, L2-normalised, like a real embedding endpoint. */
export function stubEmbed(text, dimension = 384) {
  const vector = new Array(dimension).fill(0);
  const tokens = concepts(text);
  if (!tokens.length) return vector;
  const counts = new Map();
  for (const token of tokens) counts.set(token, (counts.get(token) ?? 0) + 1);
  for (const [token, count] of counts) {
    const bucket = hash32(token) % dimension;
    const sign = (hash32(`sign:${token}`) & 1) === 0 ? 1 : -1;
    vector[bucket] += sign * (1 + Math.log(count));
  }
  const norm = Math.sqrt(vector.reduce((total, value) => total + value * value, 0));
  return norm === 0 ? vector : vector.map((value) => value / norm);
}

export function createStubEmbeddingServer({ dimension = 384, fail = false } = {}) {
  const stats = { requests: 0, inputs: 0, lastBatchSize: 0 };
  const server = createServer((req, res) => {
    if (req.method !== 'POST') {
      res.writeHead(405, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'method not allowed' } }));
      return;
    }
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      stats.requests += 1;
      if (fail) {
        res.writeHead(503, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'stub provider is failing on purpose' } }));
        return;
      }
      let parsed;
      try {
        parsed = JSON.parse(body || '{}');
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'invalid json' } }));
        return;
      }
      const input = Array.isArray(parsed.input) ? parsed.input : [String(parsed.input ?? '')];
      stats.inputs += input.length;
      stats.lastBatchSize = input.length;
      const data = input.map((text, index) => ({ object: 'embedding', index, embedding: stubEmbed(text, dimension) }));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ object: 'list', model: parsed.model ?? 'stub-concept-384', data, usage: { prompt_tokens: 0, total_tokens: 0 } }));
    });
  });
  return { server, stats };
}

const isMain = process.argv[1] && process.argv[1].endsWith('stub-embedding-server.mjs');
if (isMain) {
  const port = Number(process.env.STUB_PORT ?? 4319);
  const dimension = Number(process.env.STUB_DIM ?? 384);
  const fail = process.env.STUB_FAIL === 'true';
  const { server, stats } = createStubEmbeddingServer({ dimension, fail });
  server.listen(port, '127.0.0.1', () => {
    console.log(`[stub-embedding] listening on http://127.0.0.1:${port}/v1/embeddings (${dimension}d${fail ? ', FAILING' : ''})`);
  });
  process.on('SIGTERM', () => {
    console.log(`[stub-embedding] served ${stats.requests} request(s), ${stats.inputs} input(s)`);
    server.close(() => process.exit(0));
  });
}
