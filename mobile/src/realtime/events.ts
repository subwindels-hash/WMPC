export interface RealtimeEvent {
  eventId: string;
  cursor: string;
  eventType: string;
  entityType: string;
  entityId: number | null;
  payload: Record<string, unknown>;
  createdAt: string;
}

type Listener = (event: RealtimeEvent) => void;
const listeners = new Set<Listener>();

export function subscribeRealtime(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function publishRealtime(event: RealtimeEvent): void {
  for (const listener of [...listeners]) {
    try { listener(event); } catch (error) { console.warn('[realtime] screen refresh listener failed:', error); }
  }
}

export function compareCursors(left: string, right: string): number {
  const a = left.replace(/^0+(?=\d)/, '');
  const b = right.replace(/^0+(?=\d)/, '');
  return a.length === b.length ? a.localeCompare(b) : a.length - b.length;
}
