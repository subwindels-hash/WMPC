// ============================================================
// WMPC — the assistant's copy of the legal pages is complete.
//
// The assistant answers questions about the Privacy Policy from a
// generated snapshot (src/data/assistantPublicSources.json). The
// generator used to keep at most 18 passages and 5,000 characters of
// a legal page. When the "Analytics" section was added to the Privacy
// Policy the page grew past both, and the snapshot silently lost the
// paragraphs that say what is NOT measured and how to withdraw — the
// assistant would have described what Google Analytics collects and
// left out what the notice promises.
//
// The generator now keeps legal pages whole and refuses to produce a
// snapshot in which one is cut. These tests hold both halves of that.
// ============================================================

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SCRIPT = 'scripts/generate-assistant-public-sources.mjs';
const SNAPSHOT = path.resolve('src/data/assistantPublicSources.json');
const LEGAL_PAGES = ['/terms', '/privacy', '/accessibility', '/governance-charter'];

interface Page { href: string; content: string }
const snapshot = () => JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8')) as { pages: Page[] };
const page = (href: string) => snapshot().pages.find((entry) => entry.href === href);

function check(env: Record<string, string> = {}) {
  const run = spawnSync(process.execPath, [SCRIPT, '--check'], { encoding: 'utf8', env: { ...process.env, ...env } });
  return { status: run.status, out: run.stdout, err: run.stderr };
}

/** The page as written, reduced to the text of its paragraphs. */
function privacyParagraphs(): string[] {
  const source = fs.readFileSync(path.resolve('../frontend/src/app/privacy/page.tsx'), 'utf8');
  return [...source.matchAll(/<p(?:\s[^>]*)?>([\s\S]*?)<\/p>/g)]
    .map((match) => match[1].replace(/\{[^}]{0,120}\}/g, ' ').replace(/&apos;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim())
    .filter((text) => text.length >= 15);
}

describe('the assistant\'s snapshot of the legal pages', () => {
  it('is current, and the generator has no complaint', () => {
    const run = check();
    expect(run.err).toBe('');
    expect(run.status).toBe(0);
    expect(run.out).toContain('Assistant public sources synchronized');
  });

  it('holds the whole Privacy Policy: every paragraph of the page, to the last one', () => {
    const content = page('/privacy')?.content ?? '';
    const paragraphs = privacyParagraphs();
    // 15 today (3 general, 4 Meta, 4 TikTok, 4 Google Analytics). If fewer are
    // found, the reader above has stopped seeing the page.
    expect(paragraphs.length).toBeGreaterThanOrEqual(15);
    const missing = paragraphs.filter((paragraph) => !content.includes(paragraph));
    expect(missing).toEqual([]);
    expect(content.endsWith(paragraphs[paragraphs.length - 1])).toBe(true);
  });

  it('says for each kind of measurement what is promised, not only what is collected', () => {
    const content = page('/privacy')?.content ?? '';
    for (const sentence of [
      // Meta and Google Ads (one paragraph since Google Ads arrived on main)
      'We cannot recall information already shared with Meta or Google.',
      // TikTok
      'We cannot recall a conversion that has already been shared with TikTok.',
      // Google Analytics: what is never sent, where nothing is measured, and how to stop
      'For Google Analytics we do not send Google your name, email address, phone number, account number, password, PIN or payment details',
      'Some parts of the site are left out of Google Analytics altogether, whatever you choose: pharmacy and health pages and products',
      'Google Analytics is not loaded on those pages, and is switched off there if it was loaded earlier.',
      'You can withdraw at any time below or, when signed in, in the Consent Center.',
      'We cannot recall what has already been sent to Google.',
      // …and that all of it is about Google Analytics, not about the site's own visitor statistics
      'This section is about Google Analytics only.',
    ]) {
      expect(content, sentence).toContain(sentence);
    }
  });

  it('no legal page is at a limit', () => {
    for (const href of LEGAL_PAGES) {
      const entry = page(href);
      expect(entry, href).toBeDefined();
      // 12,000 characters of text plus the description in front of it.
      expect(entry!.content.length, href).toBeLessThan(12_000);
    }
  });
});

describe('the generator refuses to cut a legal page', () => {
  const before = fs.readFileSync(SNAPSHOT, 'utf8');

  it('stops when the page has more characters than it may keep, and says which page', () => {
    const run = check({ WMPC_LEGAL_PAGE_BODY_CAP: '5000' });
    expect(run.status).toBe(1);
    expect(run.err).toMatch(/the text of \/privacy no longer fits \(\d+ passages, \d+ characters; limits 60 and 5000\)/);
    expect(run.err).toContain('Raise LEGAL_PAGE_SNIPPET_CAP / LEGAL_PAGE_BODY_CAP');
    expect(run.out).not.toContain('synchronized');
  });

  it('stops when the page has more passages than it may keep', () => {
    // 18 was the limit that dropped the end of the Analytics section.
    const run = check({ WMPC_LEGAL_PAGE_SNIPPET_CAP: '18' });
    expect(run.status).toBe(1);
    expect(run.err).toMatch(/the text of \/privacy no longer fits \(\d+ passages, \d+ characters; limits 18 and 12000\)/);
  });

  it('a limit that is not a positive whole number is ignored, not obeyed', () => {
    for (const value of ['0', '-5', '12.5', 'none', '']) {
      const run = check({ WMPC_LEGAL_PAGE_BODY_CAP: value, WMPC_LEGAL_PAGE_SNIPPET_CAP: value });
      expect(run.status, value).toBe(0);
    }
  }, 60_000);

  it('the limits can only be lowered for a check: writing the snapshot ignores them', () => {
    const source = fs.readFileSync(path.resolve(SCRIPT), 'utf8');
    // Read only together with --check…
    expect(source).toContain("const raw = process.argv.includes('--check') ? process.env[variable] : undefined;");
    // …and nowhere else is the environment consulted for them.
    expect(source.match(/WMPC_LEGAL_PAGE_[A-Z_]+/g)).toEqual(['WMPC_LEGAL_PAGE_SNIPPET_CAP', 'WMPC_LEGAL_PAGE_BODY_CAP']);
    expect(source.match(/process\.env/g)).toHaveLength(1);
  });

  it('none of this touched the snapshot', () => {
    expect(fs.readFileSync(SNAPSHOT, 'utf8')).toBe(before);
  });
});
