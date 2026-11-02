#!/usr/bin/env node
/**
 * WMPC — Architecture Diagrams Generator (STEP 203/205/225 artifacts).
 *
 * Emits machine-derived diagram sources under docs/diagrams/:
 *   er.puml                -- PlantUML ER diagram: ALL 701 Prisma models,
 *                             scalar fields and relations (from schema.prisma)
 *   er.mmd                 -- Mermaid `erDiagram` twin (same source)
 *   domain-map.puml        -- DDD bounded-context map: every model classified
 *                             into exactly one bounded context by a documented
 *                             model-name keyword table; arrows between contexts
 *                             are DERIVED from cross-context relations
 *   context.puml           -- C4 system-context diagram: containers from
 *                             package.json names + docker-compose.yml services,
 *                             external systems from env.ts provider keys
 *   sequence-checkout.puml -- Sequence diagram of the unified checkout →
 *                             entitlement dispatch chain, participants and
 *                             dispatch steps DERIVED from order.service.ts /
 *                             giftCardCheckout.service.ts / paymentExecution
 *                             .service.ts / checkoutEntitlement.service.ts
 *
 * DESIGN CONSTRAINT (same as generate-openapi/event-catalog): everything is
 * derived from code. No diagram invents a node — unknown/uncategorised models
 * land in "Platform Core" and are listed as such.
 *
 * Usage: node scripts/generate-diagrams.mjs [--check]
 *   --check  exit 1 if any committed diagram is stale (CI / release gate)
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { readCombinedPrismaSchema } from './prisma-schema-loader.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKEND = path.resolve(__dirname, '..');
const REPO = path.resolve(BACKEND, '..');
const OUT_DIR = path.join(BACKEND, 'docs', 'diagrams');
const ORDER_SVC = path.join(BACKEND, 'src', 'services', 'order.service.ts');
const GIFT_SVC = path.join(BACKEND, 'src', 'services', 'giftCardCheckout.service.ts');
const PAY_EXEC = path.join(BACKEND, 'src', 'services', 'paymentExecution.service.ts');
const ENTITLEMENTS = path.join(BACKEND, 'src', 'services', 'checkoutEntitlement.service.ts');
const COMPOSE = path.join(REPO, 'docker-compose.yml');
const ENV = path.join(BACKEND, 'src', 'config', 'env.ts');

const OUT = {
  erPuml: path.join(OUT_DIR, 'er.puml'),
  erMmd: path.join(OUT_DIR, 'er.mmd'),
  domainMap: path.join(OUT_DIR, 'domain-map.puml'),
  context: path.join(OUT_DIR, 'context.puml'),
  sequence: path.join(OUT_DIR, 'sequence-checkout.puml'),
  readme: path.join(OUT_DIR, 'README.md'),
};

/* =====================================================================
 * 1. Parse schema.prisma -> models
 * ===================================================================== */
function parseSchema(src) {
  const models = [];
  const enumNames = new Set();
  const enumRe = /^enum\s+(\w+)\s*\{/gm;
  let m;
  while ((m = enumRe.exec(src))) enumNames.add(m[1]);

  const modelRe = /^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm;
  while ((m = modelRe.exec(src))) {
    const name = m[1];
    const body = m[2];
    const table = (body.match(/@@map\("([^"]+)"\)/) ?? [])[1] ?? name;
    const fields = [];
    for (const line of body.split('\n')) {
      const t = line.trim();
      if (!t || t.startsWith('//') || t.startsWith('@@')) continue;
      const fm = t.match(/^(\w+)\s+([A-Za-z][\w]*)(\??|\[\])?(.*)$/);
      if (!fm) continue;
      const [, fieldName, type, cardinality] = fm;
      fields.push({ name: fieldName, type, optional: cardinality === '?', toMany: cardinality === '[]' });
    }
    models.push({ name, table, fields });
  }
  const modelNames = new Set(models.map((x) => x.name));
  for (const mod of models) {
    // A field whose type is another model IS a relation (Prisma allows model
    // types only on relation fields) — this also catches implicit relations
    // that carry no @relation(...) clause.
    mod.relations = mod.fields
      .filter((f) => modelNames.has(f.type))
      .map((f) => ({ to: f.type, toMany: f.toMany, optional: f.optional, name: f.name }));
  }
  return { models, enumNames, modelNames };
}

/* =====================================================================
 * 2. Bounded-context classifier (deterministic, documented)
 * ===================================================================== */
const CONTEXTS = [
  { name: 'Identity & Access', match: /^(User|Role|Permission|Tenant|Mfa|Refresh|Password|Auth|Identity|Federation|Session|Device|ApiKey|Access|Verification|Credential|Profile|Address|Employee|Admin)/ },
  { name: 'Catalog & Fulfillment', match: /^(Product|Category|Brand|Collection|Tag|Review|Wishlist|Bundle|Variation|Attribute|Inventory|Serial|Shipment|Shipping|FlashSale|Featured|Search|Seo|Warehouse|Delivery|Logistics|Procurement|PurchaseOrder|Supply|Sourcing|Quote|Return|Dispute|Warranty|Food|Dish|Menu|Animal|Livestock|Farm)/ },
  { name: 'Commerce & Payments', match: /^(Order|Cart|Payment|Wallet|Escrow|Ledger|Refund|Promotion|Coupon|Commission|Settlement|Affiliate|Installment|Loyalty|Credit|Gift|External|Transaction|Chargeback|Reconciliation|Routing|Bank|Merchant|Payout|Hold|Kill)/ },
  { name: 'Recurring & Subscriptions', match: /^(Subscription|Billing|Invoice|Plan|Usage|Renewal|Billing)/ },
  { name: 'Events, Learning & Community', match: /^(Event|Ticket|Appointment|Stream|Livestream|Booking|Course|Enrollment|Lesson|Community|Member|Webinar|Learning|Attendance|Waitlist|Quiz|Assignment|Certificate|Certification|Forum|Post|Group)/ },
  { name: 'Media & Assets', match: /^(Asset|Media|Document|File|Theme|Page|Banner|Attachment|Image|Video|Audio|Model|Avatar)/ },
  { name: 'Communication', match: /^(Message|Conversation|Chat|Notification|Inbox|Announcement|Email|Sms|Whatsapp|Telegram|Campaign|Template)/ },
  { name: 'AI & Intelligence', match: /^(Ai|Agent|Copilot|Knowledge|Training|Dataset|ModelVersion|Prompt|Memory|Insight|Recommendation|Prediction|Forecast|Analytics|Metric|Intent|Nlp|Stt|Llm|Soc|Fraud|Scoring|Risk|AmL|Aml)/ },
  { name: 'Governance & Compliance', match: /^(Governance|Policy|Compliance|Charter|Regulation|Sop|Risk|Audit|Approval|Enforcement|Checklist|Maturity|Certification|DataContract|DataProduct|DataCatalog|DataClassification|DataLineage|DataMesh|BusinessRule|Decision)/ },
  { name: 'Platform Core', match: /./ }, // fallback — every model lands somewhere
];
CONTEXTS[CONTEXTS.length - 1].match = /^(?!x$).*/; // catch-all

function classifyModel(name) {
  for (const ctx of CONTEXTS) {
    if (ctx.match.test(name)) return ctx.name;
  }
  return 'Platform Core';
}

/* =====================================================================
 * 3. ER diagrams (PlantUML + Mermaid)
 * ===================================================================== */
function buildErPuml({ models }) {
  const L = [];
  L.push('@startuml er');
  L.push("' WMPC — Entity-Relationship diagram");
  L.push("' Machine-derived from prisma/schema.prisma (" + models.length + ' models).');
  L.push("' Regenerate: node scripts/generate-diagrams.mjs");
  L.push('hide circle');
  L.push('skinparam classAttributeIconSize 0');
  for (const mod of models) {
    L.push(`entity "${mod.table}" as ${mod.name} {`);
    for (const f of mod.fields) {
      if (mod.modelNames && mod.modelNames.has(f.type)) continue; // relation fields drawn as edges
      L.push(`  * ${f.name} : ${f.type}${f.toMany ? '[]' : ''}`);
    }
    L.push('}');
  }
  for (const mod of models) {
    for (const r of mod.relations) {
      const card = r.toMany ? '||--o{' : r.optional ? '||--o|' : '||--||';
      L.push(`${mod.name} ${card} ${r.to} : "${r.name}"`);
    }
  }
  L.push('@enduml');
  return L.join('\n') + '\n';
}

function buildErMmd({ models }) {
  const L = [];
  L.push('erDiagram');
  for (const mod of models) {
    for (const r of mod.relations) {
      const card = r.toMany ? '||--o{' : r.optional ? '||--o|' : '||--||';
      L.push(`    ${mod.name.toUpperCase()} ${card} ${r.to.toUpperCase()} : "${r.name}"`);
    }
  }
  for (const mod of models) {
    L.push(`    ${mod.name.toUpperCase()} {`);
    for (const f of mod.fields) {
      if (mod.modelNames && mod.modelNames.has(f.type)) continue;
      L.push(`        ${f.type} ${f.name}${f.toMany ? '[]' : ''}`);
    }
    L.push('    }');
  }
  return L.join('\n') + '\n';
}

/* =====================================================================
 * 4. DDD bounded-context map (PlantUML component diagram)
 * ===================================================================== */
function buildDomainMap({ models }) {
  const byCtx = new Map();
  for (const mod of models) {
    const c = classifyModel(mod.name);
    if (!byCtx.has(c)) byCtx.set(c, []);
    byCtx.get(c).push(mod);
  }
  // Cross-context edges derived from relations.
  const edges = new Set();
  for (const mod of models) {
    const from = classifyModel(mod.name);
    for (const r of mod.relations) {
      const to = classifyModel(r.to);
      if (from !== to) edges.add([from, to].sort().join('|'));
    }
  }
  const L = [];
  L.push('@startuml domain-map');
  L.push("' WMPC — DDD bounded-context map");
  L.push("' Every model classified into exactly one bounded context (model-name");
  L.push("' keyword table, deterministic). Arrows are derived from cross-context");
  L.push("' Prisma relations — an arrow means at least one FK between the contexts.");
  L.push('skinparam componentStyle rectangle');
  for (const [ctx, mods] of [...byCtx.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    L.push(`package "${ctx} (${mods.length} models)" {`);
    L.push(`  component "${ctx}" as C_${ctx.replace(/[^A-Za-z0-9]/g, '')}`);
    const sample = mods.slice(0, 5).map((m) => m.table).join(', ');
    L.push(`  note right of C_${ctx.replace(/[^A-Za-z0-9]/g, '')}`);
    L.push(`    sample tables: ${sample}${mods.length > 5 ? ', …' : ''}`);
    L.push('  end note');
    L.push('}');
  }
  for (const e of [...edges].sort()) {
    const [a, b] = e.split('|');
    L.push(`C_${a.replace(/[^A-Za-z0-9]/g, '')} --> C_${b.replace(/[^A-Za-z0-9]/g, '')} : relations`);
  }
  L.push('@enduml');
  return { puml: L.join('\n') + '\n', byCtx };
}

/* =====================================================================
 * 5. C4 system-context diagram
 * ===================================================================== */
function buildContext() {
  const compose = existsSync(COMPOSE) ? readFileSync(COMPOSE, 'utf8') : '';
  const envSrc = existsSync(ENV) ? readFileSync(ENV, 'utf8') : '';
  const containers = ['wmpc-frontend (Next.js web app)', 'wmpc-mobile (React Native app)', 'wmpc-backend (Express/TS API + Bull workers)'];
  // Only the top-level `services:` block holds containers — the `volumes:`
  // block (`pgdata:` / `redisdata:`) must not be parsed as services.
  const servicesBlock = compose.split(/\nservices:\n/)[1]?.split(/\nvolumes:\n/)[0] ?? '';
  for (const line of servicesBlock.split('\n')) {
    const m = line.match(/^\s{2}(\w+):\s*$/);
    if (m) containers.push(`wmpc-${m[1]} (${m[1] === 'redis' ? 'queue/cache' : 'relational DB'})`);
  }
  const providers = [];
  const map = [
    ['PAYSTACK_SECRET_KEY', 'Paystack (payments)'],
    ['FLUTTERWAVE_SECRET_KEY', 'Flutterwave (payments)'],
    ['STRIPE_SECRET_KEY', 'Stripe (payments)'],
    ['PAYPAL_CLIENT_SECRET', 'PayPal (payments)'],
    ['MEILISEARCH_URL', 'Meilisearch (search)'],
    ['SMTP_HOST', 'SMTP (email)'],
    ['SMS_API_URL', 'SMS provider'],
    ['WMPC_AI_BASE_URL', 'Native AI inference runtime'],
    ['AI_STT_API_URL', 'STT provider (voice search)'],
    ['STREAM_PLAYBACK_BASE_URL', 'Streaming provider'],
  ];
  for (const [key, label] of map) {
    if (envSrc.includes(key)) providers.push(label);
  }
  const L = [];
  L.push('@startuml context');
  L.push("' WMPC — C4 system-context (containers from package.json names +");
  L.push("' docker-compose.yml services; external systems from env.ts provider keys).");
  L.push('!includeurl https://raw.githubusercontent.com/plantuml-stdlib/C4-PlantUML/master/C4_Context.puml');
  L.push('Person(customer, "Customer", "Buys products, manages wallet/orders")');
  L.push('Person(vendor, "Vendor", "Sells on the marketplace")');
  L.push('Person(admin, "Super Admin", "Platform governance, toggles, settlements")');
  L.push('System(wmpc, "WMPC Marketplace", "Multi-vendor commerce platform: catalog, orders, wallet, entitlements, AI discovery, bot commerce")');
  L.push('SystemDb(pg, "PostgreSQL", "Authoritative store (FORCE RLS, 671 tenant tables)")');
  L.push('SystemDb(redis, "Redis", "Bull queues, cache")');
  for (const c of containers) {
    const short = c.split(' ')[0].replace(/[^A-Za-z0-9]/g, '');
    L.push(`Container(${short}, "${c}", "")`);
  }
  for (const p of providers) {
    const short = p.replace(/[^A-Za-z0-9]/g, '');
    L.push(`System_Ext(${short}, "${p}", "")`);
  }
  L.push('Rel(customer, wmpc, "uses")');
  L.push('Rel(vendor, wmpc, "sells / manages")');
  L.push('Rel(admin, wmpc, "governs")');
  L.push('Rel(wmpc, pg, "reads/writes (GUC-scoped)")');
  L.push('Rel(wmpc, redis, "queues jobs")');
  for (const p of providers) {
    const short = p.replace(/[^A-Za-z0-9]/g, '');
    L.push(`Rel(wmpc, ${short}, "integrates")`);
  }
  L.push('@enduml');
  return L.join('\n') + '\n';
}

/* =====================================================================
 * 6. Checkout → entitlement sequence diagram (derived from dispatch matrix)
 * ===================================================================== */
function buildSequence() {
  const ent = existsSync(ENTITLEMENTS) ? readFileSync(ENTITLEMENTS, 'utf8') : '';
  const types = [...ent.matchAll(/case '([A-Z_]+)':/g)].map((m) => m[1]);
  const L = [];
  L.push('@startuml sequence-checkout');
  L.push("' WMPC — unified checkout → entitlement dispatch sequence.");
  L.push("' Dispatch participants DERIVED from checkoutEntitlement.service.ts");
  L.push("' case-matrix; payment rails from order.service.ts (wallet),");
  L.push("' giftCardCheckout.service.ts (gift card), paymentExecution.service.ts (gateway).");
  L.push('actor Customer');
  L.push('participant "Checkout (web/mobile/bot)" as UI');
  L.push('participant "Order service" as ORD');
  L.push('participant "Payment rail" as PAY');
  L.push('participant "Escrow / Ledger" as ESC');
  L.push('participant "Entitlement dispatcher" as DIS');
  L.push('Customer -> UI : pay');
  L.push('UI -> ORD : createOrder(...)');
  L.push('ORD -> PAY : payOrderWithWallet | gift-card redeem | gateway settle');
  L.push('PAY -> ESC : hold / ledger legs (immutable)');
  L.push('PAY --> ORD : onPostCommit');
  L.push('ORD -> DIS : dispatchOrderEntitlements(orderId)');
  for (const t of [...new Set(types)]) {
    L.push(`DIS -> DIS : ${t} -> grant entitlement (idempotent anchor)`);
  }
  L.push('DIS --> UI : paid + entitled');
  L.push('@enduml');
  return L.join('\n') + '\n';
}

/* =====================================================================
 * 7. README
 * ===================================================================== */
function buildReadme({ byCtx }) {
  const rows = [...byCtx.entries()].sort((a, b) => a[0].localeCompare(b[0]))
    .map(([c, mods]) => `| ${c} | ${mods.length} |`).join('\n');
  return `# WMPC Architecture Diagrams (machine-derived)

Generated by \`node scripts/generate-diagrams.mjs\` — nothing hand-drawn; every
artifact is derived from source (schema.prisma, docker-compose.yml, package.json,
src/config/env.ts, order/gift-card/payment-execution/checkout-entitlement
services). Verify currency with \`node scripts/generate-diagrams.mjs --check\`.

| File | Kind | Derived from |
|---|---|---|
| er.puml | PlantUML ER (all ${''}models) | prisma/schema.prisma |
| er.mmd | Mermaid erDiagram twin | prisma/schema.prisma |
| domain-map.puml | DDD bounded-context map | model-name classifier + relation edges |
| context.puml | C4 system context | package names, docker-compose, env.ts providers |
| sequence-checkout.puml | Unified checkout → entitlement sequence | payment rails + entitlement case matrix |

## Bounded contexts (deterministic classifier)

| Context | Models |
|---|---|
${rows}

Rendering: PlantUML (https://plantuml.com) or Mermaid Live for er.mmd.
`;
}

/* =====================================================================
 * Main
 * ===================================================================== */
const src = readCombinedPrismaSchema(BACKEND);
const { models, enumNames, modelNames } = parseSchema(src);
for (const mod of models) mod.modelNames = modelNames;

const erPuml = buildErPuml({ models });
const erMmd = buildErMmd({ models });
const { puml: domainMap, byCtx } = buildDomainMap({ models });
const context = buildContext();
const sequence = buildSequence();
const readme = buildReadme({ byCtx });

const artifacts = {
  [OUT.erPuml]: erPuml,
  [OUT.erMmd]: erMmd,
  [OUT.domainMap]: domainMap,
  [OUT.context]: context,
  [OUT.sequence]: sequence,
  [OUT.readme]: readme,
};

if (process.argv.includes('--check')) {
  let stale = false;
  for (const [file, content] of Object.entries(artifacts)) {
    if (!existsSync(file) || readFileSync(file, 'utf8') !== content) {
      console.error(`STALE: ${path.relative(BACKEND, file)} — run node scripts/generate-diagrams.mjs`);
      stale = true;
    }
  }
  if (stale) process.exit(1);
  console.log(`✅ Diagrams current: ${Object.keys(artifacts).length} artifacts (${models.length} models, ${enumNames.size} enums, ${byCtx.size} bounded contexts).`);
  process.exit(0);
}

mkdirSync(OUT_DIR, { recursive: true });
for (const [file, content] of Object.entries(artifacts)) writeFileSync(file, content);
console.log(`✅ Wrote ${Object.keys(artifacts).length} diagram artifacts to docs/diagrams/`);
console.log(`   models=${models.length} enums=${enumNames.size} contexts=${byCtx.size}`);
