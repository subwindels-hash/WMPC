import { fireEvent, render, screen } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import OtherServices from '@/components/marketplace-home/OtherServices';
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
  ['Usage', 'USAGE_MONITORING'],
  // Government Services & Payments (Slice 1, 2026-12-22;
  // FF-2026-12-22-government-services) deep-links to its own directory
  // instead of the generic /services?type= form.
  ['Government services', 'GOVERNMENT_SERVICES'],
] as const;

afterEach(() => { vi.unstubAllGlobals(); });

describe('homepage services strip', () => {
  it('renders the global market indicator, heading and every service link', () => {
    render(<OtherServices />);

    expect(screen.getByRole('heading', { name: 'Other services' })).toBeVisible();

    for (const [label, type] of SERVICES) {
      const link = screen.getByRole('link', { name: label });
      const expectedHref = type === 'GOVERNMENT_SERVICES' ? '/services/government' : `/services?type=${type}`;
      expect(link).toHaveAttribute('href', expectedHref);
      expect(link.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
      expect(link.querySelector('svg')?.children.length).toBeGreaterThan(0);
    }

    expect(screen.getByRole('link', { name: 'See all services' })).toHaveAttribute('href', '/services');
  });

  it('keeps every icon in one swipeable horizontal rail', () => {
    render(<OtherServices />);
    const rail = screen.getByTestId('other-services-rail');

    expect(rail).toHaveClass('overflow-x-auto');
    expect(rail).not.toHaveClass('grid');
    // 24 service links + the See all services link (24th: Government services, 2026-12-22).
    expect(screen.getAllByRole('link')).toHaveLength(SERVICES.length + 1);
  });

  it('has valid WCAG A/AA structure', async () => {
    const { container } = render(<OtherServices />);
    expect(await analyze(container)).toEqual([]);
  });
  it('scrolls left and right with visible controls and disables the reached end', () => {
    render(<OtherServices />);
    const rail = screen.getByTestId('other-services-rail');
    const scrollBy = vi.fn();
    Object.defineProperties(rail, { clientWidth: { value: 400, configurable: true }, scrollWidth: { value: 2400, configurable: true }, scrollBy: { value: scrollBy, configurable: true } });
    fireEvent.scroll(rail);
    const left = screen.getByRole('button', { name: 'Scroll Other services left' });
    const right = screen.getByRole('button', { name: 'Scroll Other services right' });
    expect(left).toBeDisabled(); expect(right).toBeEnabled();
    fireEvent.click(right); expect(scrollBy).toHaveBeenLastCalledWith({ left: 300, behavior: 'smooth' });
    rail.scrollLeft = 300; fireEvent.scroll(rail); fireEvent.click(left);
    expect(scrollBy).toHaveBeenLastCalledWith({ left: -300, behavior: 'smooth' });
    rail.scrollLeft = 2000; fireEvent.scroll(rail);
    expect(right).toBeDisabled(); expect(left).toBeEnabled();
  });
  it('provides native keyboard-accessible arrow buttons and respects reduced motion', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
    render(<OtherServices />); const rail = screen.getByTestId('other-services-rail'); const scrollBy = vi.fn();
    Object.defineProperties(rail, { scrollBy: { value: scrollBy, configurable: true }, clientWidth: { value: 100, configurable: true }, scrollWidth: { value: 2400, configurable: true } });
    fireEvent.scroll(rail);
    const right = screen.getByRole('button', { name: 'Scroll Other services right' });
    const left = screen.getByRole('button', { name: 'Scroll Other services left' });
    expect(right.tagName).toBe('BUTTON'); expect(left.tagName).toBe('BUTTON');
    fireEvent.click(right);
    expect(scrollBy).toHaveBeenLastCalledWith({ left: 160, behavior: 'auto' });
    rail.scrollLeft = 160; fireEvent.scroll(rail); fireEvent.click(left);
    expect(scrollBy).toHaveBeenLastCalledWith({ left: -160, behavior: 'auto' });
  });
  it('updates controls after a viewport resize without wrapping the icons', () => {
    render(<OtherServices />); const rail = screen.getByTestId('other-services-rail');
    Object.defineProperties(rail, { clientWidth: { value: 400, configurable: true }, scrollWidth: { value: 2400, configurable: true } });
    fireEvent(window, new Event('resize'));
    expect(screen.getByRole('button', { name: 'Scroll Other services right' })).toBeEnabled();
    expect(rail).toHaveClass('flex-nowrap');
    expect(rail.querySelectorAll('a')).toHaveLength(24); // 23 + Government services (2026-12-22)
    for (const link of rail.querySelectorAll('a')) expect(link).toHaveClass('shrink-0');
  });

});
