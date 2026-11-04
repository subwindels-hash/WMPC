export interface AiWorkforceJobPayload {
  taskId: number;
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
