import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import EditProductPage from '@/app/vendor/products/[id]/edit/page';
import MediaManager from '@/components/products/MediaManager';
import InventoryPanel from '@/components/products/InventoryPanel';

const mocks = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), post: vi.fn(), id: '9' }));
vi.mock('@/lib/api', () => ({ default: mocks }));
vi.mock('next/navigation', () => ({ useParams: () => ({ id: mocks.id }), useRouter: () => ({ replace: vi.fn(), push: vi.fn() }), usePathname: () => '/vendor/products/9/edit' }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/components/location/AdvancedLocationSelector', () => ({ default: () => <p>Location control tested separately</p> }));
const product = { id: 9, vendor_id: 7, name: 'Owned test product', price: '25', currency: 'USD', description: 'Existing description', stock: 4, status: 'DRAFT', product_type: 'PHYSICAL', tags: ['keep-this-tag'], variations: [] };
const inventory = { quantity: 12, reserved: 2, available: 10, incoming: 3, damaged: 0, low_stock_threshold: 2, restock_threshold: 4 };
function editor() {
  const store = configureStore({ reducer: { auth: () => ({ user: { id: 7, roleName: 'VENDOR' }, isAuthenticated: true, isLoading: false, hasInitialized: true }) } });
  return render(<Provider store={store}><EditProductPage /></Provider>);
}
// PHYSICAL/DIGITAL products open the ProductWizard by default (docs/product-management-engine-report.md).
// These assertions cover the classic editor, reachable via ?classic=1 (the page's "Open classic editor" link).
beforeEach(() => {
  mocks.id = '9'; mocks.get.mockReset(); mocks.put.mockReset(); mocks.post.mockReset();
  window.history.replaceState({}, '', '/vendor/products/9/edit?classic=1');
  mocks.get.mockImplementation((url: string) => Promise.resolve({ data: { data: url.startsWith('/unified-products') ? product : url.startsWith('/catalog/inventory') ? inventory : url.startsWith('/catalog/media') ? [] : null } }));
});

describe('owner product editor with the supported core fields', () => {
  it('saves only supported core fields through the existing product endpoint', async () => {
    mocks.put.mockResolvedValue({ data: { data: { ...product, name: 'Updated test product' } } });
    editor(); await screen.findByRole('heading', { name: product.name });
    fireEvent.change(screen.getByRole('textbox', { name: 'Product name' }), { target: { value: 'Updated test product' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save product details' }));
    expect(await screen.findByText('Product details saved.')).toBeInTheDocument();
    expect(mocks.put).toHaveBeenCalledWith('/products/9', { name: 'Updated test product', description: 'Existing description', price: 25, currency: 'USD', stock: 4 });
    expect(mocks.put.mock.calls[0][1]).not.toHaveProperty('tags');
    expect(mocks.put.mock.calls[0][1]).not.toHaveProperty('product_type');
    expect(screen.getByRole('spinbutton', { name: 'Price (USD)' })).toBeInTheDocument();
  });
  it('keeps unsaved edits and never reports a failed save as successful', async () => {
    mocks.put.mockRejectedValue(new Error('permission denied'));
    editor(); await screen.findByRole('heading', { name: product.name });
    fireEvent.change(screen.getByRole('textbox', { name: 'Product name' }), { target: { value: 'Unsaved text' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save product details' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('not confirmed saved');
    expect(screen.getByRole('textbox', { name: 'Product name' })).toHaveValue('Unsaved text');
    expect(screen.queryByText('Product details saved.')).not.toBeInTheDocument();
  });
  it('rejects an unconfirmed success response instead of manufacturing a saved record', async () => {
    mocks.put.mockResolvedValue({ data: { data: {} } });
    editor(); await screen.findByRole('heading', { name: product.name });
    fireEvent.click(screen.getByRole('button', { name: 'Save product details' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('not confirmed saved');
  });
  it('shows load failure and a working retry instead of an endless skeleton', async () => {
    mocks.get.mockRejectedValue(new Error('offline'));
    editor(); expect(await screen.findByRole('alert')).toHaveTextContent('could not be opened');
    mocks.get.mockResolvedValue({ data: { data: product } });
    fireEvent.click(screen.getByRole('button', { name: 'Retry product' }));
    expect(await screen.findByRole('heading', { name: product.name })).toBeInTheDocument();
  });
  it('does not mount owner management tools for a different supplier', async () => {
    mocks.get.mockResolvedValue({ data: { data: { ...product, vendor_id: 88 } } });
    editor(); await screen.findByRole('alert');
    expect(screen.queryByRole('button', { name: 'Save product details' })).not.toBeInTheDocument();
    expect(mocks.get.mock.calls.some(([url]) => url.startsWith('/catalog/inventory'))).toBe(false);
  });
  it('does not request an invalid product reference', async () => {
    mocks.id = 'not-an-id'; editor();
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid product reference');
    expect(mocks.get).not.toHaveBeenCalled();
  });
  it('offers applicable supplier transitions, never approval or feature overrides', async () => {
    editor(); await screen.findByRole('heading', { name: product.name });
    expect(screen.getByRole('button', { name: 'Pending Review' })).toBeInTheDocument();
    for (const name of ['Approved', 'Rejected', 'Featured', 'Published']) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    mocks.post.mockResolvedValue({ data: { data: { ...product, status: 'PENDING_REVIEW' } } });
    fireEvent.click(screen.getByRole('button', { name: 'Pending Review' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Draft' })).toBeInTheDocument());
    expect(mocks.post).toHaveBeenCalledWith('/catalog/approval/9/transition', { toStatus: 'PENDING_REVIEW', note: '' });
  });
});

describe('real inventory records', () => {
  it('renders server ledger values and never the old demo counts', async () => {
    render(<InventoryPanel productId={9} />);
    expect(await screen.findByText('12')).toBeInTheDocument();
    expect(mocks.get).toHaveBeenCalledWith('/catalog/inventory/9', expect.objectContaining({ signal: expect.any(AbortSignal) }));
    expect(screen.queryByText('95')).not.toBeInTheDocument();
  });
  it('shows an error with no substituted stock values and supports retry', async () => {
    mocks.get.mockRejectedValue(new Error('offline')); render(<InventoryPanel productId={9} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('No stock values have been substituted');
    expect(screen.queryByText('100')).not.toBeInTheDocument();
    mocks.get.mockResolvedValue({ data: { data: inventory } });
    fireEvent.click(screen.getByRole('button', { name: 'Refresh inventory' }));
    expect(await screen.findByText('12')).toBeInTheDocument();
  });
});

describe('persisted media URL management', () => {
  it('saves real media records without simulated uploads or captures', async () => {
    render(<MediaManager productId={9} />); await screen.findByText('No media records.');
    mocks.post.mockResolvedValue({ data: { data: { id: 22, url: 'https://example.test/photo.jpg' } } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Media URL' }), { target: { value: 'https://example.test/photo.jpg' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save media URL' }));
    expect(await screen.findByText(/Media URL saved/)).toBeInTheDocument();
    expect(mocks.post).toHaveBeenCalledWith('/catalog/media/9', { url: 'https://example.test/photo.jpg', alt: '', type: 'image', isPrimary: false });
    expect(screen.queryByRole('button', { name: /Capture|Upload/ })).not.toBeInTheDocument();
  });
  it('preserves a URL after server rejection instead of appending a fake record', async () => {
    mocks.post.mockRejectedValue(new Error('denied'));
    render(<MediaManager productId={9} />); await screen.findByText('No media records.');
    fireEvent.change(screen.getByRole('textbox', { name: 'Media URL' }), { target: { value: 'https://example.test/photo.jpg' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save media URL' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('not confirmed saved');
    expect(screen.getByRole('textbox', { name: 'Media URL' })).toHaveValue('https://example.test/photo.jpg');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
