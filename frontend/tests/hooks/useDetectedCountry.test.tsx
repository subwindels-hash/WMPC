import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import useDetectedCountry from '@/hooks/useDetectedCountry';

function Probe() {
  return <span data-testid="country">{useDetectedCountry()}</span>;
}

function stubBrowser(languages: string[], timeZone: string) {
  vi.stubGlobal('navigator', { ...navigator, languages, language: languages[0] ?? '' });
  vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => ({ resolvedOptions: () => ({ timeZone }) }) as never);
}

/** Minimal auth reducer the hook can read and react to. */
function authStore(user: { countryCode?: string | null } | null) {
  return configureStore({
    reducer: {
      auth: (
        state: { user: { countryCode?: string | null } | null } = { user },
        action: { type: string; country?: string },
      ) => {
        if (action.type === 'auth/setCountry') return { user: { countryCode: action.country } };
        if (action.type === 'auth/clear') return { user: null };
        return state;
      },
    },
  });
}

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('useDetectedCountry precedence', () => {
  it('prefers the signed-in account country over browser signals', async () => {
    stubBrowser(['en-US'], 'America/New_York');
    render(<Provider store={authStore({ countryCode: 'KE' })}><Probe /></Provider>);
    expect(await screen.findByTestId('country')).toHaveTextContent('KE');
  });

  it('accepts lowercase account country codes', async () => {
    stubBrowser(['en-US'], 'America/New_York');
    render(<Provider store={authStore({ countryCode: 'gh' })}><Probe /></Provider>);
    expect(await screen.findByTestId('country')).toHaveTextContent('GH');
  });

  it('ignores invalid account country codes and falls back to the browser', async () => {
    stubBrowser(['en-GH'], 'Africa/Accra');
    render(<Provider store={authStore({ countryCode: 'NGA' })}><Probe /></Provider>);
    expect(await screen.findByTestId('country')).toHaveTextContent('GH');
  });

  it('falls back to browser detection for guests (region subtag, then time zone)', async () => {
    stubBrowser(['en'], 'Africa/Nairobi');
    render(<Provider store={authStore(null)}><Probe /></Provider>);
    expect(await screen.findByTestId('country')).toHaveTextContent('KE');
  });

  it('works without a redux Provider (browser detection only)', async () => {
    stubBrowser(['fr-SN'], 'Africa/Dakar');
    render(<Probe />);
    expect(await screen.findByTestId('country')).toHaveTextContent('SN');
  });

  it('stays neutral with no signals at all (never assumes a country)', async () => {
    stubBrowser([], 'Etc/UTC');
    render(<Probe />);
    // SSR/hydration safe neutral state — market/checkout surfaces keep their
    // own authoritative fallback, the flag must not invent a visitor country.
    expect((await screen.findByTestId('country')).textContent).toBe('');
  });

  it('re-resolves when the account signs in or out', async () => {
    stubBrowser(['en-US'], 'America/New_York');
    const store = authStore(null);
    render(<Provider store={store}><Probe /></Provider>);
    // guest → browser detection (US region subtag)
    expect(await screen.findByTestId('country')).toHaveTextContent('US');
    // sign-in with a Ghanaian account → account country wins
    act(() => { store.dispatch({ type: 'auth/setCountry', country: 'GH' }); });
    expect(screen.getByTestId('country')).toHaveTextContent('GH');
    // sign-out (user cleared) → back to browser detection
    act(() => { store.dispatch({ type: 'auth/clear' }); });
    expect(screen.getByTestId('country')).toHaveTextContent('US');
  });
});
