import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { buildSchema } from 'graphql';
import { parse as parseYaml } from 'yaml';
import { describe, expect, it } from 'vitest';

/**
 * Guards for the generated GraphQL schema (STEP 201 / STEP 222 artifact).
 *
 * The schema is derived from two committed, drift-guarded sources:
 *   - prisma/schema.prisma                (type system)
 *   - docs/windels-platform.openapi.yaml  (operation surface)
 *
 * The failure modes that matter are DRIFT in either direction:
 *   - a model/enum is added or renamed and the SDL is not regenerated;
 *   - a REST operation is added/removed/renamed and the SDL no longer mirrors
 *     the API surface;
 *   - the SDL becomes invalid GraphQL (would break every consumer).
 */
const root = path.resolve(__dirname, '..');
const gqlPath = path.join(root, 'docs', 'windels-platform.graphql');
const schemaPath = path.join(root, 'prisma', 'schema.prisma');
const openapiPath = path.join(root, 'docs', 'windels-platform.openapi.yaml');

const MODEL_RE = /^model\s+([A-Za-z_][A-Za-z0-9_]*)\s*\{/gm;
const ENUM_RE = /^enum\s+([A-Za-z_][A-Za-z0-9_]*)\s*\{/gm;

function readGql() {
  return fs.readFileSync(gqlPath, 'utf8');
}

function loadSchema() {
  return buildSchema(readGql());
}

describe('GraphQL schema (STEP 201/222, derived)', () => {
  it('is committed and parses as valid GraphQL SDL with Query + Mutation roots', () => {
    expect(fs.existsSync(gqlPath)).toBe(true);
    const schema = loadSchema(); // throws on invalid SDL / duplicate fields
    expect(schema.getQueryType()).toBeTruthy();
    expect(schema.getMutationType()).toBeTruthy();
    // custom scalars declared for the Prisma-native types
    for (const scalar of ['DateTime', 'JSON', 'Decimal', 'BigInt', 'Bytes']) {
      expect(schema.getType(scalar), `scalar ${scalar}`).toBeTruthy();
    }
  });

  it('covers the full domain model — every Prisma model and enum becomes a type', () => {
    const schema = loadSchema();
    const prisma = fs.readFileSync(schemaPath, 'utf8');
    const models = [...prisma.matchAll(MODEL_RE)].map((m) => m[1]);
    const enums = [...prisma.matchAll(ENUM_RE)].map((m) => m[1]);
    expect(models.length).toBeGreaterThan(600); // the platform is large; guards against truncation
    for (const name of models) {
      expect(schema.getType(name), `model type ${name}`).toBeTruthy();
    }
    for (const name of enums) {
      expect(schema.getType(name), `enum type ${name}`).toBeTruthy();
    }
    // relations are preserved — spot-check a connected core model
    const user = schema.getType('User');
    expect(user).toBeTruthy();
    expect(Object.keys(user.getFields()).length).toBeGreaterThan(5);
  });

  it('mirrors the REST surface — every OpenAPI operation is exactly one field', () => {
    const schema = loadSchema();
    const openapi = parseYaml(fs.readFileSync(openapiPath, 'utf8'));
    const queryFields = Object.keys(schema.getQueryType().getFields());
    const mutationFields = Object.keys(schema.getMutationType().getFields());
    const methods = ['get', 'post', 'put', 'patch', 'delete'];
    let gets = 0;
    let mutations = 0;
    for (const pathItem of Object.values(openapi.paths ?? {})) {
      for (const method of methods) {
        if (!pathItem?.[method]) continue;
        if (method === 'get') gets += 1;
        else mutations += 1;
      }
    }
    expect(queryFields.length).toBe(gets);
    expect(mutationFields.length).toBe(mutations);
    expect(queryFields.length + mutationFields.length).toBeGreaterThan(1000);
  });

  it('types path/query parameters as arguments and request bodies as input', () => {
    const schema = loadSchema();
    const field = schema.getQueryType().getFields().abTest_get_id;
    expect(field).toBeTruthy();
    const arg = field.args.find((a) => a.name === 'id');
    expect(arg).toBeTruthy();
    expect(String(arg.type)).toBe('String!');
    // a mutation with a request body carries an `input: JSON` argument
    const withBody = schema.getMutationType().getFields().abTest_post_;
    expect(withBody).toBeTruthy();
    expect(withBody.args.find((a) => a.name === 'input')).toBeTruthy();
  });

  it('is regenerable and in sync with schema + OpenAPI (--check)', () => {
    expect(() =>
      execFileSync('node', ['scripts/generate-graphql.mjs', '--check'], {
        cwd: root,
        stdio: 'pipe',
      }),
    ).not.toThrow();
  });
});
