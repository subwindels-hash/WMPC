import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Requirement #3 (docs/AI_KNOWLEDGE_SYSTEM.md) says a change is synchronized when
 * it happens, not at the next scheduled sweep. That promise lives in the service
 * layer as `scheduleWebsiteContentSync(...)` calls, and it is easy to lose
 * silently: a create path can be hooked while its update or status-change path is
 * forgotten, and nothing fails — the content simply goes stale for up to two
 * minutes or, worse, stays indexed after being withdrawn.
 *
 * That is exactly what an audit of this system found: promotions had no hook at
 * all, and announcements were only hooked on create, so publishing a draft,
 * editing a live announcement or letting a scheduled one expire all went
 * unnoticed until the sweep. These tests read the service sources and fail if
 * those calls disappear.
 */

const SRC = join(__dirname, '..', 'src', 'services');

function source(file: string): string {
  return readFileSync(join(SRC, file), 'utf8');
}

/** Returns the body of a top-level exported async function, by brace matching. */
function functionBody(file: string, name: string): string {
  const text = source(file);
  const start = text.indexOf(`export async function ${name}(`);
  if (start === -1) throw new Error(`${name} not found in ${file}`);
  // Skip the parameter list: destinations are typed inline (`input: { name: … }`),
  // so the first brace after the name belongs to the signature, not the body.
  let parenDepth = 0;
  let paramsEnd = -1;
  for (let i = text.indexOf('(', start); i < text.length; i += 1) {
    if (text[i] === '(') parenDepth += 1;
    else if (text[i] === ')') {
      parenDepth -= 1;
      if (parenDepth === 0) { paramsEnd = i; break; }
    }
  }
  const openBrace = text.indexOf('{', paramsEnd);
  let depth = 0;
  for (let i = openBrace; i < text.length; i += 1) {
    if (text[i] === '{') depth += 1;
    else if (text[i] === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(openBrace, i + 1);
    }
  }
  throw new Error(`unbalanced braces in ${file}:${name}`);
}

describe('knowledge sync hooks are wired into every customer-visible mutation', () => {
  it('indexes a promotion the moment it is created', () => {
    const body = functionBody('promotion.service.ts', 'createPromotion');
    expect(body).toContain('scheduleWebsiteContentSync');
    expect(body).toContain("entityType: 'PROMOTION'");
  });

  it('withdraws an expired promotion instead of leaving it visible', () => {
    const body = functionBody('promotion.service.ts', 'activateScheduledPromotions');
    expect(body).toContain('scheduleWebsiteContentSync');
    // Expiry must send UNPUBLISH; an UPSERT there would keep the deal live.
    expect(body).toContain("action: 'UNPUBLISH'");
  });

  it('indexes an announcement when its status changes (draft → live, live → archived)', () => {
    const body = functionBody('announcement.service.ts', 'setAnnouncementStatus');
    expect(body).toContain('scheduleWebsiteContentSync');
    expect(body).toContain("entityType: 'ANNOUNCEMENT'");
    expect(body).toContain("'UNPUBLISH'");
  });

  it('re-indexes an edited announcement', () => {
    const body = functionBody('announcement.service.ts', 'updateAnnouncement');
    expect(body).toContain('scheduleWebsiteContentSync');
    expect(body).toContain("entityType: 'ANNOUNCEMENT'");
  });

  it('moves scheduled announcements in and out of the index when they start or expire', () => {
    const body = functionBody('announcement.service.ts', 'activateScheduled');
    expect(body).toContain("action: 'UPSERT'");
    expect(body).toContain("action: 'UNPUBLISH'");
  });

  it('keeps hooks on the other marketplace services that own indexed content', () => {
    // Every one of these services mutates a record type listed in requirement #2.
    // Three entry points exist: `scheduleWebsiteContentSync` (transactional
    // services), `notifyWebsiteContentChanged` (services with their own retry
    // path) and `syncVendorStoreByUserId` (store rows keyed by user id).
    const hooks = ['scheduleWebsiteContentSync', 'notifyWebsiteContentChanged', 'syncVendorStoreByUserId'];
    const services = [
      'product.service.ts',
      'blog.service.ts',
      'event.service.ts',
      'vendorStore.service.ts',
      'forum.service.ts',
      'review.service.ts',
      'announcement.service.ts',
      'promotion.service.ts',
      'auth.service.ts',
      'cms.service.ts',
      'pageBuilder.service.ts',
      'legal.service.ts',
      'moderation.service.ts',
      'user.service.ts',
      'adminProduct.service.ts',
    ];
    const missing = services.filter((file) => !hooks.some((hook) => source(file).includes(hook)));
    expect(missing).toEqual([]);
  });

  it('only indexes a promotion as live while it is actually active', () => {
    // Guard against a future edit that hard-codes 'UPSERT' for an inactive row.
    const body = functionBody('promotion.service.ts', 'createPromotion');
    expect(body).toMatch(/action:\s*promo\.is_active\s*\?/);
  });
});
