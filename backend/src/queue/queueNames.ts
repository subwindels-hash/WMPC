import { env } from '../config/env.js';

// Queue names must not contain ':'. BullMQ builds every Redis key as
// `<prefix>:<queueName>:<suffix>`, and v6 rejects a name containing the
// separator outright ("Queue name cannot contain :"). Keep these literals in
// this module; scripts/generate-event-catalog.mjs reads them as source evidence.
export const QUEUE_BASE_NAMES = {
  notifications: 'wmpc-notifications',
  subscriptions: 'wmpc-subscriptions',
  events: 'wmpc-events',
  windelsEvents: 'wmpc-windels-events',
  financialEvents: 'wmpc-financial-events',
  aiWorkforce: 'wmpc-ai-workforce',
  // Website AI knowledge synchronization (docs/AI_KNOWLEDGE_SYSTEM.md §9).
  knowledgeSync: 'wmpc-knowledge-sync',
} as const;

// Environment namespace: `<ns>-` prefix when WMPC_QUEUE_NAMESPACE is set. Every
// producer, consumer, scheduler and dashboard reads QUEUES, so one prefix isolates
// the whole queue layer. Unset = the production names above, unchanged.
// BullMQ forbids ':' in names, so the separator is a hyphen.
const QUEUE_NS = env.WMPC_QUEUE_NAMESPACE ? `${env.WMPC_QUEUE_NAMESPACE}-` : '';

export const QUEUE_NAMESPACE = env.WMPC_QUEUE_NAMESPACE ?? '';

export type QueueKey = keyof typeof QUEUE_BASE_NAMES;

export const QUEUES: Readonly<Record<QueueKey, string>> = Object.freeze(
  Object.fromEntries(
    (Object.keys(QUEUE_BASE_NAMES) as QueueKey[]).map((key) => [key, `${QUEUE_NS}${QUEUE_BASE_NAMES[key]}`]),
  ) as Record<QueueKey, string>,
);

/**
 * Returns true only for the base `"test"` namespace or a per-file test worker
 * namespace (`test<alnum>` up to 16 chars total, matching env.WMPC_QUEUE_NAMESPACE).
 */
export function isTestQueueNamespace(ns = QUEUE_NAMESPACE): boolean {
  return ns === 'test' || /^test[a-z0-9]{1,12}$/.test(ns);
}

/**
 * Destructive queue operations (drain, obliterate) are only allowed inside the
 * isolated test namespace. Throws otherwise, so a cleanup helper can never
 * empty the development or production queues.
 */
export function assertTestQueueNamespace(): void {
  if (!isTestQueueNamespace()) {
    throw new Error(
      `refusing destructive queue operation: WMPC_QUEUE_NAMESPACE must start with "test" (is "${QUEUE_NAMESPACE || 'unset'}")`,
    );
  }
}

export const QUEUE_KEYS = Object.freeze(Object.keys(QUEUES) as QueueKey[]);
