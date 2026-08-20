#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const required = [
  'infra/observability/prometheus/prometheus.yml',
  'infra/observability/prometheus/rules/wmpc-alerts.yml',
  'infra/observability/alertmanager/alertmanager.yml',
  'infra/observability/grafana/provisioning/datasources/prometheus.yml',
  'infra/observability/grafana/provisioning/dashboards/dashboards.yml',
  'infra/observability/grafana/dashboards/wmpc-overview.json',
  'docs/ops/observability-runbook.md',
];
const fail = message => { console.error(`OBSERVABILITY INVALID: ${message}`); process.exitCode = 1; };
for (const file of required) if (!fs.existsSync(path.join(root, file))) fail(`missing ${file}`);
if (process.exitCode) process.exit(process.exitCode);

for (const file of required.filter(file => file.endsWith('.yml'))) {
  try { parseYaml(fs.readFileSync(path.join(root, file), 'utf8')); } catch (error) { fail(`${file}: ${error.message}`); }
}
let dashboard;
try { dashboard = JSON.parse(fs.readFileSync(path.join(root, 'infra/observability/grafana/dashboards/wmpc-overview.json'), 'utf8')); } catch (error) { fail(`dashboard JSON: ${error.message}`); }
if ((dashboard?.panels?.length ?? 0) < 10) fail('overview dashboard must contain at least 10 panels');
const alerts = fs.readFileSync(path.join(root, 'infra/observability/prometheus/rules/wmpc-alerts.yml'), 'utf8').match(/- alert:/g)?.length ?? 0;
if (alerts < 10) fail('at least 10 actionable alert rules are required');
const compose = fs.readFileSync(path.join(root, 'docker-compose.yml'), 'utf8');
for (const service of ['prometheus:', 'grafana:', 'alertmanager:', 'postgres-exporter:', 'redis-exporter:', 'node-exporter:']) if (!compose.includes(service)) fail(`docker-compose missing ${service}`);
const metrics = fs.readFileSync(path.join(root, 'backend/src/services/observability.service.ts'), 'utf8');
for (const metric of ['wmpc_requests_total', 'wmpc_error_rate', 'wmpc_avg_latency_ms', 'wmpc_route_responses_total', 'wmpc_process_heap_bytes']) if (!metrics.includes(metric)) fail(`backend exporter missing ${metric}`);
if (!process.exitCode) console.log(`✅ Observability deployment valid: ${dashboard.panels.length} panels · ${alerts} alerts · 6 services · 4 exporters`);
