import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Offers, useLicenseCheckout } from '@/components/licensing/Offer';
import cart, { addToCart, removeItem, setQuantity, groupCartByVendor } from '@/store/cartSlice';
import { checkoutSignature } from '@/lib/checkout';
import type { CartItem } from '@/types/store.types';
const get = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api', () => ({ default: { get } }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});
const basic = {
  productId: 1,
  vendorId: 2,
  vendorName: 'Store',
  name: 'Basic',
  price: 49,
  quantity: 1,
  licenseRevisionId: 3,
};
const pro = { ...basic, name: 'Professional', price: 79.5, licenseRevisionId: 4 };
const packages = [basic, pro].map((i) => ({
  licenseRevisionId: i.licenseRevisionId,
  revision: 1,
  termsDigest: i.name,
  terms: {
    name: i.name,
    type: 'LIFETIME',
    price: { amount: i.price.toFixed(2), currency: 'NGN' },
    activation: { limit: 1, environments: ['PRODUCTION'] },
    use: { mode: 'PERPETUAL' },
    updates: { mode: 'NONE' },
    support: { mode: 'NONE' },
    terms: 'Terms',
    refundPolicy: 'Policy',
  },
}));
function Checkout({ items }: { items: CartItem[] }) {
  const { panel, valid } = useLicenseCheckout(items);
  return (
    <>
      {panel}
      <button disabled={!valid}>Pay</button>
    </>
  );
}
function catalog(items = packages) {
  get.mockImplementation(async (path: string) => ({
    data: { data: path.endsWith('managed-products') ? [1] : { packages: true, items } },
  }));
}
it('combines only matching package quantities and separates retry keys', () => {
  let state = cart(undefined, addToCart(basic));
  state = cart(state, addToCart(pro));
  state = cart(state, addToCart(pro));
  expect(groupCartByVendor(state.items)[0].subtotal).toBe(208);
  state = cart(state, setQuantity({ ...basic, quantity: 3 }));
  expect(state.items.map((i) => i.quantity)).toEqual([3, 2]);
  expect(cart(state, removeItem(pro)).items).toHaveLength(1);
  const signature = (i: CartItem) => checkoutSignature(groupCartByVendor([i]), '', 'WALLET');
  expect(signature(basic)).not.toBe(signature(pro));
});
it('updates the displayed package selection with its published amount', async () => {
  catalog();
  const change = vi.fn();
  render(<Offers productId={1} price={49} onPackage={change} />);
  fireEvent.change(await screen.findByRole('combobox'), { target: { value: '4' } });
  expect(change).toHaveBeenLastCalledWith({
    productId: 1,
    licenseRevisionId: 4,
    label: 'Professional v1',
    amount: 79.5,
  });
});
it('pins each selection regardless of session hints and requires fresh acceptance on quantity change', async () => {
  catalog();
  sessionStorage.setItem('wmpc:plan:1', '4');
  const { rerender } = render(<Checkout items={[basic, pro]} />);
  const boxes = await screen.findAllByRole('checkbox');
  expect(screen.getAllByRole('combobox').map((e) => (e as HTMLSelectElement).value)).toEqual(['3', '4']);
  fireEvent.click(boxes[0]);
  expect(screen.getByText('Pay')).toBeDisabled();
  fireEvent.click(boxes[1]);
  expect(screen.getByText('Pay')).toBeEnabled();
  rerender(<Checkout items={[basic, { ...pro, quantity: 2 }]} />);
  expect((await screen.findAllByRole('checkbox'))[0]).not.toBeChecked();
  expect(screen.getByText('Pay')).toBeDisabled();
});
it('does not substitute another offer on retirement or quick add', async () => {
  catalog(packages.slice(0, 1));
  render(<Checkout items={[pro, { ...basic, licenseRevisionId: undefined }]} />);
  expect(await screen.findAllByRole('alert')).toHaveLength(2);
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(screen.getByText('Pay')).toBeDisabled();
});
