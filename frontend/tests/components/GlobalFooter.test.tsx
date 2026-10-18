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

describe('footer brand row', () => {
  it('places the marketplace description beside the footer logo on one line', () => {
    render(
      <Provider store={store}>
        <GlobalFooter />
      </Provider>,
    );

    const logo = screen.getByRole('link', { name: 'Windels Marketplace Community home' });
    const description = screen.getByText(/WMPC is a global professional e-commerce marketplace/);

    expect(description).toHaveTextContent(
      'WMPC is a global professional e-commerce marketplace connecting vendors, creators and service providers with buyers. Compare published products, review supplier information and discuss your sourcing needs.',
    );
    // Same row: the description is a sibling of the logo link.
    expect(logo.parentElement).toBe(description.parentElement);
  });
});

describe('footer newsletter row', () => {
  it('places Sign in to choose email updates directly beside Get deals, drops & vendor offers first', () => {
    render(
      <Provider store={store}>
        <GlobalFooter />
      </Provider>,
    );

    const heading = screen.getByRole('heading', { name: 'Get deals, drops & vendor offers first' });
    const subtitle = screen.getByText('Choose marketplace news and offers in your account. You can unsubscribe at any time.');
    const cta = screen.getByRole('link', { name: 'Sign in to choose email updates' });

    expect(heading.parentElement).toBe(subtitle.parentElement);
    expect(heading.parentElement?.parentElement).toBe(cta.parentElement);
    expect(cta.parentElement).toHaveClass('flex');
    expect(cta.parentElement).not.toHaveClass('justify-between');
  });
});

describe('footer trust row', () => {
  it('stacks factual marketplace guidance below the logo with a white line under the return policy', () => {
    render(
      <Provider store={store}>
        <GlobalFooter />
      </Provider>,
    );

    const promises = screen.getByRole('list', { name: 'Marketplace guidance' });
    expect(promises).toHaveClass('flex', 'flex-nowrap');
    expect(promises).not.toHaveClass('flex-col');

    const items = [
      screen.getByText('🛡️ Review return and dispute policies'),
      screen.getByText('🚚 Check delivery availability at checkout'),
      screen.getByText('⭐ Check supplier verification and published reviews'),
    ];

    for (const item of items) {
      expect(item.parentElement).toBe(promises);
    }

    // Sits directly below the logo row, outside the link columns.
    const logo = screen.getByRole('link', { name: 'Windels Marketplace Community home' });
    expect(logo.compareDocumentPosition(promises) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(promises.querySelector('a')).toBeNull();

    // A full-width white line closes the list, under all three points.
    const whiteLine = screen.getByTestId('footer-guidance-line');
    expect(whiteLine).toBe(promises);
    expect(whiteLine).toHaveClass('border-b', 'border-white/25');
    expect(promises.lastElementChild?.textContent).toBe('⭐ Check supplier verification and published reviews');

    // A white hairline divides the logo row from the trust points.
    const divider = screen.getByTestId('footer-brand-divider');
    expect(divider).toHaveClass('bg-white/25');
    expect(divider).toHaveAttribute('aria-hidden', 'true');
    expect(divider.previousElementSibling?.contains(logo)).toBe(true);
    expect(divider.nextElementSibling).toBe(promises);

    // The second white line sits directly below the 🌍 / 🗣️ / ♿ / 🔐 chip row.
    const secondLine = screen.getByTestId('footer-second-line');
    expect(secondLine.previousElementSibling?.textContent).toContain('🔐 Account protection');
    expect(secondLine).toHaveClass('h-px', 'bg-white/25');

    // A full-width white line sits between the first row of link columns (Shop …)
    // and the row beginning with Company. It is shown only at the three-column size.
    const gridLine = screen.getByTestId('footer-grid-line');
    expect(gridLine).toHaveClass('h-px', 'bg-white/25', 'col-span-full', 'hidden', 'sm:block', 'lg:hidden');
    expect(gridLine.previousElementSibling?.querySelector('h3')?.textContent).toBe('Sell & Grow');
    expect(gridLine.nextElementSibling?.querySelector('h3')?.textContent).toBe('Company');
    expect(screen.queryByTestId('footer-bottom-line')).toBeNull();

  });
});


describe('factual footer guidance', () => {
  it('does not imply universal verification, protection or tracked delivery', () => {
    render(<Provider store={store}><GlobalFooter /></Provider>);
    expect(screen.queryByText(/Escrow-backed payments/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Identity and quality checks before listing/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Tracked local & international delivery/i)).not.toBeInTheDocument();
    expect(screen.getByText('Availability depends on supplier and destination')).toBeInTheDocument();
    expect(screen.getByText('Check published verification and reviews')).toBeInTheDocument();
  });
});
