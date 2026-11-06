import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import LocalePreferences from '@/components/i18n/LocalePreferences';
import { loadMarketCountry } from '@/lib/marketPreferences';
import { loadCurrency, loadLanguage } from '@/components/sourcing-home/preferences';

describe('market selector', () => {
  beforeEach(() => { localStorage.clear(); });
  afterEach(cleanup);
  it('switches and persists market defaults without touching the cart', () => {
    localStorage.setItem('wmpc:cart', 'saved cart');
    render(<LocalePreferences />);
    fireEvent.click(screen.getByTestId('locale-preferences-toggle'));
    const panel = screen.getByTestId('locale-preferences-panel');
    fireEvent.change(within(panel).getByTestId('locale-preferences-country'), { target: { value: 'DE' } });
    expect(loadMarketCountry()).toBe('DE');
    expect(loadCurrency()).toBe('EUR');
    expect(loadLanguage()).toBe('de');
    expect(localStorage.getItem('wmpc:cart')).toBe('saved cart');
    cleanup();
    render(<LocalePreferences />);
    expect(screen.getByTestId('locale-preferences-toggle').textContent).toContain('DE');
  });
});
