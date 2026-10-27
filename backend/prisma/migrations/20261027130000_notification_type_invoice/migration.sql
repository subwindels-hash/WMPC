-- ============================================================
-- NotificationType: add INVOICE (vendor invoicing, 2026-10-27)
--
-- invoice.service.ts has always emitted `notify(..., { type: 'INVOICE' })`,
-- but 'INVOICE' was never a member of the NotificationType enum. Prisma
-- rejects an unknown enum value and PostgreSQL would reject it too
-- (`invalid input value for enum "NotificationType": "INVOICE"`), so every
-- invoice notification — issued, paid, overdue — failed at the database and
-- was swallowed by the best-effort `notify().catch()`. Nothing told a
-- customer their invoice existed.
--
-- Additive only; existing rows and channels are untouched.
-- ============================================================

ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'INVOICE';
