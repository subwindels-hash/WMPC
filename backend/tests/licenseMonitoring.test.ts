import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'yaml';
import { expect, it } from 'vitest';
import { cases } from '../scripts/license-rule-cases.js';
import { signals } from '../scripts/license-health.js';

const read = (file: string) => readFileSync(resolve(__dirname, '../../infra/observability', file), 'utf8');
const dashboard = JSON.parse(read('grafana/dashboards/wmpc-licensing.json'));

it('keeps the licensing dashboard provisionable and its panels visible without overlap', () => {
  const provider = parse(read('grafana/provisioning/dashboards/dashboards.yml')).providers[0];
  const source = parse(read('grafana/provisioning/datasources/prometheus.yml')).datasources[0];
  expect(provider.options.path).toBe('/var/lib/grafana/dashboards');
  expect(source).toMatchObject({ type: 'prometheus', uid: 'wmpc-prometheus' });
  expect(dashboard.uid).toBe('wmpc-licensing');
  expect(dashboard.panels).toHaveLength(10);
  const cells = new Set<string>();
  for (const panel of dashboard.panels) {
    expect(panel.datasource).toEqual({ type: source.type, uid: source.uid });
    const { x, y, w, h } = panel.gridPos;
    expect([x, y, w, h].every(Number.isInteger)).toBe(true);
    expect(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 24).toBe(true);
    for (let row = y; row < y + h; row++)
      for (let col = x; col < x + w; col++) {
        const cell = `${col}:${row}`;
        expect(cells.has(cell), `overlap in ${panel.title}`).toBe(false);
        cells.add(cell);
      }
  }
});

it('covers every provisioned query with native expected label and value assertions', () => {
  const panelTests = cases.tests.flatMap((test) =>
    'promql_expr_test' in test ? (test.promql_expr_test ?? []) : [],
  );
  expect(panelTests).toHaveLength(11);
  const queries = new Set<string>();
  for (const panel of dashboard.panels) {
    for (const target of panel.targets) {
      expect(target.expr).toContain('wmpc_license_');
      expect(target.expr).toContain('job="node"');
      expect(target.expr).not.toMatch(/tenant|customer|product|user_id/);
      expect(target.instant).toBe(panel.type === 'stat');
      expect(target.range).toBe(panel.type === 'timeseries');
      queries.add(target.expr);
    }
  }
  expect(queries.size).toBe(panelTests.length);
  for (const test of panelTests) {
    expect(queries.has(test.expr)).toBe(true);
    expect(test.exp_samples.length).toBeGreaterThan(0);
  }
});

it('targets only the deployed licensing rules and tracks both severities for every signal', () => {
  const rules = parse(read('prometheus/licensing/alerts.yml')).groups[0].rules;
  expect(cases.rule_files).toEqual([
    resolve(__dirname, '../../infra/observability/prometheus/licensing/alerts.yml'),
  ]);
  expect(rules[1].expr).toContain(`count(wmpc_license_incidents{job="node"}) != ${signals.length * 2}`);
  const healthy = cases.tests[0].input_series.filter((s) => s.series.startsWith('wmpc_license_incidents{'));
  expect(new Set(healthy.map((s) => s.series)).size).toBe(signals.length * 2);
  const checks = cases.tests.flatMap((test) => ('alert_rule_test' in test ? (test.alert_rule_test ?? []) : []));
  for (const rule of rules) {
    const matching = checks.filter((check) => check.alertname === rule.alert);
    expect(matching.some((check) => check.exp_alerts.length === 0)).toBe(true);
    expect(matching.some((check) => check.exp_alerts.length > 0)).toBe(true);
  }
});
