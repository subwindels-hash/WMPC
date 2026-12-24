import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { copyContent } from '@/components/homepage-builder/copyContent';
import FaqSection from '@/components/seo/FaqSection';
import ProfessionalPageShell from '@/components/layout/ProfessionalPageShell';

vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: any) => <a href={href} {...rest}>{children}</a> }));

describe('copying a page’s built-in text', () => {
  it('reads a real content page into sections', () => {
    const { container } = render(
      <ProfessionalPageShell eyebrow="Support" title="Shipping & delivery" intro="Vendors ship with tracked partners." path="/shipping"
        sections={[{ heading: 'Tracking', body: <p>Follow it from <a href="/track-order">Track Order</a>.</p> }]}>
        <FaqSection items={[{ question: 'Who pays?', answer: 'Shown at checkout.' }]} heading="Delivery questions" />
      </ProfessionalPageShell>,
    );
    const sections = copyContent(container);
    expect(sections[0]!.settings).toMatchObject({ eyebrow: 'Support', title: 'Shipping & delivery', subtitle: 'Vendors ship with tracked partners.' });
    const tracking = sections.find((s) => s.settings.title === 'Tracking')!;
    expect(tracking.settings).toMatchObject({ body: 'Follow it from Track Order.', links: [{ label: 'Track Order', url: '/track-order' }] });
    expect(sections.find((s) => s.settings.title === 'Delivery questions')!.settings).toMatchObject({ eyebrow: 'Answers', body: 'Who pays?\nShown at checkout.' });
    expect(JSON.stringify(sections)).not.toContain('🌍');
    for (const section of sections) expect(section.placement).toBe('after');
  });

  it('skips builder sections and forms, drops unsafe addresses and splits long text', () => {
    const root = document.createElement('div');
    root.innerHTML = `<div data-testid="page-sections-before"><h2>Mine</h2></div><form><p>Field</p></form>
      <h2>Long</h2><p><a href="javascript:alert(1)">bad</a> ${'word '.repeat(900)}</p><img src="data:image/png;base64,xx"><img src="/a.png" alt="A">`;
    const sections = copyContent(root);
    const text = JSON.stringify(sections);
    expect(text).not.toMatch(/Mine|Field|javascript:|data:image/);
    expect(sections).toHaveLength(2);
    expect(sections[0]).toMatchObject({ type: 'imageText', settings: { title: 'Long', imageUrl: '/a.png', alt: 'A' } });
    for (const s of sections) expect(s.settings.body!.length).toBeLessThanOrEqual(3000);
  });

  it('returns nothing for an empty page', () => {
    expect(copyContent(document.createElement('div'))).toEqual([]);
  });
});
