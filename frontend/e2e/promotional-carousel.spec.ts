import { expect, test } from '@playwright/test';

test.describe('Mixed-media promotional carousel', () => {
  test('sits below More products to explore and mixes image/video campaigns', async ({ page }) => {
    await page.goto('/');

    const more = page.getByRole('heading', { name: 'More products to explore' });
    const promo = page.getByTestId('promotional-carousel');
    const gift = page.getByRole('heading', { name: 'Gift cards' });
    await expect(promo).toBeVisible();
    await expect(promo.getByRole('heading', { name: 'Promotions in motion' })).toBeVisible();

    const moreSection = more.locator('xpath=ancestor::section[1]');
    const giftSection = gift.locator('xpath=ancestor::section[1]');
    const [moreBox, promoBox, giftBox] = await Promise.all([
      moreSection.boundingBox(), promo.boundingBox(), giftSection.boundingBox(),
    ]);
    expect(moreBox && promoBox && giftBox).toBeTruthy();
    expect(promoBox!.y).toBeGreaterThan(moreBox!.y + moreBox!.height - 4);
    expect(promoBox!.y - (moreBox!.y + moreBox!.height)).toBeLessThan(32);
    expect(giftBox!.y).toBeGreaterThan(promoBox!.y);

    await expect(promo.locator('[data-promo-card-type="image"]').first()).toBeVisible();
    await expect(promo.locator('[data-promo-card-type="video"]').first()).toBeVisible();
    await expect(promo.locator('[data-promo-card-type="muted_autoplay"]').first()).toBeVisible();
    await expect(promo.locator('a[href="/live"]')).toHaveCount(1);

    await promo.scrollIntoViewIfNeeded();
    const rail = promo.getByRole('region', { name: /Promotional campaigns/ });
    const before = await rail.evaluate((element) => element.scrollLeft);
    await promo.getByRole('button', { name: 'Scroll promotions right' }).click();
    await expect.poll(() => rail.evaluate((element) => element.scrollLeft)).toBeGreaterThan(before);
  });

  test('supports accessible video playback with lazy loading and captions', async ({ page }) => {
    await page.goto('/');
    const promo = page.getByTestId('promotional-carousel');
    await promo.scrollIntoViewIfNeeded();

    const play = promo.getByRole('button', { name: 'Play See it live before you buy promotional video' });
    await expect(play).toBeVisible();
    expect(await promo.locator('[data-testid="promo-video-live-studio"]').count()).toBe(0);

    await play.click();
    const video = promo.locator('[data-testid="promo-video-live-studio"]');
    await expect(video).toBeVisible();
    await expect.poll(() => video.evaluate((element) => !(element as HTMLVideoElement).paused)).toBe(true);
    await expect(video).toHaveJSProperty('muted', false);

    await promo.getByRole('button', { name: 'Mute See it live before you buy video' }).click();
    await expect(video).toHaveJSProperty('muted', true);
    const captions = promo.getByRole('button', { name: 'Turn on captions for See it live before you buy video' });
    await captions.click();
    await expect(promo.getByRole('button', { name: 'Turn off captions for See it live before you buy video' })).toHaveAttribute('aria-pressed', 'true');

    await promo.getByRole('button', { name: 'Pause See it live before you buy video' }).click();
    await expect(video).toHaveJSProperty('paused', true);
  });

  test('muted autoplay is silent, visible-only and respects reduced motion', async ({ page }) => {
    await page.goto('/');
    const promo = page.getByTestId('promotional-carousel');
    await promo.scrollIntoViewIfNeeded();

    const autoplay = promo.locator('[data-testid="promo-video-style-motion"]');
    await expect(autoplay).toBeVisible();
    await expect(autoplay).toHaveJSProperty('muted', true);

    const footer = page.locator('footer').first();
    if (await footer.count()) await footer.scrollIntoViewIfNeeded();
    await expect.poll(() => promo.locator('[data-testid="promo-video-style-motion"]').count()).toBe(0);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload();
    const reducedPromo = page.getByTestId('promotional-carousel');
    await reducedPromo.scrollIntoViewIfNeeded();
    await expect(reducedPromo.locator('[data-testid="promo-video-style-motion"]')).toHaveCount(0);
    await expect(reducedPromo.getByRole('button', { name: 'Play Style that moves you promotional video' })).toBeVisible();
  });
});
