import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import LocalePreferences from '@/components/i18n/LocalePreferences';
import { detectBrowserLocale } from '@/lib/localeDetection';
import { loadManualSelection } from '@/lib/displayCurrency/preferences';
import {
  applyDetectedPreferences,
  isFollowingDevice,
  loadCurrency,
  loadLanguage,
  saveCurrency,
  saveLanguage,
} from '@/components/sourcing-home/preferences';

/**
 * The language/currency control is mounted once globally, so it has to be
 * usable from every route, reflect choices made elsewhere, and hand control
 * back to auto-detection without ever silently overriding a manual pick.
 */

const toggle = () => screen.getByTestId('locale-preferences-toggle');

function openPanel() {
  fireEvent.click(toggle());
  return screen.getByTestId('locale-preferences-panel');
}

describe('LocalePreferences', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.lang = 'en';
    document.documentElement.dir = 'ltr';
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('shows the current language and currency on a pill that is always on screen', () => {
    saveLanguage('fr');
    saveCurrency('EUR');
    render(<LocalePreferences />);

    expect(toggle().textContent).toMatch(/fr/);
    expect(toggle().textContent).toMatch(/EUR/);
    // Fixed and breakpoint-free: reachable on phones as well as desktop.
    const wrapper = toggle().parentElement as HTMLElement;
    expect(wrapper.className).toContain('fixed');
    expect(wrapper.className).toContain('z-[60]');
    expect(wrapper.className).not.toMatch(/(^|\s)(?:hidden|lg:|xl:|md:hidden)(\s|$)/);
    expect(wrapper.className).toContain('print:hidden');
  });

  it('labels the control in the shopper’s language', () => {
    saveLanguage('fr');
    render(<LocalePreferences />);
    expect(toggle().getAttribute('aria-label')).toContain('Langue et devise: Français, NGN');
    expect(toggle().getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(toggle());
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('aria-label')).toBe('Langue et devise');
    expect(dialog.id).toBe(toggle().getAttribute('aria-controls'));
  });

  it('opens a panel with a language selector and the currency that follows the country', () => {
    render(<LocalePreferences />);
    expect(screen.queryByTestId('locale-preferences-panel')).toBeNull();

    const dialog = openPanel();
    expect(within(dialog).getByTestId('locale-preferences-language').tagName).toBe('SELECT');
    // Strict currency isolation: the currency is not a free choice — it is the
    // one the selected country uses, so the panel states it instead of listing
    // every currency in the world.
    const currency = within(dialog).getByTestId('locale-preferences-currency');
    expect(currency.tagName).toBe('P');
    expect(currency.textContent).toContain('NGN');
    expect(within(dialog).getByText('Language')).toBeTruthy();
    expect(within(dialog).getByTestId('locale-preferences-device').textContent).toBe('Use automatic settings');
  });

  it('persists a manual choice and announces it to the rest of the page', () => {
    render(<LocalePreferences />);
    const onPrefsChanged = vi.fn();
    window.addEventListener('wmpc:prefs-changed', onPrefsChanged);

    const dialog = openPanel();
    const language = within(dialog).getByTestId('locale-preferences-language') as HTMLSelectElement;
    const country = within(dialog).getByTestId('locale-preferences-country') as HTMLSelectElement;

    fireEvent.change(language, { target: { value: 'yo' } });
    // Choosing a country carries its currency with it.
    fireEvent.change(country, { target: { value: 'GH' } });

    expect(loadLanguage()).toBe('yo');
    // The client records the COUNTRY; the server resolves its currency (an
    // authoritative country→currency mapping, not a client guess).
    expect(loadManualSelection()?.country).toBe('GH');
    expect(document.documentElement.lang).toBe('yo');
    expect(onPrefsChanged).toHaveBeenCalledTimes(2);
    expect(isFollowingDevice()).toBe(false);
    expect(toggle().textContent).toMatch(/yo/i);
    // The currency shown in the pill comes from the server-resolved context
    // (absent in this isolated render), never from a client-side guess.

    window.removeEventListener('wmpc:prefs-changed', onPrefsChanged);
  });

  it('reacts to a choice made from another selector on the page', () => {
    render(<LocalePreferences />);
    act(() => {
      saveLanguage('sw');
      saveCurrency('KES');
    });

    expect(toggle().textContent).toMatch(/sw/i);
    expect(toggle().textContent).toMatch(/KES/);
  });

  it('hands control back to automatic settings on request', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ country: null }) }));
    saveLanguage('yo');
    saveCurrency('GHS');
    render(<LocalePreferences />);

    const dialog = openPanel();
    expect(isFollowingDevice()).toBe(false);
    expect(within(dialog).queryByTestId('locale-preferences-status')).toBeNull();

    const detected = detectBrowserLocale();
    await act(async () => { fireEvent.click(within(dialog).getByTestId('locale-preferences-device')); });

    expect(isFollowingDevice()).toBe(true);
    expect(loadLanguage()).toBe(detected.language);
    expect(loadCurrency()).toBe(detected.currency);
    expect(within(dialog).getByTestId('locale-preferences-status').textContent).toBe(
      'Using automatic settings',
    );
  });

  it('closes on Escape and on a click outside', () => {
    render(<LocalePreferences />);

    openPanel();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('locale-preferences-panel')).toBeNull();

    openPanel();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByTestId('locale-preferences-panel')).toBeNull();
  });

  it('never overwrites a stored manual choice when detection runs on mount', () => {
    saveLanguage('ig');
    saveCurrency('USD');
    render(<LocalePreferences />);

    applyDetectedPreferences();

    expect(loadLanguage()).toBe('ig');
    expect(loadCurrency()).toBe('USD');
    expect(toggle().getAttribute('aria-label')).toContain('USD');
  });
});
