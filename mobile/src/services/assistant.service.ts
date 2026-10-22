/**
 * Platform assistant client (mobile).
 *
 * Talks to the ONE backend assistant: POST /ai/assistant/turn when signed in
 * (context-aware, permission-tiered) and /ai/assistant/public/turn otherwise.
 * Everything rendered comes from that response — the app never invents prices,
 * availability, ratings or order statuses, and never executes an action without
 * the explicit confirmation call below.
 */
import api, { errorStatus, getData, postData } from "../api/client";
import { getAccessToken } from "../api/storage";

export type AssistantPermission =
  | "READ"
  | "RECOMMEND"
  | "PREPARE"
  | "EXECUTE"
  | "ESCALATE";

export type AssistantScreen =
  | "HOME"
  | "SEARCH"
  | "SERVICE_LISTING"
  | "VENDOR_PROFILE"
  | "PRODUCT"
  | "ORDER_DASHBOARD"
  | "VENDOR_DASHBOARD"
  | "SUPPORT"
  | "ACCOUNT";

export interface AssistantAction {
  type: string;
  label: string;
  permission: AssistantPermission;
  requiresConfirmation: boolean;
  url: string | null;
}

export interface AssistantTurn {
  sessionId: number | null;
  messageId: number | null;
  answer: string;
  intent: string;
  permission: AssistantPermission;
  groups: {
    products: Array<Record<string, unknown>>;
    services: Array<Record<string, unknown>>;
    providers: Array<Record<string, unknown>>;
    bookings: Array<Record<string, unknown>>;
    comparison?: Array<Record<string, unknown>>;
  };
  actions: AssistantAction[];
  requiresConfirmation: boolean;
  pendingApproval: boolean;
  fallbackSearch: { query: string; url: string };
  grounding: { source: string; counts: Record<string, number>; toolCalls: string[] };
  runtime: { available: boolean; provider: string; model: string; error?: string };
  blocked?: { reason: string; escalated: boolean };
}

export interface AssistantTurnInput {
  message: string;
  sessionId?: number | null;
  context?: {
    screen?: AssistantScreen;
    entityId?: number | null;
    query?: string | null;
    pathname?: string | null;
  };
}

/** True when the caller is authenticated (server keeps the authoritative gate). */
export async function assistantIsAuthenticated(): Promise<boolean> {
  return Boolean(await getAccessToken());
}

export async function assistantTurn(input: AssistantTurnInput): Promise<AssistantTurn> {
  if (!(await assistantIsAuthenticated())) {
    return postData<AssistantTurn>("/ai/assistant/public/turn", {
      message: input.message,
    });
  }
  try {
    return await postData<AssistantTurn>("/ai/assistant/turn", input);
  } catch (error) {
    // A stale/expired token must not break the assistant: fall back to the
    // public, read-only turn (same grounding, no personal data).
    if (errorStatus(error) === 401 || errorStatus(error) === 403) {
      return postData<AssistantTurn>("/ai/assistant/public/turn", {
        message: input.message,
      });
    }
    throw error;
  }
}

/** Explicit user confirmation of a prepared EXECUTE action. */
export async function confirmAssistantAction(
  sessionId: number,
  messageId: number,
): Promise<{ message?: string; status?: string }> {
  return postData(`/ai/assistant/sessions/${sessionId}/messages/${messageId}/confirm`);
}

export async function assistantSessions(): Promise<
  Array<{ id: number; title?: string | null; updated_at?: string | null }>
> {
  const res = await api.get("/ai/assistant/sessions");
  const data = res.data?.data;
  return Array.isArray(data) ? data : [];
}

export async function assistantHistory(
  sessionId: number,
): Promise<Array<{ id: number; role: string; content: string; created_at?: string }>> {
  return getData<Array<{ id: number; role: string; content: string; created_at?: string }>>(
    `/ai/assistant/sessions/${sessionId}`,
  );
}

/** Retention policy controls (authenticated users only). */
export async function purgeAssistantHistory(days = 90): Promise<unknown> {
  const res = await api.delete("/ai/assistant/history", { params: { days } });
  return res.data?.data;
}
