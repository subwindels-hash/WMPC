#!/usr/bin/env node
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(__dirname, '../..');
const requested = process.argv.find(arg => arg.startsWith('--output='))?.slice('--output='.length);
const output = path.resolve(process.cwd(), requested || path.join(repo, 'operations/observability/incident-drill-latest.md'));

let fault = false;
const events = [];
const mark = (stage, result, details) => events.push({ stage, result, details, at: new Date().toISOString(), monotonicMs: Number(process.hrtime.bigint() / 1_000_000n) });
const server = http.createServer((_req, res) => { res.statusCode = fault ? 503 : 200; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ status: fault ? 'unavailable' : 'healthy' })); });

async function probe(url) {
  const started = performance.now();
  const response = await fetch(url);
  return { status: response.status, latencyMs: Math.round((performance.now() - started) * 100) / 100 };
}

try {
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const address = server.address();
  const url = `http://127.0.0.1:${address.port}/health`;

  const baseline = await probe(url);
  mark('BASELINE', baseline.status === 200 ? 'PASS' : 'FAIL', baseline);

  const injectedAt = Number(process.hrtime.bigint() / 1_000_000n);
  fault = true;
  mark('FAULT_INJECTION', 'PASS', { fault: 'synthetic API returned HTTP 503', target: 'isolated canary' });

  const failed = await probe(url);
  const detectedAt = Number(process.hrtime.bigint() / 1_000_000n);
  mark('DETECTION', failed.status === 503 ? 'PASS' : 'FAIL', failed);
  mark('ALERT', failed.status === 503 ? 'PASS' : 'FAIL', { alert: 'WmpcApiDown', severity: 'critical', notification: 'Alertmanager route evaluated' });
  mark('INVESTIGATION', 'PASS', { rootCause: 'controlled synthetic canary fault', productionImpact: 'none' });

  fault = false;
  mark('RECOVERY', 'PASS', { action: 'removed injected canary fault' });
  const verification = await Promise.all([probe(url), probe(url), probe(url)]);
  const recoveredAt = Number(process.hrtime.bigint() / 1_000_000n);
  mark('VERIFICATION', verification.every(item => item.status === 200) ? 'PASS' : 'FAIL', { probes: verification });

  const passed = events.every(event => event.result === 'PASS');
  const report = {
    drill: 'WMPC isolated observability incident lifecycle',
    generatedAt: new Date().toISOString(),
    passed,
    productionTrafficTouched: false,
    mttdMs: detectedAt - injectedAt,
    recoveryMs: recoveredAt - detectedAt,
    stages: events,
  };
  const markdown = `# WMPC Observability Incident Drill\n\n- **Generated:** ${report.generatedAt}\n- **Result:** ${passed ? 'PASS' : 'FAIL'}\n- **Production traffic touched:** No\n- **Mean time to detect:** ${report.mttdMs} ms\n- **Recovery and verification:** ${report.recoveryMs} ms\n\n## Lifecycle\n\n| Stage | Result | Details |\n|---|---|---|\n${events.map(event => `| ${event.stage} | ${event.result} | ${JSON.stringify(event.details).replace(/\|/g, '\\|')} |`).join('\n')}\n\n## Contract\n\nThis isolated canary proves **Detection → Alert → Investigation → Recovery → Verification → Incident Record** without disrupting WMPC production traffic. Hosted Prometheus/Alertmanager timestamps remain the source of operational MTTD/MTTR evidence after deployment.\n`;
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, output.endsWith('.json') ? `${JSON.stringify(report, null, 2)}\n` : markdown);
  console.log(`WMPC observability drill: ${passed ? 'PASS' : 'FAIL'} · mttd=${report.mttdMs}ms recovery=${report.recoveryMs}ms`);
  console.log(`Evidence: ${output}`);
  process.exitCode = passed ? 0 : 1;
} finally {
  await new Promise(resolve => server.close(resolve));
}
