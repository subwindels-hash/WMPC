import IORedis from 'ioredis';
import { env } from '../config/env.js';
import { tenantContextStorage } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

// Shared BullMQ Redis connection. Connections are created lazily so importing
// queue producers never opens sockets (important for tests and health checks).
let redisConnectionInstance: IORedis | null = null;

export function getRedisConnection(): IORedis {
  if (!redisConnectionInstance) {
    redisConnectionInstance = tenantContextStorage.run(
      undefined as unknown as RequestContext,
      () => {
        const conn = new IORedis(env.REDIS_URL || 'redis://localhost:6379', {
          maxRetriesPerRequest: null,
          enableReadyCheck: false,
          lazyConnect: true,
        });
        conn.on('error', (err) => {
          // Redis may be absent in some dev environments; log but don't crash the API.
          console.warn('[queue] Redis connection error:', err.message);
        });
        conn.connect().catch((err) => {
          console.warn('[queue] Redis connect failed (workers will retry):', err.message);
        });
        return conn;
      },
    );
  }
  return redisConnectionInstance;
}

export async function closeRedisConnection(): Promise<void> {
  if (!redisConnectionInstance) return;
  const connection = redisConnectionInstance;
  redisConnectionInstance = null;
  await connection.quit().catch(() => connection.disconnect());
}
