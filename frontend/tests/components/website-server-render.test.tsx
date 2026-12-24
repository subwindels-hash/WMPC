import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { render, screen, within } from '@testing-library/react';
import PageSections from '@/components/homepage-builder/PageSections';
import { newSection, type PublishedLayout } from '@/components/homepage-builder/types';
import Sidebar from '@/components/layout/Sidebar';
import { middleware } from '@/middleware';
import { NextRequest } from 'next/server';

vi.mock('next/navigation', () => ({ usePathname: () => '/dashboard' }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: any) => <a href={href} {...rest}>{children}</a> }));
let role = 'SUPER_ADMIN';
vi.mock('react-redux', () => ({ useSelector: (select: any) => select({ auth: { user: { roleName: role } } }) }));

const layout = (mode: 'around' | 'replace') => ({
  page: { mode, background: '', hideHeader: false, hideFooter: false },
  sections: [newSection('text', { title: 'Our story', body: 'Edited wording.' }), newSection('text', { title: 'Second' })],
  data: {},
}) as unknown as PublishedLayout;

describe('published pages in the server HTML', () => {
  it('renders sections as markup, with one main heading on a replaced page', () => {
    const replaced = renderToString(<PageSections layout={layout('replace')} placement="after" preview={false} />);
    expect(replaced).toMatch(/<h1[^>]*>Our story<\/h1>/);
    expect(replaced).toMatch(/<h2[^>]*>Second<\/h2>/);
    expect(replaced).toContain('Edited wording.');
    // A page that keeps its own content already has its heading.
    expect(renderToString(<PageSections layout={layout('around')} placement="after" preview={false} />)).not.toContain('<h1');
  });

  it('tells the layout which page was asked for, ignoring what a visitor sends', () => {
    const response = middleware(new NextRequest('https://www.windelslife.com/about', { headers: { 'x-wmpc-path': '/faq' } }));
    expect(response.headers.get('x-middleware-request-x-wmpc-path')).toBe('/about');
  });
});

describe('Website Management menu group', () => {
  it.each(['SUPER_ADMIN', 'ADMIN'])('holds the builders and the slider manager for %s', (name) => {
    role = name;
    render(<Sidebar />);
    const group = screen.getByRole('group', { name: 'Website Management' });
    expect(within(group).getAllByRole('link').map((a) => a.getAttribute('href')))
      .toEqual(['/dashboard/admin/homepage-builder', '/dashboard/admin/page-builder', '/dashboard/admin/page-builder?view=sliders']);
  });

  it('is not offered to vendors', () => {
    role = 'VENDOR';
    render(<Sidebar />);
    expect(screen.queryByRole('group', { name: 'Website Management' })).toBeNull();
  });
});
