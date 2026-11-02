#!/usr/bin/env node
/**
 * WMPC — GraphQL Schema Generator (Enterprise Specification STEP 201 / STEP 222
 * artifact).
 *
 * Derives `docs/windels-platform.graphql` from two committed, drift-guarded
 * sources — nothing is invented:
 *
 *   1. `prisma/schema.prisma`  →  the domain TYPE SYSTEM. Parsed with
 *      `getDMMF` (@prisma/internals WASM parser — the same offline parser the
 *      baseline generator uses, so this works in engine-less sandboxes). Every
 *      model becomes a GraphQL object type, every enum becomes a GraphQL enum,
 *      relations are preserved as a connected graph, Prisma scalars map 1:1 to
 *      declared custom scalars.
 *
 *   2. `docs/windels-platform.openapi.yaml`  →  the OPERATION SURFACE. Every
 *      REST operation becomes exactly one Query (GET) or Mutation
 *      (POST/PUT/PATCH/DELETE) field named from its operationId; path/query
 *      parameters become arguments; the request body becomes an `input`
 *      argument. Operations whose OpenAPI body/response shapes are not
 *      hand-authored (`x-schema-derived: false`) return the `JSON` scalar —
 *      the untyped gap is preserved in the GraphQL contract, never papered
 *      over with invented types.
 *
 * DESIGN CONSTRAINTS (same doctrine as generate-openapi.mjs):
 *   * Deterministic output: types/enums/fields sorted, stable byte output —
 *     `--check` is a byte comparison, safe for CI.
 *   * The GraphQL surface mirrors the REST contract 1:1. This is a schema-first
 *     contract artifact: resolvers would delegate to the existing service layer
 *     (which owns tenant scoping + RLS) — a future runtime wiring task.
 *
 * Usage: node scripts/generate-graphql.mjs [--check]
 *   --check  exit 1 if the committed schema is stale (for CI / release gate)
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { loadPrismaSchemaEntries } from './prisma-schema-loader.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKEND = path.resolve(__dirname, '..');
const OPENAPI_FILE = path.join(BACKEND, 'docs', 'windels-platform.openapi.yaml');
const OUT_FILE = path.join(BACKEND, 'docs', 'windels-platform.graphql');

// @prisma/internals is CJS; on Prisma 6 the ESM namespace exposes only
// `default`, so a named ESM import silently yields undefined. Use createRequire
// (same pattern as scripts/generate-client.mjs).
const require = createRequire(import.meta.url);
const { getDMMF } = require('@prisma/internals');

/* ------------------------------------------------------------------ *
 * GraphQL name hygiene
 * ------------------------------------------------------------------ */
const GRAPHQL_SCALARS = new Set(['String', 'Int', 'Float', 'Boolean', 'ID']);
const DECLARED_SCALARS = ['DateTime', 'JSON', 'Decimal', 'BigInt', 'Bytes'];
const RESERVED_TYPE_NAMES = new Set([
  ...GRAPHQL_SCALARS,
  ...DECLARED_SCALARS,
  'Query',
  'Mutation',
  'Subscription',
  '__Schema',
  '__Type',
]);

function sanitizeTypeName(name) {
  let n = String(name).replace(/[^_0-9A-Za-z]/g, '');
  if (!n) n = 'Type';
  if (!/^[_A-Za-z]/.test(n)) n = `T_${n}`;
  if (RESERVED_TYPE_NAMES.has(n)) n = `${n}_`;
  return n;
}

function sanitizeFieldName(name) {
  let n = String(name).replace(/[^_0-9A-Za-z]/g, '');
  if (!n) n = 'field';
  if (!/^[_A-Za-z]/.test(n)) n = `_${n}`;
  if (n.startsWith('__')) n = n.slice(1); // introspection namespace reserved
  return n;
}

/* ------------------------------------------------------------------ *
 * Part 1 — type system from the Prisma schema (via DMMF)
 * ------------------------------------------------------------------ */
const PRISMA_SCALAR_MAP = {
  String: 'String',
  Int: 'Int',
  Float: 'Float',
  Boolean: 'Boolean',
  DateTime: 'DateTime',
  Json: 'JSON',
  Decimal: 'Decimal',
  BigInt: 'BigInt',
  Bytes: 'Bytes',
};

/**
 * Prisma field → GraphQL type reference.
 *  - scalar/enum/model types map 1:1 (relations stay as typed fields)
 *  - required fields get `!`; optional lists emit `[T]` (permissive — Prisma
 *    `T?[]` allows null elements; we cannot distinguish element nullability in
 *    DMMF, so the permissive form is the honest one)
 */
function prismaFieldToGqlType(field) {
  const base = PRISMA_SCALAR_MAP[field.type] ?? sanitizeTypeName(field.type);
  if (field.isList) {
    return field.isRequired ? `[${base}!]!` : `[${base}]`;
  }
  return field.isRequired ? `${base}!` : base;
}

/* ------------------------------------------------------------------ *
 * Part 2 — operation surface from the OpenAPI document
 * ------------------------------------------------------------------ */
const METHODS = ['get', 'post', 'put', 'patch', 'delete'];
const SUCCESS_CODES = ['200', '201', '202', '203', '204', '2XX', 'default'];

function refName(ref) {
  return typeof ref === 'string' ? String(ref).split('/').pop() : null;
}

function jsonSchemaScalar(schema) {
  if (!schema || typeof schema !== 'object') return 'String';
  switch (schema.type) {
    case 'integer':
      return 'Int';
    case 'number':
      return 'Float';
    case 'boolean':
      return 'Boolean';
    case 'string':
      return 'String';
    case 'array': {
      const inner = schema.items ? jsonSchemaScalar(schema.items) : 'JSON';
      return `[${inner}]`;
    }
    default:
      return 'JSON';
  }
}

/**
 * Resolve an operation's response to a GraphQL type reference + notes.
 * Honest rules:
 *  - $ref to a component schema → that component's type (emitted below); if
 *    the component name matches a Prisma model type, the model type wins.
 *  - inline object with declared properties → synthesized `<OpName>Payload`
 *    type so hand-authored shapes stay typed.
 *  - everything else (incl. every `x-schema-derived: false` generic object) →
 *    JSON. Untyped stays untyped.
 */
function resolveResponseType(responses, operationId, usedPayloadNames, componentsResponses, payloadDefs) {
  for (const code of SUCCESS_CODES) {
    const resp = responses?.[code];
    if (!resp) continue;
    let content = resp.content;
    // $ref to a component response (e.g. #/components/responses/NotFound)
    if (resp.$ref) {
      const named = refName(resp.$ref);
      const comp = named && componentsResponses[named];
      if (comp?.content) content = comp.content;
    }
    const schema = content?.['application/json']?.schema;
    if (!schema) continue;
    if (schema.$ref) {
      const named = refName(schema.$ref);
      if (named) return { type: sanitizeTypeName(named), note: '' };
    }
    if (schema.type === 'array') {
      if (schema.items?.$ref) {
        return { type: `[${sanitizeTypeName(refName(schema.items.$ref))}]`, note: '' };
      }
      return { type: '[JSON]', note: 'untyped' };
    }
    if (schema.type === 'object' && schema.properties && Object.keys(schema.properties).length > 0) {
      let payload = `${sanitizeFieldName(operationId)}Payload`;
      if (usedPayloadNames.has(payload)) payload = `${payload}_2`;
      usedPayloadNames.add(payload);
      // Emit the synthesized object type so the reference always resolves.
      const required = new Set(schema.required ?? []);
      const lines = [`type ${payload} {`];
      for (const [propName, propSchema] of Object.entries(schema.properties)) {
        const base = propSchema?.$ref
          ? sanitizeTypeName(refName(propSchema.$ref))
          : jsonSchemaScalar(propSchema);
        const bang = required.has(propName) ? '!' : '';
        lines.push(`  ${sanitizeFieldName(propName)}: ${base}${bang}`);
      }
      lines.push('}');
      payloadDefs.push(lines.join('\n'));
      return { type: payload, note: 'inline' };
    }
    return { type: 'JSON', note: 'untyped' };
  }
  return { type: 'JSON', note: 'no-body' };
}

/* ------------------------------------------------------------------ *
 * Part 3 — component schemas (few, but real: Error etc.)
 * ------------------------------------------------------------------ */
function componentToType(name, schema) {
  if (schema.type === 'object' && schema.properties) {
    const required = new Set(schema.required ?? []);
    const lines = [];
    for (const [propName, propSchema] of Object.entries(schema.properties)) {
      const base = propSchema?.$ref
        ? sanitizeTypeName(refName(propSchema.$ref))
        : jsonSchemaScalar(propSchema);
      const bang = required.has(propName) ? '!' : '';
      lines.push(`  ${sanitizeFieldName(propName)}: ${base}${bang}`);
    }
    return [`type ${sanitizeTypeName(name)} {`, ...lines, '}'];
  }
  if (schema.type === 'string' && Array.isArray(schema.enum)) {
    return [`enum ${sanitizeTypeName(name)} {`, ...schema.enum.map((v) => `  ${v}`), '}'];
  }
  return null; // unmodeled component — referenced as JSON by operations
}

/* ------------------------------------------------------------------ *
 * Build
 * ------------------------------------------------------------------ */
function buildSdl({ dmmf, openapi }) {
  const out = [];

  /* ----- header (provenance + mapping rules) ----- */
  out.push(
    '# GENERATED FILE — DO NOT EDIT BY HAND.',
    '# Regenerate with:   npm --prefix backend run graphql:generate',
    '# Verify in CI with: npm --prefix backend run graphql:check',
    '',
    '# WINDELS Marketplace Community Enterprise Platform — GraphQL schema',
    '# (Enterprise Specification STEP 201 / STEP 222 artifact).',
    '',
    '# Derived from two committed, drift-guarded sources:',
    '#   - backend/prisma/schema.prisma                (type system — pinned by',
    '#     db:migrate:baseline:check)',
    '#   - backend/docs/windels-platform.openapi.yaml  (operation surface —',
    '#     pinned by openapi:check)',
    '',
    '# Mapping rules (honest derivation — nothing is invented):',
    '#   * Every REST operation is exposed as exactly one Query or Mutation',
    '#     field named from its operationId; path/query parameters become',
    '#     arguments; a JSON request body becomes an `input` argument.',
    '#   * Operations whose OpenAPI body/response shapes are not hand-authored',
    '#     (x-schema-derived: false) return the JSON scalar — the untyped gap',
    '#     is preserved in the GraphQL contract, never papered over.',
    '#   * Prisma scalars map 1:1 to declared GraphQL scalars (DateTime, JSON,',
    '#     Decimal, BigInt, Bytes); resolvers own serialization.',
    '#   * Relation fields expose the full Prisma graph; resolvers must guard',
    '#     depth/cycles (max-depth) and always run inside the service layer',
    '#     (tenant scoping + PostgreSQL RLS), never the raw client.',
    '#   * All fields require the platform bearer JWT unless marked public.',
    '',
  );

  /* ----- custom scalars ----- */
  const scalarDocs = {
    DateTime: 'ISO-8601 timestamp (Prisma DateTime).',
    JSON: 'Arbitrary JSON value (untyped REST bodies, Prisma Json).',
    Decimal: 'Fixed-point decimal (Prisma Decimal); serialized as string by resolvers.',
    BigInt: '64-bit integer (Prisma BigInt); serialized as string by resolvers.',
    Bytes: 'Binary payload (Prisma Bytes); serialized as base64 by resolvers.',
  };
  for (const name of DECLARED_SCALARS) {
    out.push(`"""${scalarDocs[name]}"""`, `scalar ${name}`, '');
  }

  /* ----- enums ----- */
  for (const en of [...dmmf.datamodel.enums].sort((a, b) => a.name.localeCompare(b.name))) {
    out.push(`enum ${sanitizeTypeName(en.name)} {`);
    for (const v of en.values) out.push(`  ${v.name}`);
    out.push('}', '');
  }

  /* ----- component schemas (OpenAPI) ----- */
  const componentTypes = [];
  for (const [name, schema] of Object.entries(openapi.components?.schemas ?? {}).sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    const lines = componentToType(name, schema);
    if (lines) componentTypes.push(lines.join('\n'));
  }

  /* ----- models ----- */
  const modelTypes = [];
  const modelTypeNames = new Set();
  for (const model of [...dmmf.datamodel.models].sort((a, b) => a.name.localeCompare(b.name))) {
    const typeName = sanitizeTypeName(model.name);
    modelTypeNames.add(typeName);
    const lines = [`"""Prisma model \`${model.name}\` — see prisma/schema.prisma for constraints.`];
    if (model.dbName && model.dbName !== model.name) lines.push(`Maps to table \`${model.dbName}\`.`);
    lines.push('"""', `type ${typeName} {`);
    for (const f of model.fields) {
      lines.push(`  ${sanitizeFieldName(f.name)}: ${prismaFieldToGqlType(f)}`);
    }
    lines.push('}');
    modelTypes.push(lines.join('\n'));
  }

  /* ----- operations ----- */
  const queryFields = [];
  const mutationFields = [];
  const usedOpNames = new Set();
  const usedPayloadNames = new Set();
  const payloadDefs = [];

  const componentsResponses = openapi.components?.responses ?? {};

  const paths = Object.entries(openapi.paths ?? {}).sort(([a], [b]) => a.localeCompare(b));
  for (const [routePath, pathItem] of paths) {
    if (!pathItem || typeof pathItem !== 'object') continue;
    const pathParams = new Map();
    for (const p of pathItem.parameters ?? []) {
      if (p?.in === 'path' || p?.in === 'query') pathParams.set(p.name, p);
    }
    for (const method of METHODS) {
      const op = pathItem[method];
      if (!op) continue;
      const opId = op.operationId ?? `${method}_${routePath}`;
      let fieldName = sanitizeFieldName(opId);
      if (usedOpNames.has(fieldName)) {
        let i = 2;
        while (usedOpNames.has(`${fieldName}_${i}`)) i += 1;
        fieldName = `${fieldName}_${i}`;
      }
      usedOpNames.add(fieldName);

      const docLines = [
        `${method.toUpperCase()} ${routePath} · operationId \`${opId}\``,
      ];
      const opSecurity = op.security ?? openapi.security;
      const isPublic = Array.isArray(opSecurity) && opSecurity.length === 0;
      docLines.push(isPublic ? 'public (no auth)' : 'requires bearer JWT (tenant scoping server-side via RLS)');

      /* arguments: path-level + operation-level parameters */
      const args = [];
      const usedArgNames = new Set(['input']);
      const allParams = new Map(pathParams);
      for (const p of op.parameters ?? []) {
        if (p?.in === 'path' || p?.in === 'query') allParams.set(p.name, p);
      }
      for (const p of allParams.values()) {
        let argName = sanitizeFieldName(p.name);
        if (usedArgNames.has(argName)) argName = `${argName}_`;
        usedArgNames.add(argName);
        const base = jsonSchemaScalar(p.schema ?? { type: 'string' });
        const bang = p.required ? '!' : '';
        args.push(`${argName}: ${base}${bang}`);
      }

      /* request body → `input` argument */
      const body = op.requestBody;
      if (body?.content?.['application/json']?.schema) {
        const required = body.required ? '!' : '';
        args.push(`input: JSON${required}`);
      }

      /* response type */
      const { type: respType, note } = resolveResponseType(
        op.responses,
        opId,
        usedPayloadNames,
        componentsResponses,
        payloadDefs,
      );
      if (note) docLines.push(`response ${note} (x-schema-derived: false → JSON)`);

      const field = [
        `  """${docLines.join(' · ')}"""`,
        `  ${fieldName}${args.length ? `(${args.join(', ')})` : ''}: ${respType}`,
      ].join('\n');
      (method === 'get' ? queryFields : mutationFields).push(field);
    }
  }

  if (componentTypes.length) {
    out.push('# ----- OpenAPI component schemas -----', '', ...componentTypes, '');
  }
  if (payloadDefs.length) {
    out.push('# ----- Synthesized response payload types (inline OpenAPI objects) -----', '', ...payloadDefs, '');
  }
  out.push('# ----- Domain models (Prisma) -----', '', ...modelTypes, '');
  if (queryFields.length) {
    out.push('', 'type Query {', ...queryFields, '}');
  }
  if (mutationFields.length) {
    out.push('', 'type Mutation {', ...mutationFields, '}');
  }
  out.push('');

  return {
    sdl: out.join('\n'),
    stats: {
      models: dmmf.datamodel.models.length,
      enums: dmmf.datamodel.enums.length,
      queries: queryFields.length,
      mutations: mutationFields.length,
    },
  };
}

async function main() {
  const datamodel = loadPrismaSchemaEntries(BACKEND);
  const dmmf = await getDMMF({ datamodel });
  const openapi = parseYaml(readFileSync(OPENAPI_FILE, 'utf8'));

  const { sdl, stats } = buildSdl({ dmmf, openapi });

  if (process.argv.includes('--check')) {
    if (!existsSync(OUT_FILE)) {
      console.error('❌ CHECK FAILED — docs/windels-platform.graphql is missing.');
      console.error('   Run `npm --prefix backend run graphql:generate` and commit the result.');
      process.exit(1);
    }
    const existing = readFileSync(OUT_FILE, 'utf8');
    if (existing !== sdl) {
      console.error('❌ CHECK FAILED — docs/windels-platform.graphql is out of date.');
      console.error('   Run `npm --prefix backend run graphql:generate` and commit the result.');
      process.exit(1);
    }
    console.log(
      `✅ CHECK PASSED — windels-platform.graphql in sync (${stats.models} models · ${stats.enums} enums · ${stats.queries} queries · ${stats.mutations} mutations).`,
    );
    return;
  }

  writeFileSync(OUT_FILE, sdl);
  console.log(`✅ Wrote docs/windels-platform.graphql (${(sdl.length / 1024).toFixed(0)} KB)`);
  console.log(
    `   ${stats.models} models · ${stats.enums} enums · ${stats.queries} Query fields · ${stats.mutations} Mutation fields`,
  );
}

main().catch((err) => {
  console.error('❌ GraphQL schema generation failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
