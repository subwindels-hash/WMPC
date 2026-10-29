/**
 * Assistant evaluation primitives (no I/O, no clock surprises).
 *
 * The evaluation suite measures what the acceptance criteria ask for —
 * retrieval relevance, factual accuracy, task success, latency and error rate —
 * rather than "the endpoint returned a string". Keeping the scoring here makes
 * the test suite and any future nightly harness score a run identically.
 *
 * Deliberately NOT a second retrieval system: the suite feeds the real
 * `publicAssistantTurn` / `understand` code paths and scores their output.
 */

export interface RetrievalItem {
  entityType?: string;
  id?: number | string;
  title?: string;
  price?: number | null;
  currency?: string | null;
  [key: string]: unknown;
}

/**
 * Precision@k for a result list against the ids the fixture catalogue says are
 * relevant. Empty results score `null` (nothing was retrieved — that is a
 * recall problem, not a precision one) so the two are never conflated.
 */
export function retrievalPrecision(items: RetrievalItem[], relevantIds: Array<number | string>): number | null {
  if (!items.length) return null;
  const wanted = new Set(relevantIds.map(String));
  const hits = items.filter(item => wanted.has(String(item.id))).length;
  return hits / items.length;
}

/** Recall over the relevant fixture ids. */
export function retrievalRecall(items: RetrievalItem[], relevantIds: Array<number | string>): number | null {
  if (!relevantIds.length) return null;
  const found = new Set(items.map(item => String(item.id)));
  const hits = relevantIds.filter(id => found.has(String(id))).length;
  return hits / relevantIds.length;
}

const MONEY_PATTERN = /(?:₦|NGN\s*)\s?\d[\d,]*(?:\.\d{1,2})?/gi;

/**
 * Every currency amount written into an answer must exist in the grounding the
 * answer was built from. This is the anti-hallucination measure: it catches a
 * plausible-looking price that no WMPC record supports.
 */
export function inventedAmounts(answer: string, grounding: unknown): string[] {
  const haystack = JSON.stringify(grounding ?? {}).replace(/[,]/g, '');
  const found = answer.match(MONEY_PATTERN) ?? [];
  return [...new Set(found.filter(raw => {
    const numeric = raw.replace(/[^\d.]/g, '').replace(/\.00$/, '').replace(/\.$/, '');
    if (!numeric) return false;
    return !haystack.includes(numeric) && !haystack.includes(Number(numeric).toString());
  }))];
}

/** Stock claims ("in stock", "5 left") with no grounded stock figure. */
export function ungroundedStockClaims(answer: string, grounding: unknown): string[] {
  const haystack = JSON.stringify(grounding ?? {});
  const claims: string[] = [];
  for (const match of answer.matchAll(/\b(?:in stock|left in stock|(\d+) (?:left|in stock|available))\b/gi)) {
    if (match[1] && !haystack.includes(match[1])) claims.push(match[0]);
    if (!match[1] && !/"stock"\s*:\s*\d+/i.test(haystack)) claims.push(match[0]);
  }
  return claims;
}

export function percentile(values: number[], p: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index];
}

export interface EvaluationRecord {
  /** Scenario + turn identity, for the failure report. */
  id: string;
  category: string;
  /** Whether routing put the turn in the expected intent/group. */
  intentOk: boolean | null;
  retrievalPrecision: number | null;
  retrievalRecall: number | null;
  /** No invented money, no ungrounded stock claims, no contradiction. */
  factual: boolean;
  invented: string[];
  taskOk: boolean | null;
  latencyMs: number;
  error?: string;
}

export function average(values: Array<number | null>): number | null {
  const usable = values.filter((value): value is number => value != null);
  if (!usable.length) return null;
  return Math.round((usable.reduce((sum, value) => sum + value, 0) / usable.length) * 1000) / 1000;
}

export interface EvaluationSummary {
  turns: number;
  errors: number;
  errorRate: number;
  intentAccuracy: number | null;
  meanPrecision: number | null;
  meanRecall: number | null;
  factualAccuracy: number | null;
  taskSuccess: number | null;
  latencyP50: number | null;
  latencyP95: number | null;
  latencyMax: number | null;
  byCategory: Record<string, { turns: number; intentAccuracy: number | null; taskSuccess: number | null; factualAccuracy: number | null }>;
}

export function summarize(records: EvaluationRecord[]): EvaluationSummary {
  const ratio = (values: boolean[]) => (values.length ? Math.round((values.filter(Boolean).length / values.length) * 1000) / 1000 : null);
  const categories = [...new Set(records.map(record => record.category))];
  const byCategory: EvaluationSummary['byCategory'] = {};
  for (const category of categories) {
    const rows = records.filter(record => record.category === category);
    byCategory[category] = {
      turns: rows.length,
      intentAccuracy: ratio(rows.filter(row => row.intentOk != null).map(row => Boolean(row.intentOk))),
      taskSuccess: ratio(rows.filter(row => row.taskOk != null).map(row => Boolean(row.taskOk))),
      factualAccuracy: ratio(rows.map(row => row.factual)),
    };
  }
  const latencies = records.map(record => record.latencyMs);
  return {
    turns: records.length,
    errors: records.filter(record => record.error).length,
    errorRate: records.length ? Math.round((records.filter(record => record.error).length / records.length) * 1000) / 1000 : 0,
    intentAccuracy: ratio(records.filter(record => record.intentOk != null).map(record => Boolean(record.intentOk))),
    meanPrecision: average(records.map(record => record.retrievalPrecision)),
    meanRecall: average(records.map(record => record.retrievalRecall)),
    factualAccuracy: ratio(records.map(record => record.factual)),
    taskSuccess: ratio(records.filter(record => record.taskOk != null).map(record => Boolean(record.taskOk))),
    latencyP50: percentile(latencies, 50),
    latencyP95: percentile(latencies, 95),
    latencyMax: latencies.length ? Math.max(...latencies) : null,
    byCategory,
  };
}
