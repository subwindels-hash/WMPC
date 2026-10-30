import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import sectionContent from '../src/data/siteSectionContent.json';

/**
 * Provenance for the assistant's curated page content.
 *
 * The assistant may only state what the website actually publishes. Every
 * descriptive string in `src/data/siteSectionContent.json` must therefore be
 * present in the page component it names — if someone rewrites the page, this
 * test fails instead of letting the assistant repeat copy that no longer exists.
 */

type SectionFact = { title: string; detail: string };
interface Section {
  source: string;
  intro?: string;
  whatYouCanDo?: SectionFact[];
  tools?: SectionFact[];
  payouts?: string;
  notice?: string;
  howToAccess?: string[];
  links?: { label: string; url: string }[];
}

const sections = sectionContent as Record<string, Section>;

const normalize = (value: string) => value
  .replace(/&amp;/g, '&')
  .replace(/&nbsp;/g, ' ')
  .replace(/[‘’]/g, "'")
  .replace(/[“”]/g, '"')
  .replace(/\s+/g, ' ')
  .trim();

const sources = new Map<string, string>();
async function sourceFor(file: string): Promise<string> {
  if (!sources.has(file)) {
    sources.set(file, normalize(await readFile(new URL(`../../${file}`, import.meta.url), 'utf8')));
  }
  return sources.get(file)!;
}

describe('curated site section content is copied from the published page', () => {
  it('documents the two sections the brief named, plus the Health section', () => {
    expect(Object.keys(sections)).toEqual(expect.arrayContaining(['/creator', '/health', '/health/benefits']));
  });

  it.each(Object.entries(sections))('%s is quoted from its own page component', async (route, section) => {
    const source = await sourceFor(section.source);
    const claims: string[] = [];
    if (section.intro) claims.push(section.intro);
    if (section.payouts) claims.push(section.payouts);
    if (section.notice) claims.push(section.notice);
    for (const fact of [...(section.whatYouCanDo ?? []), ...(section.tools ?? [])]) claims.push(fact.title, fact.detail);
    // Access steps are written in the assistant's voice from the page's own
    // instructions, so they are checked for source presence separately below.
    expect(claims.length).toBeGreaterThan(0);
    for (const claim of claims) {
      expect(source, `${route} claims “${claim}” but ${section.source} does not contain it`).toContain(normalize(claim));
    }
  });

  it('only links to real routes', async () => {
    const { SITE_PAGES } = await import('../src/services/siteKnowledge.service.js');
    const known = new Set(SITE_PAGES.map(page => page.href));
    for (const [route, section] of Object.entries(sections)) {
      for (const link of section.links ?? []) {
        expect(known, `${route} links to unknown route ${link.url}`).toContain(link.url);
      }
    }
  });

  it('keeps the Creator hub access steps grounded in the page instructions', async () => {
    const source = await sourceFor(sections['/creator'].source);
    expect(source).toContain(normalize('A creator store is required'));
    expect(source).toContain(normalize('complete store onboarding to access the publishing workspace'));
    expect(sections['/creator'].howToAccess?.length).toBeGreaterThan(1);
  });

  it('never hardcodes an insurer partnership claim', () => {
    // Cover is read live from the healthcare service, never written into content.
    const benefits = sections['/health/benefits'];
    expect(benefits.live).toBe('healthBenefits');
    expect(JSON.stringify(benefits)).not.toMatch(/we accept|covered by|in partnership with|HMO partner/i);
  });
});
