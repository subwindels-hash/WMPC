import { describe, expect, it } from 'vitest';
import { roomsFor, type DispatchableRealtimeEvent } from '../src/socket/realtimeOutbox.js';

function event(overrides: Partial<DispatchableRealtimeEvent> = {}): DispatchableRealtimeEvent {
  return {
    id: 1n,
    event_id: 'f7b32be4-61b6-4579-b98f-90c50e7d6431',
    tenant_id: 42,
    event_type: 'order.status_changed',
    entity_type: 'order',
    entity_id: 101,
    target_user_ids: [7, 8],
    target_roles: ['ADMIN', 'SUPER_ADMIN'],
    target_tenant: false,
    is_public: false,
    payload: {},
    attempts: 0,
    created_at: new Date('2026-10-22T00:00:00.000Z'),
    ...overrides,
  };
}

describe('durable realtime room routing', () => {
  it('keeps private events in named users and tenant-scoped admin rooms', () => {
    expect(roomsFor(event()).sort()).toEqual([
      'role:SUPER_ADMIN',
      'tenant:42:role:ADMIN',
      'user:7',
      'user:8',
    ]);
  });

  it('routes public invalidations to the public room without adding private recipients', () => {
    expect(roomsFor(event({
      target_user_ids: [],
      target_roles: [],
      is_public: true,
      entity_id: null,
    }))).toEqual(['audience:public']);
  });

  it('uses global rooms only for explicitly platform-wide roles/events', () => {
    expect(roomsFor(event({ tenant_id: null, target_user_ids: [], target_roles: ['ADMIN'] })))
      .toEqual(['role:ADMIN']);
    expect(roomsFor(event({ target_user_ids: [], target_roles: ['CONTROL_ADMIN'] })))
      .toEqual(['role:CONTROL_ADMIN']);
  });
});
