import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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

/** Route paths of every static super-admin page.tsx under the frontend app (dynamic routes excluded). */
function superAdminRoutesOnDisk(): string[] {
  // Resolved from this file, not from process.cwd(), so it works from any working directory.
  const appDir = fileURLToPath(new URL('../../frontend/src/app', import.meta.url));
  const walk = (dir: string, prefix: string): string[] => {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.name.startsWith('(') || entry.name.startsWith('@')) {
        if (entry.isDirectory()) out.push(...walk(full, prefix));
      } else if (entry.isDirectory()) {
        out.push(...walk(full, `${prefix}/${entry.name}`));
      } else if (entry.name === 'page.tsx' || entry.name === 'page.ts') {
        out.push(prefix || '/');
      }
    }
    return out;
  };
  return walk(appDir, '').filter((route) => route.startsWith('/dashboard/super-admin') && !route.includes('['));
}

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

  it('no super-admin page is reachable by customers, whether discovered live or listed in the snapshot', () => {
    // Discovery skips every href already in the generated snapshot, because the snapshot path
    // classifies it. So extraPages is not the complete set, and asserting it is non-empty was
    // coupled to snapshot contents: fec26de9 added ai-knowledge to the snapshot and emptied it.
    // Check the complete set instead: every super-admin route on disk and every one in the snapshot.
    for (const page of getLiveStaticWebsiteOverlay().extraPages.filter((p) => String(p.href).startsWith('/dashboard/super-admin'))) {
      expect(page.allowedRoles).not.toContain('CUSTOMER');
      expect(page.allowedRoles).not.toContain('PUBLIC');
      expect(page.visibility).not.toBe('PUBLIC');
    }

    const liveRoutes = superAdminRoutesOnDisk();
    const snapshotRoutes = (JSON.parse(fs.readFileSync(new URL('../src/data/assistantPublicSources.json', import.meta.url), 'utf8')) as { pages?: Array<{ href?: string }> })
      .pages?.map((p) => String(p.href ?? '')).filter((h) => h.startsWith('/dashboard/super-admin')) ?? [];
    expect(liveRoutes.length).toBeGreaterThan(0);
    expect(snapshotRoutes.length).toBeGreaterThan(0);

    for (const href of new Set([...liveRoutes, ...snapshotRoutes])) {
      const result = effectiveStaticPageAccess(href, 'AUTHENTICATED', CUSTOMER_SCOPE);
      expect(result.visibility, href).toBe('ROLE_RESTRICTED');
      expect(result.allowedRoles, href).not.toContain('CUSTOMER');
      expect(result.allowedRoles, href).not.toContain('PUBLIC');
    }
  });
});
