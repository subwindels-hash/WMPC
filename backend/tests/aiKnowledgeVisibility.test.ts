import { expect } from 'vitest';
import { describe, it } from 'vitest';
import {
  effectiveStaticPageAccess,
  getLiveStaticWebsiteOverlay,
} from '../src/services/websiteContentIndex.service.js';

/**
 * Regression guard for requirement §11 of docs/AI_KNOWLEDGE_SYSTEM.md:
 * the website assistant must never expose admin-only surfaces to customers.
 *
 * This is an offline test because the failure it protects against is pure data
 * classification, not database behaviour. It was written after a real finding:
 * adding `/dashboard/super-admin/ai-knowledge` produced an index row whose
 * `allowedRoles` included `CUSTOMER`, and `/dashboard/sms` — copied from the
 * generated `assistantPublicSources.json` snapshot — had been customer-visible
 * in the index since before this work began. Both would have let the assistant
 * describe and link to staff screens.
 */

const CUSTOMER_SCOPE = ['PUBLIC', 'CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'];

describe('website AI — staff surfaces can never be customer-visible', () => {
  it('restricts a super-admin page even when the snapshot says otherwise', () => {
    const result = effectiveStaticPageAccess('/dashboard/super-admin/ai-knowledge', 'AUTHENTICATED', CUSTOMER_SCOPE);
    expect(result.visibility).toBe('ROLE_RESTRICTED');
    expect(result.allowedRoles).toEqual(['SUPER_ADMIN']);
    expect(result.allowedRoles).not.toContain('CUSTOMER');
    expect(result.allowedRoles).not.toContain('PUBLIC');
  });

  it('restricts a stale admin page carried in the generated snapshot', () => {
    // The generated snapshot classifies every `/dashboard/*` route as
    // AUTHENTICATED with CUSTOMER, including control-admin tooling.
    const result = effectiveStaticPageAccess('/dashboard/control-admin/users', 'AUTHENTICATED', CUSTOMER_SCOPE);
    expect(result.visibility).toBe('ROLE_RESTRICTED');
    expect(result.allowedRoles).toContain('ADMIN');
    expect(result.allowedRoles).not.toContain('CUSTOMER');
  });

  it('keeps customer tools that merely look administrative', () => {
    // `/dashboard/sms` is guarded by a plain `ProtectedRoute`, so any signed-in
    // customer may use it. Over-restricting it would hide a real customer tool;
    // the role guard on the page, not its name, decides.
    const result = effectiveStaticPageAccess('/dashboard/sms', 'AUTHENTICATED', CUSTOMER_SCOPE);
    expect(result.visibility).toBe('AUTHENTICATED');
    expect(result.allowedRoles).toContain('CUSTOMER');
  });

  it('keeps the narrower role list when both sources restrict a page', () => {
    const result = effectiveStaticPageAccess('/dashboard/super-admin/configuration', 'ROLE_RESTRICTED', [
      'ADMIN',
      'SUPER_ADMIN',
    ]);
    expect(result.allowedRoles).toEqual(['SUPER_ADMIN']);
  });

  it('does not over-restrict genuine customer pages', () => {
    // `/dashboard/security` is the customer's own PIN screen and
    // `/dashboard/legal` their policy/GDPR screen — both must stay reachable.
    for (const href of ['/dashboard/security', '/dashboard/legal', '/dashboard/orders']) {
      const result = effectiveStaticPageAccess(href, 'AUTHENTICATED', ['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN']);
      expect(result.visibility).toBe('AUTHENTICATED');
      expect(result.allowedRoles).toContain('CUSTOMER');
    }
  });

  it('never loosens a public page that the classifier treats as public', () => {
    const result = effectiveStaticPageAccess('/products', 'PUBLIC', ['PUBLIC', 'CUSTOMER']);
    expect(result.visibility).toBe('PUBLIC');
    expect(result.allowedRoles).toEqual(['PUBLIC', 'CUSTOMER']);
  });

  it('no live-discovered super-admin page is reachable by customers', () => {
    const overlay = getLiveStaticWebsiteOverlay();
    const staff = overlay.extraPages.filter((page) => String(page.href).startsWith('/dashboard/super-admin'));
    expect(staff.length).toBeGreaterThan(0);
    for (const page of staff) {
      expect(page.allowedRoles).not.toContain('CUSTOMER');
      expect(page.allowedRoles).not.toContain('PUBLIC');
      expect(page.visibility).not.toBe('PUBLIC');
    }
  });
});
