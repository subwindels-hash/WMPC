export type OperationsStatus = 'HEALTHY' | 'DEGRADED' | 'CRITICAL';

export interface OperationsSignals {
  databaseReachable: boolean;
  queueUnavailable: number;
  failedJobs: number;
  activeCriticalAlerts: number;
  activeHighAlerts: number;
  criticalSupportTickets: number;
  degradedProviders: number;
}

export function deriveOperationsStatus(signals: OperationsSignals): { status: OperationsStatus; reasons: string[] } {
  const reasons: string[] = [];
  if (!signals.databaseReachable) reasons.push('Database is unreachable');
  if (signals.activeCriticalAlerts > 0) reasons.push(`${signals.activeCriticalAlerts} active critical alert(s)`);
  if (signals.criticalSupportTickets > 0) reasons.push(`${signals.criticalSupportTickets} critical support ticket(s)`);
  if (signals.activeHighAlerts > 0) reasons.push(`${signals.activeHighAlerts} active high-severity alert(s)`);
  if (signals.failedJobs > 0) reasons.push(`${signals.failedJobs} failed queue job(s)`);
  if (signals.queueUnavailable > 0) reasons.push(`${signals.queueUnavailable} queue(s) unavailable`);
  if (signals.degradedProviders > 0) reasons.push(`${signals.degradedProviders} provider(s) below health threshold`);

  const critical = !signals.databaseReachable || signals.activeCriticalAlerts > 0 || signals.criticalSupportTickets > 0;
  return { status: critical ? 'CRITICAL' : reasons.length > 0 ? 'DEGRADED' : 'HEALTHY', reasons };
}

export function isProviderDegraded(metric: { availability: number; failureRate: number }): boolean {
  return metric.availability < 99 || metric.failureRate > 5;
}
