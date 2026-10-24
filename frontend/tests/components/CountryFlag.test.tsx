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

  it('renders other countries as real SVG flags (flag-icons) with a name tooltip', () => {
    render(<CountryFlag code="GH" />);
    const flag = screen.getByTitle('Ghana');
    // Emoji flags cannot be drawn on Windows browsers — the bundled
    // flag-icons SVG set renders everywhere.
    expect(flag.className).toContain('fi');
    expect(flag.className).toContain('fi-gh');
    expect(flag.getAttribute('aria-hidden')).toBe('true');
  });

  it('renders any valid ISO-2 code through flag-icons', () => {
    render(<CountryFlag code="ke" />);
    expect(screen.getByTitle('Kenya').className).toContain('fi-ke');
  });

  it('falls back to the code text when the value is not a country code', () => {
    render(<CountryFlag code="ZZZ" />);
    expect(screen.getByTitle('ZZZ').textContent).toBe('ZZZ');
  });

  it('accepts sizing classes from the caller', () => {
    const { container } = render(<CountryFlag code="NG" className="h-3.5 w-5 rounded-[2px] ring-1 ring-slate-200" />);
    expect(container.querySelector('svg')?.className.baseVal).toContain('h-3.5');
  });
});
