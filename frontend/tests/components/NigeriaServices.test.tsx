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
  ['Social media marketing', 'SMM'],
  ['Bulk SMS', 'BULK_SMS'],
  ['Flights', 'FLIGHT'],
  ['NIN / BVN', 'NIN_BVN'],
  ['CAC', 'CAC'],
  ['Trademark', 'TRADEMARK'],
  ['VTU top-up', 'VTU'],
  ['Virtual number', 'VIRTUAL_NUMBER'],
  ['VoIP calls', 'VOIP'],
  ['SMS', 'SMS'],
  ['WhatsApp', 'WHATSAPP'],
  ['Email', 'EMAIL'],
  ['OTP', 'OTP'],
  ['eSIM', 'ESIM'],
  ['Bank withdrawal', 'BANK_WITHDRAWAL'],
  ['Usage', 'USAGE_MONITORING'],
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

  it('keeps every icon in one swipeable horizontal rail', () => {
    render(<NigeriaServices />);
    const rail = screen.getByTestId('nigeria-services-rail');

    expect(rail).toHaveClass('overflow-x-auto');
    expect(rail).not.toHaveClass('grid');
    // 24 service links + the See all services link.
    expect(screen.getAllByRole('link')).toHaveLength(SERVICES.length + 1);
  });

  it('has valid WCAG A/AA structure', async () => {
    const { container } = render(<NigeriaServices />);
    expect(await analyze(container)).toEqual([]);
  });
});
