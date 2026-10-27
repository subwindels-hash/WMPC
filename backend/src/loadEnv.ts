// Load .env before any other module runs. In ES modules, all static `import`
// statements are hoisted above executable code, so putting dotenv.config() at
// the top of index.ts still runs AFTER every imported module's top-level
// initialization (including the Prisma client factory in config/database.ts,
// which reads DATABASE_URL). This tiny module performs the load itself and
// is imported first by index.ts so .env values are available to every other
// module.
//
// The file is located by walking up from the working directory instead of
// asking the module for its own path: `backend/package.json` has no
// `"type": "module"`, so `tsc` compiles this tree to CommonJS, where
// `import.meta.url` is a hard error (TS1470). A path lookup also covers every
// way the server is started — `npm run dev`, the release gate and the
// DB-evidence runner all start in `backend/`, and a server started from the
// repository root still finds `backend/.env`. `WMPC_ENV_FILE` overrides the
// lookup, and a missing file simply means "use the process environment", which
// is how the container and `--env-file` based dev scripts run.
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

const ENV_FILE_NAMES = ['.env', path.join('backend', '.env')];

function resolveEnvFile(): string | undefined {
  const override = process.env.WMPC_ENV_FILE;
  if (override) return path.resolve(override);
  let dir = process.cwd();
  for (;;) {
    for (const name of ENV_FILE_NAMES) {
      const candidate = path.join(dir, name);
      if (fs.existsSync(candidate)) return candidate;
    }
    const parent = path.dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

const envFile = resolveEnvFile();
if (envFile) dotenv.config({ path: envFile });
