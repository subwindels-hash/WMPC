// Load .env before any other module runs. In ES modules, all static `import`
// statements are hoisted above executable code, so putting dotenv.config() at
// the top of index.ts still runs AFTER every imported module's top-level
// initialization (including the Prisma client factory in config/database.ts,
// which reads DATABASE_URL). This tiny module performs the load itself and
// is imported first by index.ts so .env values are available to every other
// module.
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });
