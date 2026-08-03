import dotenv from 'dotenv';
dotenv.config();

import { env, validateEnv } from './config/env.js';

// Validate environment on startup
validateEnv();

import express from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import { router } from './routes/index.js';
import { globalErrorHandler } from './middleware/errorHandler.js';
import { rateLimiter } from './middleware/rateLimit.middleware.js';
import { apiUsageMonitor } from './middleware/apiUsage.middleware.js';
import { getStorageDir } from './middleware/upload.middleware.js';
import { initSocketServer } from './socket/index.js';
import { startWorkers } from './queue/queue.js';

const app = express();

// ---- Security & Parsing ----
app.use(helmet());
app.use(cors({
  origin: env.FRONTEND_URL,
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// ---- Logging ----
if (env.NODE_ENV !== 'test') {
  app.use(morgan(env.NODE_ENV === 'development' ? 'dev' : 'combined'));
}

// ---- Rate Limiting ----
app.use(rateLimiter);
app.use(apiUsageMonitor); // Session 7 — API usage monitoring (in-memory window)

// ---- Health Check ----
app.get('/health', (_req, res) => {
  res.json({
    success: true,
    data: {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      environment: env.NODE_ENV,
      version: '1.0.0',
    },
  });
});

// ---- API Routes ----
app.use('/api/v1', router);

// ---- Uploaded files (chat attachments, delivery proofs) ----
app.use('/uploads', express.static(getStorageDir(), { maxAge: '7d' }));

// ---- 404 Handler ----
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: 'The requested resource was not found',
    },
  });
});

// ---- Global Error Handler ----
app.use(globalErrorHandler);

// ---- Start Server ----
const PORT = env.APP_PORT;

const server = http.createServer(app);

// ---- Step 19 — Real-time Socket.io layer ----
initSocketServer(server);

// ---- Background workers (BullMQ: notifications, subscriptions, events) ----
if (env.NODE_ENV !== 'test') {
  startWorkers();
}

server.listen(PORT, () => {
  console.log(`🚀 WMPC API running on port ${PORT} [${env.NODE_ENV}]`);
});

export { app, server };
