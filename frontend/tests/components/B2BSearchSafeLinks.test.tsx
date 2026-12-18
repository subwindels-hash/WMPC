import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Provider } from 'react-redux';
import { store } from '@/store';

const mocks = vi.hoisted(() => ({ get: vi.fn(), push: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: { get: mocks.get } }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));

import { B2BSearch } from '@/components/b2b-home/B2BHeader';

beforeEach(() => {
  mocks.get.mockReset();
  mocks.push.mockReset();
  mocks.get.mockResolvedValue({ data: { data: {
    suggestions: [],
    tags: [],
    vendors: [{ id: 28, label: 'Kano Textiles', store_url: 'https://evil.example/redirect' }],
  } } });
});

describe('B2B search vendor suggestions', () => {
  it('uses a same-site store fallback instead of a remote destination', async () => {
    render(<Provider store={store}><B2BSearch /></Provider>);
    fireEvent.change(screen.getByRole('combobox', { name: 'Search the marketplace' }), { target: { value: 'kano' } });
    expect(await screen.findByRole('link', { name: /Kano Textiles/ })).toHaveAttribute('href', '/stores/28');
  });
});
