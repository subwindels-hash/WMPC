import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import CountryFlag from '@/components/ui/CountryFlag';

describe('CountryFlag', () => {
  it('draws the Nigerian tri-band as SVG (never degrades on Windows browsers)', () => {
    const { container } = render(<CountryFlag code="NG" />);
    const svg = container.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.querySelectorAll('rect')).toHaveLength(3);
  });

  it('renders other countries as Unicode flag emoji with a name tooltip', () => {
    render(<CountryFlag code="GH" />);
    const flag = screen.getByTitle('Ghana');
    expect(flag.textContent).toBe('🇬🇭');
    expect(flag.getAttribute('aria-hidden')).toBe('true');
  });

  it('falls back to the country code text when no emoji can be built', () => {
    render(<CountryFlag code="ZZZ" />);
    expect(screen.getByTitle('ZZZ').textContent).toBe('ZZZ');
  });

  it('accepts sizing classes from the caller', () => {
    const { container } = render(<CountryFlag code="NG" className="h-3.5 w-5 rounded-[2px] ring-1 ring-slate-200" />);
    expect(container.querySelector('svg')?.className.baseVal).toContain('h-3.5');
  });
});
