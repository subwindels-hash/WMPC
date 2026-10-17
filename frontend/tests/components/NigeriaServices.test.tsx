import { render, screen } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import NigeriaServices from '@/components/marketplace-home/NigeriaServices';
import { analyze } from '../a11y/harness';

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: { href: string; children: ReactNode } & AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

const SERVICES = [
  ['Airtime', 'AIRTIME'],
  ['Data', 'DATA'],
  ['Electricity', 'ELECTRICITY'],
  ['Cable TV', 'CABLE_TV'],
  ['Water', 'WATER'],
  ['Gas', 'GAS'],
  ['Internet', 'INTERNET'],
  ['School fees', 'EDUCATION'],
] as const;

describe('homepage Nigeria services strip', () => {
  it('renders the Nigeria icon, heading and every service link', () => {
    render(<NigeriaServices />);

    expect(screen.getByRole('heading', { name: 'Nigeria services' })).toBeVisible();

    for (const [label, type] of SERVICES) {
      const link = screen.getByRole('link', { name: label });
      expect(link).toHaveAttribute('href', `/services?type=${type}`);
    }

    expect(screen.getByRole('link', { name: 'See all services' })).toHaveAttribute('href', '/services');
  });

  it('has valid WCAG A/AA structure', async () => {
    const { container } = render(<NigeriaServices />);
    expect(await analyze(container)).toEqual([]);
  });
});
