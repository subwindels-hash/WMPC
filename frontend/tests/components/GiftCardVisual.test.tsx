import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import GiftCardVisual from '@/components/giftCardStore/GiftCardVisual';
import { FALLBACK_THEMES } from '@/components/giftCardStore/storeTheme';

const vip = FALLBACK_THEMES.find((t) => t.key === 'BLACK_GOLD_VIP')!;
const silver = FALLBACK_THEMES.find((t) => t.key === 'PLATINUM_SILVER')!;

describe('GiftCardVisual back face', () => {
  it('renders the masked back-face fields a buyer needs', () => {
    render(<GiftCardVisual theme={vip} amount={1000} currency="USD" side="back" serial="WMPC-GC-7F4K-92XQ-1M8D" />);

    expect(screen.getByText('GIFT CARD CODE (MASKED)')).toBeTruthy();
    expect(screen.getByText('WMPC-••••-••••-••••')).toBeTruthy();
    expect(screen.getByText('PIN / SECURITY CODE')).toBeTruthy();
    expect(screen.getByText('••••', { exact: true })).toBeTruthy();
    expect(screen.getByText('SERIAL NUMBER')).toBeTruthy();
    // Printed twice by design: the serial panel and the footer.
    expect(screen.getAllByText('WMPC-GC-7F4K-92XQ-1M8D').length).toBeGreaterThanOrEqual(1);
  });

  it('falls back to a placeholder serial so a preview never prints a guessable code', () => {
    const { container } = render(<GiftCardVisual theme={vip} amount={1000} currency="USD" side="back" serial={null} />);

    expect(screen.getAllByText('WMPC-GC-••••••••').length).toBeGreaterThanOrEqual(1);
    // No XXXX-XXXX-XXXX style code anywhere on a preview face.
    const text = container.textContent ?? '';
    expect(/\b[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}\b/.test(text)).toBe(false);
  });

  it('uses high-contrast face ink (not the print panel ink) on dark finishes', () => {
    render(<GiftCardVisual theme={vip} amount={1000} currency="USD" side="back" serial="WMPC-GC-7F4K-92XQ-1M8D" />);

    const code = screen.getByText('WMPC-••••-••••-••••');
    // panelInk (#0E0C08) on the dark face was the "invisible text" regression.
    expect(code.style.color).toBe('rgb(248, 237, 201)');
  });

  it('keeps the theme identity on the back of the card', () => {
    render(<GiftCardVisual theme={vip} amount={1000} currency="USD" side="back" />);
    expect(screen.getByText('BLACK GOLD VIP')).toBeTruthy();
  });

  it('still prints the value and theme on the front', () => {
    render(<GiftCardVisual theme={silver} amount={1000} currency="USD" />);
    expect(screen.getByText('$1,000')).toBeTruthy();
    expect(screen.getByText('PLATINUM SILVER · USD')).toBeTruthy();
    expect(screen.queryByText('GIFT CARD CODE (MASKED)')).toBeNull();
  });
});
