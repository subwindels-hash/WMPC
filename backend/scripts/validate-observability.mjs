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
const alertText = fs.readFileSync(path.join(root, 'infra/observability/prometheus/rules/wmpc-alerts.yml'), 'utf8');
const alerts = alertText.match(/- alert:/g)?.length ?? 0;
if (alerts < 10) fail('at least 10 actionable alert rules are required');

// Technical alerts alone cannot detect a commercial outage: the API can serve
// fast 200s while no payment succeeds and no vendor is paid. These rules are
// required, and the staleness rule is required because a dead collector must
// page rather than render a reassuring flat line.
const requiredAlerts = [
  'WmpcPaymentFailureRateHigh',
  'WmpcPaymentsAllFailing',
  'WmpcSettlementsStuck',
  'WmpcSettlementFailures',
  'WmpcRefundBacklogAging',
  'WmpcFulfilmentBacklogAging',
  'WmpcProviderDegraded',
  'WmpcProviderOutage',
  'WmpcCriticalOperationalAlerts',
  'WmpcBusinessMetricsStale',
];
for (const alert of requiredAlerts) if (!alertText.includes(`alert: ${alert}`)) fail(`missing required commerce alert ${alert}`);

// A payment-rate alert with no volume guard pages on a quiet night.
if (!/wmpc_payment_failure_rate[^\n]*wmpc_payments_total/.test(alertText)) {
  fail('WmpcPaymentFailureRateHigh must be volume-guarded against low-traffic false positives');
}
const compose = fs.readFileSync(path.join(root, 'docker-compose.yml'), 'utf8');
for (const service of ['prometheus:', 'grafana:', 'alertmanager:', 'postgres-exporter:', 'redis-exporter:', 'node-exporter:']) if (!compose.includes(service)) fail(`docker-compose missing ${service}`);
const metrics = fs.readFileSync(path.join(root, 'backend/src/services/observability.service.ts'), 'utf8');
for (const metric of ['wmpc_requests_total', 'wmpc_error_rate', 'wmpc_avg_latency_ms', 'wmpc_route_responses_total', 'wmpc_process_heap_bytes']) if (!metrics.includes(metric)) fail(`backend exporter missing ${metric}`);
const business = fs.readFileSync(path.join(root, 'backend/src/services/businessMetrics.service.ts'), 'utf8');
for (const metric of [
  'wmpc_payment_failure_rate', 'wmpc_payments_total', 'wmpc_settlements_stuck', 'wmpc_settlements_by_state',
  'wmpc_refunds_aged', 'wmpc_orders_fulfilment_aged', 'wmpc_provider_availability', 'wmpc_provider_success_rate',
  'wmpc_operational_alerts_active', 'wmpc_business_metrics_stale', 'wmpc_business_metrics_collection_errors_total',
]) if (!business.includes(metric)) fail(`business exporter missing ${metric}`);
const scrapeRoute = fs.readFileSync(path.join(root, 'backend/src/routes/observability.routes.ts'), 'utf8');
if (!scrapeRoute.includes('businessMetricsText')) fail('scrape endpoint does not expose business metrics');
const dashboardText = JSON.stringify(dashboard ?? {});
for (const metric of ['wmpc_payment_failure_rate', 'wmpc_settlements_stuck', 'wmpc_provider_availability', 'wmpc_business_metrics_stale']) {
  if (!dashboardText.includes(metric)) fail(`overview dashboard has no panel for ${metric}`);
}
if (!process.exitCode) console.log(`✅ Observability deployment valid: ${dashboard.panels.length} panels · ${alerts} alerts (incl. ${requiredAlerts.length} commerce/integrity) · 6 services · 4 exporters`);
