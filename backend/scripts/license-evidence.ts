/** Offline consistency check only. No network, mutations or promotion action. */
import { createHash } from 'node:crypto';
import { readFileSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { inspect, finish, run } from './license-inspection.js';
import { rollback } from './license-rollback.js';

export function reviewEvidence(
  directory: string,
  env: NodeJS.ProcessEnv,
  now = Date.now(),
  scope?: { tenantId: number; productId: number },
) {
  const review = inspect(
    (name) => {
      const file = join(directory, name + '.json');
      const info = lstatSync(file);
      if (!info.isFile() || info.size > 1024 * 1024) throw Error();
      const bytes = readFileSync(file);
      return { hash: createHash('sha256').update(bytes).digest('hex'), text: bytes.toString('utf8') };
    },
    env,
    now,
    scope,
  );
  return finish(review, createHash('sha256').update(review.manifest).digest('hex'), env);
}

if (require.main === module) {
  const directory = process.argv[2];
  if (!directory || process.argv.length !== 3) {
    console.error('Expected a staging artifact directory');
    process.exitCode = 2;
  } else if (directory === '--rollback-schema') {
    console.log(JSON.stringify(z.toJSONSchema(rollback), null, 2));
  } else if (directory === '--schema') {
    console.log(JSON.stringify(z.toJSONSchema(run), null, 2));
  } else {
    const result = reviewEvidence(directory, process.env);
    console.log(JSON.stringify(result));
    if (result.blockers.length) process.exitCode = 1;
  }
}
