export interface AiWorkforceJobPayload {
  // Required for single-task jobs; `sweep` jobs carry the fixed placeholder
  // 0 (the worker dispatches on `sweep` before ever reading `taskId`).
  taskId?: number;
  /** Phase 2: run (or resume) a whole goal instead of one task. */
  goalId?: number;
  /** Phase 2: run one autonomous monitoring sweep. */
  sweep?: boolean;
}

export interface SubscriptionRenewalJobPayload {
  userSubscriptionId: number;
}

export interface EventReminderJobPayload {
  eventId: number;
  hoursBefore: number;
}

// Session 32 — financial event bus async-dispatch payload (opt-in via FINANCIAL_EVENTS_ASYNC=true).
export interface FinancialEventJobPayload {
  eventId: number;
}
