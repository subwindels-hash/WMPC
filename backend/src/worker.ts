import dotenv from 'dotenv';
dotenv.config();

import { env, validateEnv } from './config/env.js';
import './services/financialEventConsumers.js';
import { closeQueueConnection, startWorkers } from './queue/queue.js';
import { initAiInference } from './services/aiInference.service.js';

validateEnv();
if (env.PROCESS_ROLE !== 'worker' && env.PROCESS_ROLE !== 'all') {
  throw new Error(`worker entrypoint requires PROCESS_ROLE=worker or all, received ${env.PROCESS_ROLE}`);
}

startWorkers();
initAiInference();
console.log(`WMPC workers started [${env.NODE_ENV}]`);

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[worker] ${signal} received; closing queue connection`);
  await closeQueueConnection();
  process.exit(0);
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('unhandledRejection', (error) => {
  console.error('[worker] unhandled rejection', error);
  void shutdown('unhandledRejection');
});
