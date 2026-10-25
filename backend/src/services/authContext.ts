// ============================================================
// Session 40 — Auth identity contexts, extracted from auth.service.
//
// `authIdentityContext()` is the platform-level (tenant-less, SUPER_ADMIN
// service) context used for reads keyed by the caller's OWN identity. It lived
// in auth.service, which forced every module that needed it to import the whole
// auth service — including modules that auth.service itself now calls
// (registration issues the Customer ID and the Security PIN). That import cycle
// made the TypeScript program re-resolve the auth/Prisma graph repeatedly and
// blew the compiler heap, so the context lives in its own dependency-free
// module. `auth.service` re-exports both functions for existing callers.
// ============================================================

import type { RequestContext } from '../config/database.js';

export function authIdentityContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'auth.identity',
    requestId: undefined,
  };
}

export function authUserWriteContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'auth.service',
    requestId: undefined,
  };
}
