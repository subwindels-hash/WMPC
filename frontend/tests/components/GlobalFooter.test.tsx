import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import GlobalFooter from '@/components/layout/GlobalFooter';
import { store } from '@/store';

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: { href: string; children: ReactNode } & AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>{children}</a>
  ),
}));
vi.mock('next/image', () => ({
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

describe('global footer credit', () => {
  it('shows the copyright line above the WINDELS GROUP credit', () => {
    render(
      <Provider store={store}>
        <GlobalFooter />
      </Provider>,
    );

    const copyright = screen.getByText(`© ${new Date().getFullYear()} Windels Marketplace Community (WMPC)`);
    const credit = screen.getByText(/Proudly powered by/);

    expect(copyright).toBeVisible();
    expect(credit).toHaveTextContent('Proudly powered by WINDELS GROUP & COMPANY');
    // The WINDELS GROUP credit sits below the copyright line.
    expect(copyright.compareDocumentPosition(credit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
