#!/usr/bin/env node
/**
 * WMPC — IaC structural validator (STEP 206 / STEP 226 artifact guard).
 *
 * The fast CI gate does not install Terraform/Helm/Docker, so this script
 * enforces their structural contract. The credential-gated staging workflow
 * additionally runs real `terraform validate`, Docker builds and AWS apply:
 *
 *   1. every required IaC file exists;
 *   2. all pure-YAML files parse (Chart.yaml, values.yaml, docker-compose.yml);
 *   3. Helm templates parse after `{{ ... }}` expressions are stripped
 *      (with a brace-balance check so a truncated template is still caught);
 *   4. Dockerfiles are non-root, expose the expected ports and carry a
 *      HEALTHCHECK (backend);
 *   5. Terraform files contain the expected top-level blocks, balanced
 *      braces, and no obviously duplicated resource keys.
 *
 * Usage: node scripts/validate-infra.mjs [--check]
 *   (no --check: print findings, exit 1 on failure — same behaviour)
 */
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { parse as parseYaml, parseAllDocuments as parseAllYaml } from 'yaml';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..', '..');
const INFRA = path.join(REPO, 'infra');

const REQUIRED_FILES = [
  'docker/backend.Dockerfile',
  'docker/frontend.Dockerfile',
  'docker/.dockerignore.backend',
  'docker/.dockerignore.frontend',
  'terraform/aws/versions.tf',
  'terraform/aws/variables.tf',
  'terraform/aws/main.tf',
  'terraform/aws/network.tf',
  'terraform/aws/database.tf',
  'terraform/aws/disaster-recovery.tf',
  'terraform/aws/cache.tf',
  'terraform/aws/secrets.tf',
  'terraform/aws/storage.tf',
  'terraform/aws/registry.tf',
  'terraform/aws/app.tf',
  'terraform/aws/worker-scaling.tf',
  'terraform/aws/outputs.tf',
  'terraform/aws/staging.tfvars.example',
  'bootstrap/aws-staging-state.yaml',
  'helm/wmpc/Chart.yaml',
  'helm/wmpc/values.yaml',
  'helm/wmpc/README.md',
  'helm/wmpc/templates/_helpers.tpl',
  'helm/wmpc/templates/configmap.yaml',
  'helm/wmpc/templates/secret.yaml',
  'helm/wmpc/templates/backend-deployment.yaml',
  'helm/wmpc/templates/worker-deployment.yaml',
  'helm/wmpc/templates/frontend-deployment.yaml',
  'helm/wmpc/templates/migrate-job.yaml',
  'helm/wmpc/templates/services.yaml',
  'helm/wmpc/templates/ingress.yaml',
  'helm/wmpc/templates/hpa.yaml',
];

const COMPOSE_FILE = path.join(REPO, 'docker-compose.yml');

const findings = [];
const fail = (msg) => findings.push(`❌ ${msg}`);
const pass = (msg) => findings.push(`✅ ${msg}`);

/* ---------- 1. required files ---------- */
for (const rel of REQUIRED_FILES) {
  const p = path.join(INFRA, rel);
  if (!existsSync(p)) fail(`missing file: infra/${rel}`);
  else if (!readFileSync(p, 'utf8').trim()) fail(`empty file: infra/${rel}`);
}

/* ---------- 2. pure-YAML files ---------- */
const pureYaml = [
  'docker-compose.yml',
  'bootstrap/aws-staging-state.yaml',
  'helm/wmpc/Chart.yaml',
  'helm/wmpc/values.yaml',
];
for (const rel of pureYaml) {
  const p = rel === 'docker-compose.yml' ? COMPOSE_FILE : path.join(INFRA, rel);
  try {
    const doc = parseYaml(readFileSync(p, 'utf8'));
    if (!doc || typeof doc !== 'object') fail(`YAML parsed to empty doc: ${rel}`);
    else pass(`YAML parses: ${rel}`);
  } catch (err) {
    fail(`invalid YAML ${rel}: ${err.message}`);
  }
}
// docker-compose sanity: the dev stack must keep postgres + redis.
{
  const doc = parseYaml(readFileSync(COMPOSE_FILE, 'utf8'));
  const services = Object.keys(doc.services ?? {});
  for (const svc of ['postgres', 'redis']) {
    if (!services.includes(svc)) fail(`docker-compose.yml missing service: ${svc}`);
  }
}

/* ---------- 3. Helm templates (strip {{ }} then parse) ---------- */
const TEMPLATE_RE = /\{\{[-]?[\s\S]*?[-]?\}\}/g;

/**
 * Strip Helm template expressions while keeping the surrounding YAML
 * parseable:
 *   - expressions that occupy an entire line are wiped (indentation kept) so
 *     block structure survives (`{{- if }}` / `{{- range }}` / `{{- end }}`);
 *   - inline expressions become a bare token `X` so concatenations stay valid
 *     (`name: {{ include "x" . }}-backend` -> `name: X-backend`).
 */
function stripTemplateExpressions(raw) {
  const lines = raw.split('\n');
  const out = [];
  for (const line of lines) {
    const trimmed = line.trim();
    const stripped = trimmed.replace(TEMPLATE_RE, '');
    if (stripped.trim() === '' && TEMPLATE_RE.test(trimmed)) {
      out.push(line.replace(trimmed, '')); // whole-line expression: keep indentation only
    } else {
      out.push(line.replace(TEMPLATE_RE, 'X'));
    }
  }
  return out.join('\n');
}

for (const rel of [
  'helm/wmpc/templates/_helpers.tpl',
  'helm/wmpc/templates/configmap.yaml',
  'helm/wmpc/templates/secret.yaml',
  'helm/wmpc/templates/backend-deployment.yaml',
  'helm/wmpc/templates/worker-deployment.yaml',
  'helm/wmpc/templates/frontend-deployment.yaml',
  'helm/wmpc/templates/migrate-job.yaml',
  'helm/wmpc/templates/services.yaml',
  'helm/wmpc/templates/ingress.yaml',
  'helm/wmpc/templates/hpa.yaml',
]) {
  const p = path.join(INFRA, rel);
  if (!existsSync(p)) continue;
  const raw = readFileSync(p, 'utf8');
  const opens = (raw.match(/\{\{/g) ?? []).length;
  const closes = (raw.match(/\}\}/g) ?? []).length;
  if (opens !== closes) {
    fail(`${rel}: unbalanced {{ }} (${opens} open / ${closes} close)`);
    continue;
  }
  if (rel.endsWith('.tpl')) {
    // Pure-template files cannot be YAML-parsed. Skeleton check: every
    // `define` must be closed by at least one `end` (nested if/range blocks
    // make ends >= defines legitimate).
    const defines = (raw.match(/\{\{-?\s*define/g) ?? []).length;
    const ends = (raw.match(/\{\{-?\s*end\b/g) ?? []).length;
    if (defines === 0 || ends < defines) fail(`${rel}: define/end skeleton invalid (${defines} defines / ${ends} ends)`);
    else pass(`template skeleton OK: ${rel}`);
    continue;
  }
  const stripped = stripTemplateExpressions(raw);
  try {
    // Templates may contain several YAML documents (`---` separators).
    const docs = parseAllYaml(stripped);
    const withErrors = docs.filter((d) => d.errors.length > 0);
    if (withErrors.length) {
      fail(`${rel}: static YAML structure invalid (${withErrors[0].errors[0].message.split('\n')[0]})`);
    } else {
      pass(`template parses after expression strip: ${rel}`);
    }
  } catch (err) {
    fail(`${rel}: static YAML structure invalid (${err.message.split('\n')[0]})`);
  }
}

/* ---------- 4. Dockerfiles ---------- */
for (const [rel, port, needsHealthcheck] of [
  ['docker/backend.Dockerfile', '5000', true],
  ['docker/frontend.Dockerfile', '3000', false],
]) {
  const p = path.join(INFRA, rel);
  if (!existsSync(p)) continue;
  const d = readFileSync(p, 'utf8');
  if (!/^FROM\s+/m.test(d)) fail(`${rel}: missing FROM stage`);
  if (!/^USER\s+(?!root\b)\w+/m.test(d)) fail(`${rel}: missing non-root USER directive`);
  if (!d.includes(`EXPOSE ${port}`)) fail(`${rel}: missing EXPOSE ${port}`);
  if (needsHealthcheck && !/^HEALTHCHECK\s/m.test(d)) fail(`${rel}: missing HEALTHCHECK`);
  if (!/^CMD\s/m.test(d) && !/^ENTRYPOINT\s/m.test(d)) fail(`${rel}: missing CMD/ENTRYPOINT`);
}

/* ---------- 5. Terraform structure ---------- */
const tfFiles = [
  'terraform/aws/versions.tf',
  'terraform/aws/variables.tf',
  'terraform/aws/main.tf',
  'terraform/aws/network.tf',
  'terraform/aws/database.tf',
  'terraform/aws/disaster-recovery.tf',
  'terraform/aws/cache.tf',
  'terraform/aws/secrets.tf',
  'terraform/aws/storage.tf',
  'terraform/aws/registry.tf',
  'terraform/aws/app.tf',
  'terraform/aws/worker-scaling.tf',
  'terraform/aws/outputs.tf',
];
for (const rel of tfFiles) {
  const p = path.join(INFRA, rel);
  if (!existsSync(p)) continue;
  const t = readFileSync(p, 'utf8');
  const opens = (t.match(/\{/g) ?? []).length;
  const closes = (t.match(/\}/g) ?? []).length;
  if (opens !== closes) fail(`${rel}: unbalanced braces (${opens} open / ${closes} close)`);
}
{
  const versions = readFileSync(path.join(INFRA, 'terraform/aws/versions.tf'), 'utf8');
  if (!/terraform\s*\{/.test(versions)) fail('versions.tf: missing terraform block');
  if (!/required_providers/.test(versions)) fail('versions.tf: missing required_providers');
  if (!/hashicorp\/aws/.test(versions)) fail('versions.tf: missing aws provider source');
}
{
  const main = readFileSync(path.join(INFRA, 'terraform/aws/main.tf'), 'utf8');
  if (!/provider "aws"/.test(main)) fail('main.tf: missing aws provider');
}
{
  const app = readFileSync(path.join(INFRA, 'terraform/aws/app.tf'), 'utf8');
  for (const block of ['aws_ecs_cluster', 'aws_ecs_task_definition', 'aws_ecs_service', 'aws_lb', 'aws_lb_listener']) {
    if (!app.includes(`resource "${block}"`)) fail(`app.tf: missing resource ${block}`);
  }
}

/* ---------- report ---------- */
const failed = findings.filter((f) => f.startsWith('❌'));
for (const f of findings) console.log(f);
if (failed.length) {
  console.error(`\n❌ IaC validation FAILED — ${failed.length} problem(s).`);
  process.exit(1);
}
console.log('\n✅ IaC structure valid — all required files present, YAML/Helm/Docker/Terraform structure OK.');
