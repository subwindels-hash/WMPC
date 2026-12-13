import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { RatingSummary, RatingForm, NoteQueue } from '@/components/licensing/SupportRatings';
const { get, request } = vi.hoisted(() => ({ get: vi.fn(), request: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: { get, request } }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn() } }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const scores = { response: 1, resolution: 3, knowledge: 5, experience: 4 };
const saved = { data: { data: { saved: true } } };
it('shows the measured average separately and drops the previous product on navigation', async () => {
  get
    .mockResolvedValueOnce({ data: { data: { summary: { ...scores, count: 8, meanSeconds: 180 } } } })
    .mockResolvedValueOnce({ data: { data: { summary: null } } });
  const { rerender } = render(<RatingSummary productId={7} />);
  expect(await screen.findByText(/8 rated cases/)).toBeVisible();
  expect(screen.getByText(/first seller reply: 3 min/)).toBeVisible();
  expect(screen.getByText('1.0 / 5')).toBeVisible();
  rerender(<RatingSummary productId={8} />);
  expect(screen.queryByText(/8 rated cases/)).toBeNull();
  expect(await screen.findByText(/five verified buyers/)).toBeVisible();
});
it('allows an appeal after edits close without resending note text or scores', async () => {
  request.mockResolvedValue(saved);
  const reload = vi.fn();
  render(
    <RatingForm
      path="/licensing/tickets/example/rating"
      reload={reload}
      feedback={{
        editable: false,
        responseSeconds: null,
        rating: { ...scores, review: 'DECLINED', revision: 4, note: 'Buyer note', editUntil: '2026-01-01' },
      }}
    />,
  );
  expect(screen.queryByRole('button', { name: 'Edit rating' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Appeal note decision' }));
  await waitFor(() => expect(reload).toHaveBeenCalledOnce());
  expect(request.mock.calls[0][0].data).toEqual({ action: 'APPEAL' });
  expect(request.mock.calls[0][0].headers['If-Match']).toBe('"4"');
});
it('reviews the private note with tenant and revision, never edits the rating', async () => {
  get
    .mockResolvedValueOnce({
      data: { data: { items: [{ ticketId: 'case', revision: 3, note: '<b>Plain note</b>', review: 'APPEALED' }] } },
    })
    .mockResolvedValue({ data: { data: { items: [] } } });
  request.mockResolvedValue(saved);
  const headers = { 'X-Tenant-ID': '2', 'X-Case-Reason': 'CASE-2' };
  render(<NoteQueue headers={headers} />);
  expect(await screen.findByText('<b>Plain note</b>')).toBeVisible();
  fireEvent.change(screen.getByLabelText('Decision'), { target: { value: 'accept' } });
  fireEvent.change(screen.getByLabelText('Review reason'), { target: { value: 'Within policy' } });
  fireEvent.click(screen.getByRole('button', { name: 'Record decision' }));
  expect(await screen.findByText(/No notes awaiting/)).toBeVisible();
  const req = request.mock.calls[0][0];
  expect(req.headers).toMatchObject({ ...headers, 'If-Match': '"3"' });
  expect(req.data).toEqual({ accept: true, reason: 'Within policy' });
});
