// Independent replay of the dashboard's bounded, synthetic lifecycle. Never
// project actor IDs, database identifiers, run IDs, requests or receipt tokens.
const rules = {
  REGISTER: ['developer', ['NEW'], 'DRAFT'],
  CONSENT: ['seller', ['DRAFT'], 'CONSENTED'],
  ATTEST: ['runner', ['CONSENTED'], 'READY'],
  SUBMIT: ['developer', ['READY'], 'SUBMITTED'],
  APPROVE: ['reviewer', ['SUBMITTED'], 'APPROVED'],
  RETURN: ['reviewer', ['SUBMITTED'], 'DRAFT'],
  WITHDRAW: ['developer', ['SUBMITTED'], 'DRAFT'],
  SUSPEND: ['operator', ['DRAFT', 'CONSENTED', 'READY', 'SUBMITTED', 'APPROVED'], 'SUSPENDED'],
  REOPEN: ['operator', ['SUSPENDED'], 'DRAFT'],
  REVOKE: ['operator', ['DRAFT', 'CONSENTED', 'READY', 'SUBMITTED', 'APPROVED', 'SUSPENDED'], 'REVOKED'],
} as const;
export type AuditRow = {
  seq: number;
  revision: number;
  role: string;
  action: string;
  state: string;
  run_id: string | null;
  profile: string | null;
  passed_checks: number | null;
  worker_closed: boolean | null;
  recorded_at: Date;
};
export function reconcile(rows: AuditRow[], head: number) {
  let state = 'NEW',
    revision = 0,
    run: string | null = null;
  if (!rows.length || rows.length !== head) return null;
  const history = [];
  for (const row of rows) {
    if (!Object.hasOwn(rules, row.action)) return null;
    const [actor, prior, next] = rules[row.action as keyof typeof rules];
    if (
      row.seq !== history.length + 1 ||
      actor !== row.role ||
      !(prior as readonly string[]).includes(state) ||
      row.state !== next
    )
      return null;
    if (next === 'DRAFT') {
      revision++;
      run = null;
    }
    if (row.revision !== revision) return null;
    if (row.action === 'ATTEST') {
      if (
        !row.run_id ||
        row.profile !== 'LOCAL_HTTPS' ||
        row.passed_checks !== 9 ||
        row.worker_closed !== true
      )
        return null;
      run = row.run_id;
    } else if (row.profile !== null || row.passed_checks !== null || row.worker_closed !== null) return null;
    if (row.run_id !== (['ATTEST', 'SUBMIT', 'APPROVE'].includes(row.action) ? run : null)) return null;
    state = next;
    history.push({
      sequence: row.seq,
      version: revision,
      role: actor,
      action: row.action,
      state,
      at: row.recorded_at.toISOString(),
    });
  }
  return { state, version: revision, sequence: head, history, checks: run ? 9 : 0, reconciled: true };
}
