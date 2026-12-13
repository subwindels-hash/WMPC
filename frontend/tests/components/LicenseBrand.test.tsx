import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { BrandPanel } from '@/components/licensing/BrandPanel';
import Branding from '@/app/vendor/products/licensing/Branding';
import BrandQueue from '@/app/dashboard/admin/licensing/BrandQueue';
import Guides from '@/components/licensing/Guides';
const api = vi.hoisted(() => ({ get: vi.fn(), request: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: api }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn() } }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const brand = {
  name: 'Forest Studio',
  color: '#123456',
  docsUrl: 'https://docs.example.org/manual',
  helpUrl: 'https://docs.example.org/help',
  labels: [
    { locale: 'en', docs: 'Read manual', help: 'Get help' },
    { locale: 'fr', docs: 'Lire le guide', help: 'Aide' },
  ],
};
const row = { id: 5, revision: 2, version: 1, sellerId: 6, productId: 9, content: brand, state: 'PENDING' };
function setup(data: object) {
  api.get.mockResolvedValue({ data: { data } });
  api.request.mockResolvedValue({ data: { data: {} } });
}
it('keeps Windels issuer and support independent, falls back by language and suppresses referrers', () => {
  const { rerender } = render(<BrandPanel brand={brand} locale="fr-CA" />);
  expect(screen.getByText('License issued by Windels')).toBeVisible();
  expect(screen.getByText('Windels support')).toHaveAttribute('href', '/help');
  const docs = screen.getByRole('link', { name: /Lire le guide/ });
  expect(docs).toHaveAttribute('href', brand.docsUrl);
  expect(docs).toHaveAttribute('rel', 'noopener noreferrer');
  rerender(<BrandPanel brand={brand} locale="yo-NG" />);
  expect(screen.getByRole('link', { name: /Read manual/ })).toHaveAttribute('referrerpolicy', 'no-referrer');
  rerender(<BrandPanel brand={{ ...brand, docsUrl: 'javascript:test' }} />);
  expect(screen.queryByText('Forest Studio')).not.toBeInTheDocument();
});
it('shows resources only on managed buyer guides even if a public response contains brand data', async () => {
  setup({ items: [], brand });
  const { rerender } = render(<Guides buyer licenseId="unit" productId={9} />);
  expect(await screen.findByText('Forest Studio')).toBeVisible();
  rerender(<Guides productId={9} />);
  await screen.findByText(/No guides available/);
  expect(screen.queryByText('Forest Studio')).not.toBeInTheDocument();
});
it('submits a new revision with localized labels but cannot publish a pending preview', async () => {
  setup({ host: 'docs.example.org', items: [row], live: null });
  render(<Branding productId={9} />);
  expect(await screen.findByText('Forest Studio')).toBeVisible();
  expect(screen.queryByRole('button', { name: /Publish/ })).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /Read manual/ })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Seller display name'), { target: { value: 'Leaf' } });
  fireEvent.change(screen.getByLabelText('Documentation URL'), { target: { value: brand.docsUrl } });
  fireEvent.change(screen.getByLabelText('Help URL'), { target: { value: brand.helpUrl } });
  fireEvent.click(screen.getByText('Add translation'));
  fireEvent.change(screen.getAllByLabelText('Language tag')[1], { target: { value: 'fr' } });
  fireEvent.change(screen.getAllByLabelText('Documentation label')[1], { target: { value: 'Lire le guide' } });
  fireEvent.change(screen.getAllByLabelText('Help label')[1], { target: { value: 'Aide' } });
  fireEvent.click(screen.getByText('Submit for review'));
  await waitFor(() => expect(api.request).toHaveBeenCalledOnce());
  expect(api.request.mock.calls[0][0].data).toMatchObject({
    action: 'SUBMIT',
    content: { name: 'Leaf', labels: [{ locale: 'en' }, brand.labels[1]] },
  });
});
it('pins the source and current versions on rollback', async () => {
  setup({ items: [{ ...row, state: 'ARCHIVED', version: 4 }], live: { ...row, id: 8, state: 'LIVE', version: 3 } });
  render(<Branding productId={9} />);
  fireEvent.click(await screen.findByText('Roll back to revision 2'));
  await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
  expect(api.request.mock.calls[0][0].data).toEqual({
    action: 'ROLLBACK',
    id: 5,
    version: 4,
    liveId: 8,
    liveVersion: 3,
  });
});
it('staff approval carries case scope, reason and version but never publishes', async () => {
  setup({ items: [row] });
  const headers = { 'X-Tenant-ID': '4', 'X-Case-Reason': 'Case review' };
  render(<BrandQueue headers={headers} />);
  fireEvent.change(await screen.findByRole('combobox'), { target: { value: 'APPROVE' } });
  fireEvent.change(screen.getByLabelText('Review reason'), { target: { value: 'Identity verified' } });
  fireEvent.click(screen.getByText('Record decision'));
  await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
  expect(api.request.mock.calls[0][0]).toMatchObject({
    url: '/licensing/admin/branding/5',
    headers: { ...headers, 'If-Match': '"1"' },
    data: { action: 'APPROVE', reason: 'Identity verified' },
  });
});
