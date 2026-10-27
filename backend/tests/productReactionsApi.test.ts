import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Request, Response, NextFunction } from 'express';
import { getReactions, listReactions, setReaction } from '../src/controllers/productReaction.controller.js';

const service = vi.hoisted(() => ({ getProductReactions: vi.fn(), setProductReaction: vi.fn() }));
vi.mock('../src/services/productReaction.service.js', () => service);
const summary = { product_id: 7, like_count: 24, unlike_count: 3, user_reaction: 'LIKE', viewer_id: 41 };
function request(overrides: Partial<Request> = {}) {
  return { params: { id: '7' }, query: {}, body: { reaction: 'LIKE' }, user: { userId: 41 }, ...overrides } as Request;
}
function handlerResponse() {
  const res = { setHeader: vi.fn(), status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res); res.json.mockReturnValue(res);
  return res;
}
beforeEach(() => {
  service.getProductReactions.mockReset(); service.setProductReaction.mockReset();
  service.getProductReactions.mockResolvedValue([summary]); service.setProductReaction.mockResolvedValue(summary);
});

describe('product reaction API validation and identity', () => {
  it.each(['LIKE', 'UNLIKE', null])('accepts an absolute %s reaction and uses only the verified user', async (reaction) => {
    const res = handlerResponse(); const next = vi.fn();
    await setReaction(request({ body: { reaction } }), res as unknown as Response, next);
    expect(next).not.toHaveBeenCalled();
    expect(service.setProductReaction).toHaveBeenCalledExactlyOnceWith(41, 7, reaction);
    expect(res.json).toHaveBeenCalledWith({ success: true, data: summary });
    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'private, no-store');
  });
  it('rejects unauthenticated writes', async () => {
    const next = vi.fn();
    await setReaction(request({ user: undefined }), handlerResponse() as unknown as Response, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 401 }));
    expect(service.setProductReaction).not.toHaveBeenCalled();
  });
  it.each([
    {}, { reaction: 'DISLIKE' }, { reaction: true }, { reaction: '' }, { reaction: [] },
    { reaction: 'LIKE', userId: 99 }, { reaction: 'LIKE', user_id: 99 },
    { reaction: 'LIKE', tenant_id: 2 }, { reaction: 'LIKE', productId: 8 },
  ])('rejects invalid or impersonating input %j', async (body) => {
    const next = vi.fn();
    await setReaction(request({ body }), handlerResponse() as unknown as Response, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ name: 'ZodError' }));
    expect(service.setProductReaction).not.toHaveBeenCalled();
  });
  it.each(['0', '-1', 'NaN', '1.5', '2147483648', '1 OR 1=1'])('rejects invalid product ID %s', async (id) => {
    const next = vi.fn();
    await setReaction(request({ params: { id } }), handlerResponse() as unknown as Response, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ name: 'ZodError' }));
    expect(service.setProductReaction).not.toHaveBeenCalled();
  });
  it('reads a listing in one batch, allowing public totals without user attribution', async () => {
    const res = handlerResponse(); const next = vi.fn();
    await listReactions(request({ query: { ids: '7,8,9' }, user: undefined }), res as unknown as Response, next);
    expect(service.getProductReactions).toHaveBeenCalledExactlyOnceWith([7, 8, 9], null);
    expect(next).not.toHaveBeenCalled();
    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'private, no-store');
  });
  it.each([{}, { ids: '' }, { ids: '1,2,' }, { ids: '1,-1' }, { ids: ['1', '2'] },
    { ids: '1', userId: '99' }, { ids: Array.from({ length: 101 }, (_, i) => i + 1).join(',') },
  ])('rejects invalid/unbounded batch query %j', async (query) => {
    const next = vi.fn();
    await listReactions(request({ query }), handlerResponse() as unknown as Response, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ name: 'ZodError' }));
    expect(service.getProductReactions).not.toHaveBeenCalled();
  });
  it('returns 404 for a nonexistent or private product', async () => {
    service.getProductReactions.mockResolvedValue([]);
    const next = vi.fn();
    await getReactions(request(), handlerResponse() as unknown as Response, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 404 }));
  });
  it('propagates database failures through the standard error handler', async () => {
    const error = new Error('database unavailable'); service.setProductReaction.mockRejectedValue(error);
    const next = vi.fn<NextFunction>();
    await setReaction(request(), handlerResponse() as unknown as Response, next);
    expect(next).toHaveBeenCalledWith(error);
  });
});
