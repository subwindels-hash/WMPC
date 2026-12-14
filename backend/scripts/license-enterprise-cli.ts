import { readFileSync, lstatSync } from 'node:fs';
import { evaluate, faults, simulate, type Fault } from './license-enterprise.js';

const args = process.argv.slice(2);
try {
  if (!args.length) {
    const runs = (Object.keys(faults) as Fault[]).map((fault) => ({ fault, ...evaluate(simulate(fault)) }));
    const passed = runs.every(
      (r) => r.matched === (r.fault === 'clean') && !r.failures.includes('invalid_evidence'),
    );
    console.log(
      JSON.stringify(
        {
          profile: 'enterprise-matrix-v1',
          environment: 'SANDBOX',
          productionAuthorized: false,
          passed,
          runs,
        },
        null,
        2,
      ),
    );
    if (!passed) process.exitCode = 1;
  } else if (args.length === 2 && args[0] === 'sample' && Object.hasOwn(faults, args[1])) {
    console.log(JSON.stringify(simulate(args[1] as Fault), null, 2));
  } else if (args.length === 2 && args[0] === 'check') {
    const info = lstatSync(args[1]);
    if (!info.isFile() || info.size > 32768) throw Error();
    const report = evaluate(JSON.parse(readFileSync(args[1], 'utf8')));
    console.log(JSON.stringify(report, null, 2));
    if (!report.matched) process.exitCode = 1;
  } else throw Error();
} catch {
  console.error(
    'Enterprise simulation unavailable. Use no arguments, sample <scenario>, or check <fixture.json>.',
  );
  process.exitCode = 2;
}
