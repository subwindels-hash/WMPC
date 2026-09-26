# Support and incident workflow runbook

## Supported path

Customers and vendors use `/support` to create and track support requests. Administrators use `/dashboard/admin/support` to assign, investigate, escalate, and resolve them.

The lifecycle is:

```text
OPEN → IN_PROGRESS → RESOLVED → CLOSED
                    ↘ CLOSED
RESOLVED → IN_PROGRESS (controlled reopen)
```

Direct `OPEN → RESOLVED` and transitions out of `CLOSED` are rejected. Assignment of an open ticket automatically starts work.

## Access boundaries

- Customers can list only tickets whose `user_id` matches their authenticated identity.
- `ADMIN` and `SUPER_ADMIN` roles can access the cross-tenant queue, assignment, transition, and escalation endpoints.
- The client never supplies the customer identity when creating a ticket.
- Queue reads and administrative mutations run under an explicit platform support identity so RLS does not silently hide other tenants while customer inboxes remain tenant/user scoped.

## Incident escalation

Escalating a ticket atomically:

1. rejects resolved/closed tickets and duplicate active escalations;
2. creates an `EscalationCase` referencing the support ticket;
3. creates an active `OperationalAlert` linked by `entity_type=support_ticket` and ticket ID;
4. moves the ticket to `IN_PROGRESS` and assigns it when unassigned;
5. writes an admin audit record containing escalation and alert IDs.

Ticket priority maps to alert severity: `CRITICAL → CRITICAL`, `HIGH → HIGH`, and lower priorities → `MEDIUM`. Escalation reason must describe impact and immediate action; acknowledgement in the operations dashboard is not resolution.

Resolving or closing the ticket resolves linked operational alerts and escalation cases and preserves their records for audit.

## Triage procedure

1. Sort by critical priority, then oldest age.
2. Assign an owner before investigation.
3. Move the ticket to `IN_PROGRESS` when work begins.
4. Escalate when there is broad customer impact, financial loss, safety/security concern, legal/compliance exposure, or a breached response objective.
5. Use the operations dashboard for service impact and queue/provider context.
6. Record incident actions outside free-form customer-visible text when sensitive.
7. Resolve only after verifying recovery and customer impact; close according to support policy.

## Evidence boundaries

A support escalation is an operational incident signal, not proof of a security incident. Security events remain in AI-SOC. Disaster recovery and provider outages require their dedicated evidence workflows. The support queue records ownership and lifecycle but does not yet claim contractual response-time compliance; ticket age is shown for triage.
