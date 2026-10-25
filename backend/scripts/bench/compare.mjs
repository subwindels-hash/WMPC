// Before/after comparison for the WMPC HTTP benchmark harness.
// Usage: node scripts/bench/compare.mjs
import fs from 'node:fs';

const load = (p) => JSON.parse(fs.readFileSync(p, 'utf8')).results;
const base = load('scripts/bench/results/baseline.json');
const opt = load('scripts/bench/results/optimized.json');
const cold = load('scripts/bench/results/optimized-cold.json');

const byName = (rows) => Object.fromEntries(rows.map((r) => [r.endpoint, r]));
const o = byName(opt);
const c = byName(cold);

const table = base.map((b) => {
  const after = o[b.endpoint];
  const afterCold = c[b.endpoint];
  if (!after) return null;
  const speedup = b.warm.p95Ms / after.warm.p95Ms;
  return {
    endpoint: b.endpoint,
    base_cold_ms: Math.round(b.cold.latencyMs),
    opt_cold_ms: Math.round(afterCold.cold.latencyMs),
    base_p95_ms: Math.round(b.warm.p95Ms),
    opt_p95_ms: Math.round(after.warm.p95Ms),
    opt_p99_ms: Math.round(after.warm.p99Ms),
    p95_speedup: `${speedup.toFixed(1)}x`,
    p95_under_300: after.warm.p95Ms <= 300 ? 'yes' : 'NO',
  };
}).filter(Boolean);

console.table(table);
fs.writeFileSync('scripts/bench/results/comparison.json', JSON.stringify(table, null, 2));

const geometric = (xs) => Math.exp(xs.reduce((a, x) => a + Math.log(x), 0) / xs.length);
const speedups = base
  .filter((b) => o[b.endpoint])
  .map((b) => b.warm.p95Ms / o[b.endpoint].warm.p95Ms);
console.log(`\nGeometric-mean p95 speedup across endpoints: ${geometric(speedups).toFixed(1)}x`);
const worst = Math.max(...base.filter((b) => o[b.endpoint]).map((b) => o[b.endpoint].warm.p95Ms));
console.log(`Worst optimized warm p95: ${Math.round(worst)}ms (target <=300ms)`);
