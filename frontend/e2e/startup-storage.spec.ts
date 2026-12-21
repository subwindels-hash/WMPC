import { expect, test } from '@playwright/test';
import { goto, reload } from './fixtures';

for (const storageMode of ['normal', 'blocked', 'quota-exceeded'] as const) {
  test(`storefront survives ${storageMode} browser storage`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript((mode) => {
      if (mode === 'blocked') {
        for (const name of ['localStorage', 'sessionStorage']) {
          Object.defineProperty(window, name, {
            configurable: true,
            get() { throw new DOMException('Storage access denied', 'SecurityError'); },
          });
        }
      } else if (mode === 'quota-exceeded') {
        Storage.prototype.setItem = () => { throw new DOMException('Storage full', 'QuotaExceededError'); };
      }
    }, storageMode);
    // API downtime must not turn an optional storage failure into a fatal page.
    // No fake catalogue or auth data: exercise the real offline fallbacks.
    await page.route('**/api/v1/**', route => route.fulfill({ status: 503, json: { message: 'Unavailable' } }));
    await goto(page, '/');
    // Hero copy rotates, so assert the storefront structure rather than a slide.
    await expect(page.locator('main h1')).toBeVisible();
    await expect(page.getByTestId('locale-preferences-toggle')).toBeVisible();
    await page.getByTestId('locale-preferences-toggle').click();
    await expect(page.getByText('Application error:', { exact: false })).toHaveCount(0);
    expect(errors).toEqual([]);
    await reload(page);
    await expect(page.locator('main h1')).toBeVisible();
    expect(errors).toEqual([]);
  });
}
