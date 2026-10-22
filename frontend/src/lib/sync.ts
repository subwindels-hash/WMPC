'use client';

/** Invalidation-only sync contract shared by every web surface. */
export interface SyncChange {
  eventId: number;
  topic: string;
  entity: string;
  entityId: string;
  operation: 'INSERT' | 'UPDATE' | 'DELETE' | string;
  version: string;
  occurredAt: string;
}

export const SYNC_CHANGE_EVENT = 'wmpc:sync-changed';
export const SYNC_STATUS_EVENT = 'wmpc:sync-status';

export type SyncConnectionStatus = 'connecting' | 'online' | 'offline' | 'resyncing';

export function publishSyncChange(change: SyncChange): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<SyncChange>(SYNC_CHANGE_EVENT, { detail: change }));
  }
}

export function publishSyncStatus(status: SyncConnectionStatus): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<SyncConnectionStatus>(SYNC_STATUS_EVENT, { detail: status }));
  }
}

/** Subscribe only to domains a component actually displays. */
export function subscribeToSyncTopics(topics: string[], listener: (change: SyncChange) => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const accepted = new Set(topics);
  const handler = (event: Event) => {
    const change = (event as CustomEvent<SyncChange>).detail;
    if (change && accepted.has(change.topic)) listener(change);
  };
  window.addEventListener(SYNC_CHANGE_EVENT, handler);
  return () => window.removeEventListener(SYNC_CHANGE_EVENT, handler);
}

export function subscribeToSyncStatus(listener: (status: SyncConnectionStatus) => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const handler = (event: Event) => listener((event as CustomEvent<SyncConnectionStatus>).detail);
  window.addEventListener(SYNC_STATUS_EVENT, handler);
  return () => window.removeEventListener(SYNC_STATUS_EVENT, handler);
}

/** Last-writer-wins guard for clients that choose to cache entity versions. */
export function isStaleSyncChange(previousVersion: string | undefined, nextVersion: string): boolean {
  if (!previousVersion) return false;
  const previous = Date.parse(previousVersion);
  const next = Date.parse(nextVersion);
  return Number.isFinite(previous) && Number.isFinite(next) && next < previous;
}
