import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import VariationManager from '@/components/products/VariationManager';
import { RfqSection } from '@/components/b2b-home/B2BSections';
import ChatWindow from '@/components/chat/ChatWindow';
import { chatReducer } from '@/store/session3Slices';
import OrderList from '@/components/orders/OrderList';
import orderReducer from '@/store/orderSlice';
import AiSearchAssistant from '@/components/search/AiSearchAssistant';
import AdminAnnouncementBar from '@/components/notifications/AnnouncementBar';

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: mocks }));
vi.mock('@/lib/socket', () => ({ getSocket: () => null }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => '/' }));
function testStore(authenticated = false) {
  return configureStore({ reducer: { auth: () => ({ isAuthenticated: authenticated, user: { id: 1 } }), chat: chatReducer, orders: orderReducer } });
}
function withStore(ui: React.ReactElement, authenticated = false) {
  return render(<Provider store={testStore(authenticated)}>{ui}</Provider>);
}
beforeEach(() => {
  mocks.get.mockReset(); mocks.post.mockReset(); window.history.replaceState({}, '', '/');
  mocks.get.mockResolvedValue({ data: { data: [] } });
  Element.prototype.scrollIntoView = vi.fn();
});

describe('persisted variation editing', () => {
  it('does not display an unsaved variation after a failed request', async () => {
    mocks.post.mockRejectedValue(new Error('denied'));
    render(<VariationManager productId={7} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Variation name' }), { target: { value: 'Blue / Medium' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save variation' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('not saved');
    expect(screen.queryByText('Blue / Medium')).not.toBeInTheDocument();
  });
  it('persists to the existing API before displaying the saved result', async () => {
    mocks.post.mockResolvedValue({ data: { data: { id: 8, name: 'Blue / Medium', attributes: { color: 'Blue' }, price_adjustment: 2, stock: 10 } } });
    render(<VariationManager productId={7} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Variation name' }), { target: { value: 'Blue / Medium' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Variation attributes JSON' }), { target: { value: '{"color":"Blue"}' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save variation' }));
    expect(await screen.findByText('Blue / Medium')).toBeInTheDocument();
    expect(mocks.post).toHaveBeenCalledWith('/unified-products/7/variations', expect.objectContaining({ name: 'Blue / Medium', attributes: { color: 'Blue' } }));
  });
  it('rejects malformed attributes without making a request', async () => {
    render(<VariationManager productId={7} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Variation attributes JSON' }), { target: { value: '[' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save variation' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('valid JSON');
    expect(mocks.post).not.toHaveBeenCalled();
  });
});

describe('truthful RFQ submission', () => {
  it('identifies a guest save as a device-only draft, not a posted request', async () => {
    withStore(<RfqSection locationLabel="" />);
    fireEvent.change(screen.getByRole('textbox', { name: /Product name/ }), { target: { value: 'Test RFQ' } });
    fireEvent.submit(screen.getByRole('textbox', { name: /Product name/ }).closest('form')!);
    expect(await screen.findByText(/Draft saved on this device only/)).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('wmpc:rfq-drafts')!)[0].productName).toBe('Test RFQ');
    expect(mocks.post).not.toHaveBeenCalled();
  });
  it('confirms a signed-in RFQ only after the API returns its ID', async () => {
    mocks.post.mockResolvedValue({ data: { data: { rfqId: 44 } } });
    withStore(<RfqSection locationLabel="" />, true);
    fireEvent.change(screen.getByRole('textbox', { name: /Product name/ }), { target: { value: 'Test RFQ' } });
    fireEvent.submit(screen.getByRole('textbox', { name: /Product name/ }).closest('form')!);
    expect(await screen.findByText(/Request posted/)).toBeInTheDocument();
    expect(mocks.post).toHaveBeenCalledWith('/marketplace/rfq', expect.objectContaining({ productName: 'Test RFQ' }));
  });
});

describe('explicit supplier inquiry', () => {
  it('does not create a conversation on page load; starts it on user action', async () => {
    window.history.replaceState({}, '', '/messages?recipientId=7');
    mocks.post.mockResolvedValue({ data: { data: { id: 13, participants: [], title: 'Supplier inquiry' } } });
    withStore(<ChatWindow />, true);
    const start = await screen.findByRole('button', { name: 'Start supplier inquiry' });
    expect(mocks.post).not.toHaveBeenCalled();
    fireEvent.click(start);
    await waitFor(() => expect(mocks.post).toHaveBeenCalledTimes(1));
    expect(mocks.post).toHaveBeenCalledWith('/chat/conversations/direct', { userId: 7 });
    expect(await screen.findByRole('button', { name: /Conversations/ })).toBeInTheDocument();
  });
  it('ignores an invalid recipient and never issues a write', async () => {
    window.history.replaceState({}, '', '/messages?recipientId=-7');
    withStore(<ChatWindow />, true);
    await waitFor(() => expect(mocks.get).toHaveBeenCalledWith('/chat/conversations'));
    expect(screen.queryByRole('button', { name: 'Start supplier inquiry' })).not.toBeInTheDocument();
    expect(mocks.post).not.toHaveBeenCalled();
  });
});

describe('unavailable data is not fabricated data', () => {
  it('shows order error and retry rather than no orders', async () => {
    mocks.get.mockRejectedValue(new Error('offline'));
    withStore(<OrderList />, true);
    expect(await screen.findByRole('alert')).toHaveTextContent('unavailable, not empty');
    expect(screen.queryByText('No orders yet')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry orders' })).toBeInTheDocument();
  });
  it('never substitutes a fake promotion when announcements fail', async () => {
    mocks.get.mockRejectedValue(new Error('offline'));
    const { container } = render(<AdminAnnouncementBar />);
    await waitFor(() => expect(mocks.get).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText('Mega August Sale!')).not.toBeInTheDocument();
  });
});


describe('header-to-AI search handoff', () => {
  it('submits the explicitly requested AI query through the existing assistant API', async () => {
    mocks.post.mockResolvedValue({ data: { data: { matches: [] } } });
    render(<AiSearchAssistant initialQuery="business stationery" autoRun />);
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/recommendations/assistant', { query: 'business stationery', limit: 12 }));
    // The empty state is announced, names the query that was actually searched
    // and stays empty — an empty result must never be padded with demo matches.
    const empty = await screen.findByRole('status');
    expect(empty).toHaveTextContent(/No product or vendor matches found for/i);
    expect(empty).toHaveTextContent('business stationery');
    expect(screen.queryByText(/real products? matched from the WMPC catalog/i)).not.toBeInTheDocument();
    expect(mocks.post).toHaveBeenCalledTimes(1);
  });
});
