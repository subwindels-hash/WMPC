import { randomUUID } from 'node:crypto';

export const registration =
  /^ledger new [a-z][a-z0-9-]{2,23} (?:personal|organization) (?:typescript|python|php|java|dotnet)$/;
export const invitation = /^ledger join ([a-f0-9]{32})$/;
const actions = {
  developer: ['test', 'interrupt', 'submit', 'withdraw'],
  seller: ['consent'],
  reviewer: ['approve', 'return'],
  operator: ['suspend', 'reopen', 'revoke'],
};
const code = () => randomUUID().replaceAll('-', '');

// A local role exercise, not identity. Only the host sees unclaimed invites.
// The worker receives operations, never the invitation or browser handle.
export function room(host) {
  const roles = new Map([[host, 'developer']]);
  const invitations = new Map(['seller', 'reviewer', 'operator'].map((role) => [code(), role]));
  return {
    has: (handle) => roles.has(handle),
    owns: (handle) => host === handle,
    accepts: (invite) => invitations.has(invite),
    join(handle, invite) {
      if (roles.has(handle) || !invitations.has(invite)) return false;
      roles.set(handle, invitations.get(invite));
      invitations.delete(invite);
      return true;
    },
    leave(handle) {
      if (!roles.has(handle) || handle === host) return false;
      invitations.set(code(), roles.get(handle));
      roles.delete(handle);
      return true;
    },
    permits(handle, command) {
      return actions[roles.get(handle)]?.some((op) => command === `ledger ${op}`) ?? false;
    },
    project(handle) {
      return {
        role: roles.get(handle),
        invitations:
          handle === host
            ? Object.fromEntries(Array.from(invitations, ([invite, role]) => [role, invite]))
            : undefined,
      };
    },
  };
}
