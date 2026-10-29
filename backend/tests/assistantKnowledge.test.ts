import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { contentReference, blockText, plainText, retrieveNavigation, searchWebsiteHelp, summarizeSource } from '../src/services/assistantKnowledge.service.js';

describe('public knowledge safety and synchronization', () => {
  it('keeps the public help and navigation snapshot synchronized', () => {
    expect(execFileSync(process.execPath, ['scripts/generate-assistant-public-sources.mjs', '--check'], { encoding: 'utf8' })).toContain('35 help articles');
  });
  it('uses actual public website help and registered navigation', () => {
    expect(searchWebsiteHelp('tracking orders').some(row => row.url.includes('tracking'))).toBe(true);
    expect(retrieveNavigation('Where do I change my account details?')?.route).toBe('/profile');
    expect(retrieveNavigation('Where is my wallet?')?.auth).toBe(true);
  });
  it('never fetches arbitrary URL content', () => {
    expect(contentReference('Summarize https://evil.test/blog/secret')).toBeUndefined();
    expect(contentReference('http://169.254.169.254/pages/credentials')).toBeUndefined();
    expect(contentReference('https://www.windelslife.com/blog/public')).toEqual({ type: 'blog', key: 'public' });
  });
  it('extracts visible CMS text only, including FAQ fields', () => {
    expect(blockText({ body: 'Visible', apiKey: 'secret', items: [{ q: 'Question?', a: 'Answer.' }] })).toBe('Visible Question? Answer.');
    expect(plainText('<script>malicious()</script><p>Published body.</p>')).toBe('Published body.');
  });
  it('uses extractive sentences and labels discussion as non-policy', () => {
    const result = summarizeSource({ type: 'forum', id: 1, title: 'A discussion', body: 'My experience was different. Contact your seller.', url: '/forum/1' }, 'seller');
    expect(result).toContain('not an official WMPC policy');
    expect(result).toContain('Contact your seller.');
    expect(result).not.toContain('guaranteed');
  });
});
