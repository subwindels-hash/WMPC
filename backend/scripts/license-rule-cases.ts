// Generate promtool inputs outside the rule_files glob. Only the fixture series
// are generated; the expected alert labels and thresholds are independent.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { stringify } from 'yaml';
import { signals } from './license-health.js';

const rule = resolve(__dirname, '../../infra/observability/prometheus/licensing/alerts.yml');
const common = { service: 'licensing', team: 'operations' };
const runbook = 'docs/licensing/deployment.md#stateful-licensing-alerts';
const stale = {
  exp_labels: { ...common, severity: 'critical' },
  exp_annotations: {
    summary: 'Licensing monitoring is missing, incomplete or stale. Do not infer recovery.',
    runbook,
  },
};
function freshness(seconds: number, firing: boolean) {
  return { eval_time: `${seconds}s`, alertname: 'WmpcLicenseMonitoringStale', exp_alerts: firing ? [stale] : [] };
}
function incident(seconds: number, severity?: string) {
  return {
    eval_time: `${seconds}s`,
    alertname: 'WmpcLicenseIncident',
    exp_alerts: severity
      ? [
          {
            exp_labels: { ...common, signal: 'hooks', severity },
            exp_annotations: { summary: 'Licensing hooks: 2 active incidents', runbook },
          },
        ]
      : [],
  };
}

// 17 samples at 15-second intervals, including t=0 and t=240.
function inputs(overrides: Record<string, string> = {}) {
  const values: Record<string, string> = {
    published_seconds: '0+15x16',
    oldest_poll_seconds: '0+15x16',
    monitored: '2x16',
    reporting: '2x16',
  };
  for (const signal of signals)
    for (const severity of ['critical', 'warning']) {
      values[`incidents{signal="${signal}",severity="${severity}"}`] = '0x16';
    }
  return Object.entries({ ...values, ...overrides })
    .filter(([, v]) => v !== '')
    .map(([metric, samples]) => ({
      series:
        'wmpc_license_' + (metric.includes('{') ? metric.replace('{', '{job="node",') : `${metric}{job="node"}`),
      values: samples,
    }));
}
const warning = 'incidents{signal="hooks",severity="warning"}';
const critical = 'incidents{signal="hooks",severity="critical"}';
const pendingThenFiring = [freshness(15, false), freshness(30, true)];
// Evaluate the actual provisioned expressions against distinguishable values.
// Promtool compares both the result labels and values, not just query syntax.
const dashboard = JSON.parse(
  readFileSync(resolve(__dirname, '../../infra/observability/grafana/dashboards/wmpc-licensing.json'), 'utf8'),
);
function sample(labels: string, value: number) {
  return { labels, value };
}
function gauge(name: string, value: number, labels = '') {
  return sample(`wmpc_license_${name}{job="node"${labels}}`, value);
}
const expected: Record<string, ReturnType<typeof sample>[]> = {
  '1A': [sample('{}', 45)],
  '2A': [sample('{}', 15)],
  '3A': [gauge('monitored', 8)],
  '3B': [gauge('reporting', 8)],
  '4A': [gauge('affected', 5)],
  '5A': [gauge('recovering', 1)],
  '6A': [sample('{}', 2)],
  '7A': signals.map((signal) =>
    sample(`{signal="${signal}"}`, signal === 'hooks' ? 3 : signal === 'integrity' ? 2 : 0),
  ),
  '8A': [sample('{severity="critical"}', 2), sample('{severity="warning"}', 3)],
  '9A': [
    gauge('due', 4, ',queue="hooks"'),
    gauge('due', 9, ',queue="notices"'),
    gauge('due', 7, ',queue="support"'),
  ],
  '10A': [
    gauge('delivery_errors_15m', 6, ',reason="busy"'),
    gauge('delivery_errors_15m', 11, ',reason="unavailable"'),
  ],
};
function panelTests() {
  const remaining = new Set(Object.keys(expected));
  const tests = [];
  for (const panel of dashboard.panels)
    for (const target of panel.targets) {
      const key = `${panel.id}${target.refId}`;
      if (!remaining.delete(key) || !target.expr || target.hide) throw Error('Unexpected dashboard target ' + key);
      tests.push({ expr: target.expr, eval_time: '60s', exp_samples: expected[key] });
    }
  if (remaining.size) throw Error('Missing dashboard targets');
  return tests;
}
export const cases = {
  rule_files: [rule],
  evaluation_interval: '15s',
  tests: [
    {
      name: 'dashboard panel results',
      input_series: inputs({
        published_seconds: '45x4',
        oldest_poll_seconds: '15x4',
        monitored: '8x4',
        reporting: '8x4',
        affected: '5x4',
        recovering: '1x4',
        [warning]: '3x4',
        'incidents{signal="integrity",severity="critical"}': '2x4',
        'due{queue="hooks"}': '4x4',
        'due{queue="notices"}': '9x4',
        'due{queue="support"}': '7x4',
        'delivery_errors_15m{reason="busy"}': '6x4',
        'delivery_errors_15m{reason="unavailable"}': '11x4',
      }),
      promql_expr_test: panelTests(),
    },
    {
      name: 'warning, escalation and recovery',
      input_series: inputs({ [warning]: '0 2 0 0', [critical]: '0 0 2 0' }),
      alert_rule_test: [
        incident(0),
        incident(15, 'warning'),
        incident(30, 'critical'),
        incident(45),
        freshness(45, false),
      ],
    },
    { name: 'no exporter', input_series: [], alert_rule_test: pendingThenFiring },
    {
      name: 'incomplete roster recovers',
      input_series: inputs({ reporting: '1 1 1 2' }),
      alert_rule_test: [...pendingThenFiring, freshness(45, false)],
    },
    {
      name: 'missing severity series',
      input_series: inputs({ [critical]: '' }),
      alert_rule_test: pendingThenFiring,
    },
    ...['published_seconds', 'oldest_poll_seconds'].flatMap((key) => [
      { name: `${key} missing`, input_series: inputs({ [key]: '' }), alert_rule_test: pendingThenFiring },
      {
        name: `${key} frozen`,
        input_series: inputs({ [key]: '0x16' }),
        alert_rule_test: [freshness(180, false), freshness(210, false), freshness(225, true)],
      },
      {
        name: `${key} future clock`,
        input_series: inputs({ [key]: '31+15x16' }),
        alert_rule_test: pendingThenFiring,
      },
      {
        name: `${key} allowed skew`,
        input_series: inputs({ [key]: '30+15x16' }),
        alert_rule_test: [freshness(60, false)],
      },
    ]),
  ],
};
if (require.main === module)
  process.stdout.write(stringify(cases, { aliasDuplicateObjects: false, lineWidth: 0 }));
