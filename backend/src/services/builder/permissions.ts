import { createError } from '../../middleware/errorHandler.js';
import type { BuilderDocumentKindName } from './schema.js';

// ============================================================
// Builder authorization — PURE decision functions (spec §31, §32).
//
// Every mutation in visualBuilder.service.ts routes through these. Keeping
// them pure and separate means the isolation rules ("a merchant may only
// touch their own storefront", "only admins own marketplace-wide templates",
// "only developers may write custom CSS") are unit-testable, and there is
// exactly ONE definition of each rule rather than a scattering of inline
// `if (role === ...)` checks that drift.
// ============================================================

export type BuilderRole = 'CUSTOMER' | 'VENDOR' | 'STORE_MANAGER' | 'ADMIN' | 'CONTROL_ADMIN' | 'SUPER_ADMIN' | 'DEVELOPER';

export interface BuilderActor {
  userId: number;
  role: string;
  /** Storefronts this actor may edit (vendor profile ids). */
  vendorIds: number[];
  /** Primary tenant id of the authenticated user, if any. */
  tenantId?: number | null;
  /** Per-storefront tenant attribution (VendorProfile.id -> tenant_id). */
  vendorTenants?: Record<number, number | null>;
}

export type BuilderAction =
  | 'view' | 'create' | 'edit' | 'publish' | 'unpublish' | 'delete'
  | 'restore' | 'manage_theme' | 'manage_shared_templates' | 'write_custom_css' | 'import' | 'export';

const ADMIN_ROLES = new Set(['ADMIN', 'SUPER_ADMIN']);
const MERCHANT_ROLES = new Set(['VENDOR', 'STORE_MANAGER']);
/** Advanced code surfaces are developer/super-admin only (§19, §20). */
const CODE_ROLES = new Set(['DEVELOPER', 'SUPER_ADMIN']);

export function isAdminRole(role: string): boolean {
  return ADMIN_ROLES.has(String(role).toUpperCase());
}
export function isMerchantRole(role: string): boolean {
  return MERCHANT_ROLES.has(String(role).toUpperCase());
}

export interface DocumentOwnership {
  vendorId: number | null;
  isShared?: boolean;
}

/**
 * The single authorization decision for the builder.
 *
 * Rules:
 *  • customers have no builder access at all;
 *  • a merchant/store manager may act only on documents owned by a store they
 *    are attached to — a marketplace-wide document (vendor_id NULL) is
 *    read-only to them (they may clone a shared template, not edit it);
 *  • marketplace admins own marketplace-wide documents and may act on any
 *    store's document (support/moderation);
 *  • custom CSS/JS requires a code-capable role regardless of ownership.
 */
export function canActOnDocument(actor: BuilderActor, action: BuilderAction, document: DocumentOwnership | null): boolean {
  const role = String(actor.role ?? '').toUpperCase();
  if (!actor.userId) return false;

  if (action === 'write_custom_css') return CODE_ROLES.has(role);
  if (action === 'manage_shared_templates') return isAdminRole(role);

  if (isAdminRole(role) || role === 'DEVELOPER') return true;
  if (!isMerchantRole(role)) return false; // CUSTOMER, DELIVERY, … → no builder

  // Creating a document with no target store yet is allowed for merchants; the
  // service pins it to one of their stores.
  if (!document) return action === 'create' || action === 'view' || action === 'import';

  if (document.vendorId === null) {
    // Marketplace-wide: merchants may look and clone, never mutate.
    return action === 'view' || action === 'export';
  }
  return actor.vendorIds.includes(document.vendorId);
}

export function assertCan(actor: BuilderActor, action: BuilderAction, document: DocumentOwnership | null): void {
  if (!canActOnDocument(actor, action, document)) {
    throw createError(403, 'BUILDER_FORBIDDEN', `You are not allowed to ${action.replace(/_/g, ' ')} this storefront document`);
  }
}

/**
 * Which store a new document belongs to. A merchant may never create a
 * marketplace-wide document, and may not point one at someone else's store.
 */
export function resolveTargetVendor(actor: BuilderActor, requestedVendorId: number | null | undefined): number | null {
  const role = String(actor.role ?? '').toUpperCase();
  if (isAdminRole(role) || role === 'DEVELOPER') return requestedVendorId ?? null;
  if (!isMerchantRole(role)) {
    throw createError(403, 'BUILDER_FORBIDDEN', 'Your account cannot use the store builder');
  }
  if (requestedVendorId != null) {
    if (!actor.vendorIds.includes(requestedVendorId)) {
      throw createError(403, 'BUILDER_FORBIDDEN', 'You cannot build for a store you do not own');
    }
    return requestedVendorId;
  }
  const [own] = actor.vendorIds;
  if (!own) throw createError(400, 'NO_STORE', 'Create a store before using the builder');
  return own;
}

/** Document kinds a merchant may create for their own storefront. */
const MERCHANT_KINDS = new Set<BuilderDocumentKindName>([
  'PAGE', 'HOME', 'PRODUCT_TEMPLATE', 'CATEGORY_TEMPLATE', 'COLLECTION_TEMPLATE',
  'LANDING', 'HEADER', 'FOOTER', 'POPUP', 'MENU', 'SECTION',
]);

export function canCreateKind(actor: BuilderActor, kind: BuilderDocumentKindName): boolean {
  const role = String(actor.role ?? '').toUpperCase();
  if (isAdminRole(role) || role === 'DEVELOPER') return true;
  return isMerchantRole(role) && MERCHANT_KINDS.has(kind);
}
