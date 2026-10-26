import { afterEach, describe, expect, it, vi } from 'vitest';
import { observePreferenceMutations } from '@/lib/platformTranslations';
import { saveLanguage } from '@/components/sourcing-home/preferences';

/**
 * Incremental DOM translation must keep up with client-side renders while
 * only walking the subtrees that actually changed (the old implementation
 * re-walked the whole document on every mutation batch, twice over).
 */
describe('observePreferenceMutations', () => {
  let stop: (() => void) | undefined;

  afterEach(() => {
    stop?.();
    stop = undefined;
    document.body.innerHTML = '';
  });

  it('translates nodes added after observation starts (client render)', async () => {
    saveLanguage('fr');
    document.body.innerHTML = '<main></main>';
    stop = observePreferenceMutations(document.body);

    const paragraph = document.createElement('p');
    paragraph.textContent = 'Track order';
    document.querySelector('main')!.appendChild(paragraph);

    await vi.waitFor(() => expect(paragraph.textContent).toBe('Suivre la commande'));
  });

  it('translates in-place text changes (characterData)', async () => {
    saveLanguage('fr');
    document.body.innerHTML = '<main><p id="label">Fast delivery</p></main>';
    stop = observePreferenceMutations(document.body);

    const label = document.querySelector('#label')!;
    label.textContent = 'Help';

    await vi.waitFor(() => expect(label.textContent).toBe('Aide'));
  });

  it('translates attributes on the added element itself, not just descendants', async () => {
    saveLanguage('fr');
    document.body.innerHTML = '<main></main>';
    stop = observePreferenceMutations(document.body);

    const input = document.createElement('input');
    input.setAttribute('placeholder', 'Track order');
    document.querySelector('main')!.appendChild(input);

    await vi.waitFor(() => expect(input.getAttribute('placeholder')).toBe('Suivre la commande'));
  });

  it('does no translation work for the default English storefront', async () => {
    saveLanguage('en');
    document.body.innerHTML = '<main></main>';
    stop = observePreferenceMutations(document.body);

    const paragraph = document.createElement('p');
    paragraph.textContent = 'Track order';
    document.querySelector('main')!.appendChild(paragraph);

    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(paragraph.textContent).toBe('Track order');
  });
});
