// Short-lived second HTTP process for the opt-in concurrency suite. This is not
// an application entry point: bind only to loopback on a disposable database.
import express from 'express';
import { tenantMiddleware } from '../../src/middleware/tenant.middleware.js';
import { databaseContextMiddleware } from '../../src/middleware/databaseContext.middleware.js';
import { globalErrorHandler } from '../../src/middleware/errorHandler.js';
import { licensingRoutes } from '../../src/routes/licensing.routes.js';

const db = new URL(process.env.DATABASE_URL!);
if (
  !process.send ||
  process.env.NODE_ENV !== 'test' ||
  process.env.WMPC_LICENSE_RACES !== '1' ||
  db.hostname !== '127.0.0.1' ||
  db.pathname !== '/wmpc_license_test'
)
  throw Error('Local licensing race harness required');
const app = express();
app.use(
  express.json({
    verify: (req, _res, bytes) => {
      (req as express.Request).rawBody = bytes.toString();
    },
  }),
);
app.use(tenantMiddleware, databaseContextMiddleware);
app.use('/api/v1/licensing', licensingRoutes);
app.use(globalErrorHandler);
const server = app.listen(0, '127.0.0.1', () => {
  const address = server.address();
  if (!address || typeof address === 'string') throw Error('No replica port');
  process.send!({ port: address.port });
});
process.once('disconnect', () => process.exit(0));
