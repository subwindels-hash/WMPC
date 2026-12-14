#!/usr/bin/env node
/**
 * WMPC — SDK Generator (Enterprise Specification STEP 217 / STEP 222
 * artifact).
 *
 * Derives first-party client SDKs for all five mandated languages from the
 * committed OpenAPI document (`docs/windels-platform.openapi.yaml`, itself
 * derived from the Express router tree — so the SDKs cannot drift from the
 * live route surface):
 *
 *   sdk/typescript/  src/operations.ts        (fetch-based, typed, Node ≥18)
 *   sdk/python/      wmpc/operations.py       (stdlib urllib — zero deps)
 *   sdk/php/         src/WmpcOperations.php   (stdlib streams — zero deps)
 *   sdk/java/        .../WmpcOperations.java  (JDK HttpURLConnection — zero deps)
 *   sdk/dotnet/      src/WmpcOperations.cs    (HttpClient + System.Text.Json)
 *
 * DESIGN CONSTRAINTS (same doctrine as generate-openapi.mjs):
 *   * Deterministic output — sorted paths/operations, stable byte output,
 *     no timestamps; `--check` is a byte comparison, safe for CI.
 *   * One method per REST operation, named from its `operationId`;
 *     path parameters become arguments; JSON request bodies become a body
 *     argument; query parameters become an optional query object.
 *   * Operations whose OpenAPI shapes are not hand-authored
 *     (`x-schema-derived: false`) accept/return untyped values
 *     (`Record<string, unknown>` / `object` / `mixed` / `Object` / `object?`)
 *     — the untyped gap is preserved, never papered over with invented types.
 *   * The generated file is the ONLY generated artefact per language; the
 *     runtime (auth, URL building, error handling) is hand-written and
 *     committed under `sdk/<lang>/src` (or equivalent).
 *
 * Usage: node scripts/generate-sdk.mjs [--check]
 *   --check  exit 1 if any committed SDK file is stale (for CI / release gate)
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKEND = path.resolve(__dirname, '..');
const REPO = path.resolve(BACKEND, '..');
const OPENAPI_FILE = path.join(BACKEND, 'docs', 'windels-platform.openapi.yaml');
const SDK_DIR = path.join(REPO, 'sdk');

const METHODS = ['get', 'post', 'put', 'patch', 'delete'];

/* ------------------------------------------------------------------ *
 * 1. Collect operations from the OpenAPI document (sorted, deduped).
 * ------------------------------------------------------------------ */
function collectOperations(openapi) {
  const ops = [];
  const paths = Object.entries(openapi.paths ?? {}).sort(([a], [b]) => a.localeCompare(b));
  for (const [routePath, pathItem] of paths) {
    if (!pathItem || typeof pathItem !== 'object') continue;
    const pathParams = new Map();
    for (const p of pathItem.parameters ?? []) {
      if (p?.in === 'path') pathParams.set(p.name, p);
    }
    for (const method of METHODS) {
      const op = pathItem[method];
      if (!op) continue;
      const params = new Map(pathParams);
      const queryParams = [];
      for (const p of op.parameters ?? []) {
        if (p?.in === 'path') params.set(p.name, p);
        else if (p?.in === 'query') queryParams.push(p);
      }
      const hasBody = Boolean(op.requestBody?.content?.['application/json']?.schema);
      ops.push({
        id: op.operationId ?? `${method}_${routePath}`,
        method: method.toUpperCase(),
        route: routePath,
        pathParams: [...params.values()].map((p) => p.name),
        queryParams,
        hasBody,
        installation: op.security?.some(s => s.installationSignature) ?
          (op.security.some(s => s.bearerAuth) ? 'owner JWT or signed installation request' : 'signed installation request only') : null,
        requiresAuth: !(Array.isArray(op.security) && op.security.length === 0),
      });
    }
  }
  return ops;
}

/* ------------------------------------------------------------------ *
 * 2. Per-language identifier hygiene.
 * ------------------------------------------------------------------ */
const KEYWORDS = {
  ts: new Set([]), // JS/TS class methods may use any valid identifier, including reserved words
  py: new Set(['and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del', 'elif', 'else', 'except', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield', 'True', 'False', 'None', 'match', 'case']),
  php: new Set(['abstract', 'and', 'array', 'as', 'break', 'callable', 'case', 'catch', 'class', 'clone', 'const', 'continue', 'declare', 'default', 'die', 'do', 'echo', 'else', 'elseif', 'empty', 'enddeclare', 'endfor', 'endforeach', 'endif', 'endswitch', 'endwhile', 'enum', 'eval', 'exit', 'extends', 'final', 'finally', 'fn', 'for', 'foreach', 'function', 'global', 'goto', 'if', 'implements', 'include', 'include_once', 'instanceof', 'insteadof', 'interface', 'isset', 'list', 'match', 'namespace', 'new', 'or', 'print', 'private', 'protected', 'public', 'readonly', 'require', 'require_once', 'return', 'static', 'switch', 'throw', 'trait', 'try', 'unset', 'use', 'var', 'while', 'xor', 'yield', 'int', 'float', 'bool', 'string', 'true', 'false', 'null', 'void', 'iterable', 'object', 'mixed', 'never']),
  java: new Set(['abstract', 'assert', 'boolean', 'break', 'byte', 'case', 'catch', 'char', 'class', 'const', 'continue', 'default', 'do', 'double', 'else', 'enum', 'extends', 'final', 'finally', 'float', 'for', 'goto', 'if', 'implements', 'import', 'instanceof', 'int', 'interface', 'long', 'native', 'new', 'package', 'private', 'protected', 'public', 'return', 'short', 'static', 'strictfp', 'super', 'switch', 'synchronized', 'this', 'throw', 'throws', 'transient', 'try', 'void', 'volatile', 'while', 'record', 'sealed', 'permits', 'yield', 'var', 'true', 'false', 'null', '_']),
  cs: new Set(['abstract', 'as', 'base', 'bool', 'break', 'byte', 'case', 'catch', 'char', 'checked', 'class', 'const', 'continue', 'decimal', 'default', 'delegate', 'do', 'double', 'else', 'enum', 'event', 'explicit', 'extern', 'false', 'finally', 'fixed', 'float', 'for', 'foreach', 'goto', 'if', 'implicit', 'in', 'int', 'interface', 'internal', 'is', 'lock', 'long', 'namespace', 'new', 'null', 'object', 'operator', 'out', 'override', 'params', 'private', 'protected', 'public', 'readonly', 'ref', 'return', 'sbyte', 'sealed', 'short', 'sizeof', 'stackalloc', 'static', 'string', 'struct', 'switch', 'this', 'throw', 'true', 'try', 'typeof', 'uint', 'ulong', 'unchecked', 'unsafe', 'ushort', 'using', 'virtual', 'void', 'volatile', 'while', 'add', 'alias', 'async', 'await', 'dynamic', 'get', 'global', 'init', 'partial', 'remove', 'required', 'set', 'value', 'var', 'when', 'where', 'yield', 'record', 'scoped', 'file', 'nint', 'nuint']),
};

function sanitize(name) {
  let n = name.replace(/[^_0-9A-Za-z]/g, '');
  if (!n) n = 'op';
  if (!/^[_A-Za-z]/.test(n)) n = `_${n}`;
  if (n.startsWith('__')) n = n.slice(1);
  return n;
}

/** C#/Java-friendly PascalCase conversion of snake_case identifiers. */
function pascalCase(name) {
  return name
    .split('_')
    .filter(Boolean)
    .map((part) => {
      if (/^[0-9]/.test(part)) return `_${part}`;
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join('');
}

function buildNameMap(ops) {
  const map = new Map(); // opId -> { ts, py, php, java, cs }
  const used = { ts: new Set(), py: new Set(), php: new Set(), java: new Set(), cs: new Set() };
  const pick = (base, lang, pascal) => {
    let name = pascal ? pascalCase(base) : base;
    if (!/^[_A-Za-z]/.test(name)) name = `_${name}`;
    if (KEYWORDS[lang].has(name)) name = `${name}_`;
    let candidate = name;
    let i = 2;
    while (used[lang].has(candidate)) {
      candidate = `${name}_${i}`;
      i += 1;
    }
    used[lang].add(candidate);
    return candidate;
  };
  for (const op of ops) {
    const base = sanitize(op.id);
    map.set(op.id, {
      ts: pick(base, 'ts', false),
      py: pick(base, 'py', false),
      php: pick(base, 'php', false),
      java: pick(base, 'java', false),
      cs: pick(base, 'cs', true),
    });
  }
  return map;
}

/* ------------------------------------------------------------------ *
 * 3. Per-language emitters.
 * ------------------------------------------------------------------ */
function headerComment(lang) {
  const lines = [
    'GENERATED FILE — DO NOT EDIT BY HAND.',
    'Regenerate with:   npm --prefix backend run sdk:generate',
    'Verify in CI with: npm --prefix backend run sdk:check',
    '',
    'Derived from backend/docs/windels-platform.openapi.yaml (itself derived',
    'from the Express router tree). One method per REST operation, named from',
    'its operationId. Operations whose OpenAPI shapes are untyped',
    '(x-schema-derived: false) accept/return untyped values.',
  ];
  const prefix = {
    ts: '// ',
    py: '# ',
    php: '// ',
    java: '// ',
    cs: '// ',
  }[lang];
  return lines.map((l) => prefix + l).join('\n');
}

function docLines(op) {
  const auth = op.installation ? `${op.installation} (installation signing not included in the generic client)` : op.requiresAuth ? 'requires bearer JWT (tenant scoping server-side via RLS)' : 'public endpoint (no bearer token required)';
  return `${op.method} ${op.route} · operationId: ${op.id} · ${auth}`;
}

/* ---------- TypeScript ---------- */
function emitTypescript(ops, names) {
  const out = [headerComment('ts'), '', 'import { WmpcClient } from \'./runtime.js\';', '', 'export class WmpcOperations {', '  constructor(private readonly client: WmpcClient) {}', ''];
  for (const op of ops) {
    const name = names.get(op.id).ts;
    const args = [...op.pathParams.map((p) => `${p}: string`), ...(op.hasBody ? ['body: Record<string, unknown>'] : [])];
    const opts = [`method: '${op.method}'`];
    if (op.pathParams.length) opts.push(`pathParams: { ${op.pathParams.join(', ')} }`);
    if (op.queryParams.length) {
      const q = op.queryParams.map((p) => `${JSON.stringify(p.name)}${p.required ? "" : "?"}: string | number | boolean`).join(', ');
      args.push(`query${op.queryParams.some(p => p.required) ? '' : '?'}: { ${q} }`);
      opts.push('query');
    }
    if (op.hasBody) opts.push('body');
    out.push(`  /** ${docLines(op)} */`);
    out.push(`  async ${name}(${args.join(', ')}): Promise<unknown> {`);
    out.push(`    return this.client.request('${op.route}', { ${opts.join(', ')} });`);
    out.push('  }');
    out.push('');
  }
  out.push('}');
  return out.join('\n');
}

/* ---------- Python ---------- */
function emitPython(ops, names) {
  const out = [headerComment('py'), '', 'from typing import Any', '', 'from ._runtime import WmpcClient', '', 'class WmpcOperations:', '    """One method per WMPC REST operation (derived from the OpenAPI document)."""', '', '    def __init__(self, client: WmpcClient) -> None:', '        self._client = client', ''];
  for (const op of ops) {
    const name = names.get(op.id).py;
    const args = [...op.pathParams.map((p) => `${p}: str`), ...(op.hasBody ? ['body: object'] : [])];
    const call = [`"${op.method}"`, `"${op.route}"`];
    if (op.pathParams.length) call.push(`path_params={${op.pathParams.map((p) => `"${p}": ${p}`).join(', ')}}`);
    if (op.queryParams.length) { args.push('query: Any = None'); call.push('query=query'); }
    if (op.hasBody) call.push('body=body');
    out.push(`    def ${name}(${['self', ...args].join(', ')}) -> object:`);
    out.push(`        """${docLines(op)}"""`);
    out.push(`        return self._client.request(${call.join(', ')})`);
    out.push('');
  }
  return out.join('\n');
}

/* ---------- PHP ---------- */
function emitPhp(ops, names) {
  const out = ['<?php', '', headerComment('php'), '', 'namespace Windels\\Wmpc;', '', 'final class WmpcOperations', '{', '    public function __construct(private WmpcClient $client) {}', ''];
  for (const op of ops) {
    const name = names.get(op.id).php;
    const args = [...op.pathParams.map((p) => `string $${p}`), ...(op.hasBody ? ['array $body'] : [])];
    const call = [`'${op.method}'`, `'${op.route}'`];
    if (op.pathParams.length) call.push(`[${op.pathParams.map((p) => `'${p}' => $${p}`).join(', ')}]`);
    if (op.queryParams.length) { args.push('array $query = []'); call.push('query: $query'); }
    if (op.hasBody) call.push('body: $body');
    out.push(`    /** ${docLines(op)} */`);
    out.push(`    public function ${name}(${args.join(', ')}): mixed`);
    out.push('    {');
    out.push(`        return $this->client->request(${call.join(', ')});`);
    out.push('    }');
    out.push('');
  }
  out.push('}');
  return out.join('\n');
}

/* ---------- Java ---------- */
function emitJava(ops, names) {
  const out = [headerComment('java'), '', 'package com.windels.wmpc.sdk;', '', 'import java.util.Map;', '', 'public final class WmpcOperations', '{', '    private final WmpcClient client;', '', '    public WmpcOperations(WmpcClient client)', '    {', '        this.client = client;', '    }', ''];
  for (const op of ops) {
    const name = names.get(op.id).java;
    const args = [...op.pathParams.map((p) => `String ${p}`), ...(op.hasBody ? ['String body'] : [])];
    const pathP = op.pathParams.length
      ? `WmpcClient.of(${op.pathParams.map(p => `"${p}", ${p}`).join(', ')})`
      : 'Map.of()';
    if (op.queryParams.length) args.push('Map<String, Object> query');
    const queryP = op.queryParams.length ? 'query == null ? Map.of() : query' : 'Map.of()';
    const bodyP = op.hasBody ? 'body' : 'null';
    out.push(`    /** ${docLines(op)} */`);
    out.push(`    public Object ${name}(${args.join(', ')})`);
    out.push('    {');
    out.push(`        return client.request("${op.method}", "${op.route}", ${pathP}, ${queryP}, ${bodyP});`);
    out.push('    }');
    out.push('');
  }
  out.push('}');
  return out.join('\n');
}

/* ---------- C# ---------- */
function emitCs(ops, names) {
  // C# reserved identifiers like {ref} need escaping in code, never on the wire.
  const identifier = (p) => p === 'ref' ? '@ref' : p;
  const out = [headerComment('cs'), '', 'using System;', 'using System.Collections.Generic;', 'using System.Threading.Tasks;', '', 'namespace Windels.Wmpc;', '', 'public sealed class WmpcOperations', '{', '    private readonly WmpcClient _client;', '', '    public WmpcOperations(WmpcClient client)', '    {', '        _client = client;', '    }', ''];
  for (const op of ops) {
    const name = names.get(op.id).cs;
    const args = [...op.pathParams.map((p) => `string ${identifier(p)}`), ...(op.hasBody ? ['object? body'] : [])];
    const call = [`"${op.method}"`, `"${op.route}"`];
    if (op.pathParams.length) call.push(`new Dictionary<string, object?> { ${op.pathParams.map((p) => `["${p}"] = ${identifier(p)}`).join(', ')} }`);
    if (op.queryParams.length) { args.push('Dictionary<string, object?>? query = null'); call.push('query: query'); }
    if (op.hasBody) call.push('body: body');
    out.push(`    /// <summary>${docLines(op)}</summary>`);
    out.push(`    public Task<object?> ${name}(${args.join(', ')}) =>`);
    out.push(`        _client.Request(${call.join(', ')});`);
    out.push('');
  }
  out.push('}');
  return out.join('\n');
}

/* ---------- GENERATED.md ---------- */
function emitGeneratedMd(lang, ops, sourceSha) {
  const label = { ts: 'TypeScript', py: 'Python', php: 'PHP', java: 'Java', cs: '.NET (C#)' }[lang];
  const gets = ops.filter((o) => o.method === 'GET').length;
  const mutations = ops.length - gets;
  return [
    '# WMPC SDK — TypeScript'.replace('TypeScript', label),
    '',
    'Generated artifact (STEP 217 / STEP 222) — do not edit by hand.',
    '',
    `- Language: ${label}`,
    `- Operations: ${ops.length} (${gets} queries / ${mutations} mutations)`,
    `- Source: \`backend/docs/windels-platform.openapi.yaml\` (sha256 \`${sourceSha.slice(0, 16)}…\`)`,
    `- Regenerate: \`npm --prefix backend run sdk:generate\``,
    `- Verify in CI: \`npm --prefix backend run sdk:check\``,
    '',
    '## Honest derivation notes',
    '',
    '- One method per REST operation, named from its `operationId`.',
    '- Operations whose OpenAPI shapes are not hand-authored (`x-schema-derived: false`)',
    '  accept/return untyped values (`Record<string, unknown>` / `object` / `mixed` /',
    '  `Object` / `object?`) — the untyped gap is preserved, never papered over.',
    '- Auth: the client attaches `Authorization: Bearer <token>` and `X-Tenant-ID` when',
    '  configured. Tenant scoping is enforced server-side by PostgreSQL row-level security.',
    '- The runtime (request building, error handling) is hand-written and committed; only',
    '  the operations file is generated.',
    '',
  ].join('\n');
}

/* ------------------------------------------------------------------ *
 * 4. Build + write / check.
 * ------------------------------------------------------------------ */
function main() {
  const openapi = parseYaml(readFileSync(OPENAPI_FILE, 'utf8'));
  const ops = collectOperations(openapi);
  const names = buildNameMap(ops);
  const sourceSha = createHash('sha256').update(readFileSync(OPENAPI_FILE, 'utf8')).digest('hex');

  const generated = [
    { rel: 'typescript/src/operations.ts', content: emitTypescript(ops, names) },
    { rel: 'python/wmpc/operations.py', content: emitPython(ops, names) },
    { rel: 'php/src/WmpcOperations.php', content: emitPhp(ops, names) },
    { rel: 'java/src/main/java/com/windels/wmpc/sdk/WmpcOperations.java', content: emitJava(ops, names) },
    { rel: 'dotnet/src/WmpcOperations.cs', content: emitCs(ops, names) },
    { rel: 'typescript/GENERATED.md', content: emitGeneratedMd('ts', ops, sourceSha) },
    { rel: 'python/GENERATED.md', content: emitGeneratedMd('py', ops, sourceSha) },
    { rel: 'php/GENERATED.md', content: emitGeneratedMd('php', ops, sourceSha) },
    { rel: 'java/GENERATED.md', content: emitGeneratedMd('java', ops, sourceSha) },
    { rel: 'dotnet/GENERATED.md', content: emitGeneratedMd('cs', ops, sourceSha) },
  ];

  if (process.argv.includes('--check')) {
    let stale = false;
    for (const { rel, content } of generated) {
      const p = path.join(SDK_DIR, rel);
      if (!existsSync(p)) {
        console.error(`❌ CHECK FAILED — sdk/${rel} is missing. Run sdk:generate.`);
        stale = true;
        continue;
      }
      if (readFileSync(p, 'utf8') !== content) {
        console.error(`❌ CHECK FAILED — sdk/${rel} is out of date. Run sdk:generate.`);
        stale = true;
      }
    }
    if (stale) process.exit(1);
    console.log(`✅ CHECK PASSED — SDKs in sync (${ops.length} operations × 5 languages).`);
    return;
  }

  for (const { rel, content } of generated) {
    const p = path.join(SDK_DIR, rel);
    mkdirSync(path.dirname(p), { recursive: true });
    writeFileSync(p, content);
  }
  console.log(`✅ Wrote SDK operations for ${ops.length} operations × 5 languages into sdk/`);
  console.log('   (typescript, python, php, java, dotnet)');
}

main();