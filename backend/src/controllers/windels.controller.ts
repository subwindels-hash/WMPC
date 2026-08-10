import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { toWindelsError } from '../services/windels/windels.errors.js';
import {
  registerWindelsService,
  issueServiceToken,
  getWindelsServiceProfile,
} from '../services/windels/windels.auth.service.js';
import { actingUserId } from '../middleware/windels.auth.middleware.js';
import {
  searchCatalog,
  getProductDto,
  getCart,
  addCartItem,
  updateCartItem,
  removeCartItem,
  clearCart,
  createCheckout,
  getCheckout,
  getPaymentMethods,
  initiatePayment,
  getPaymentStatus,
  validateGiftCard,
  applyGiftCard,
  getGiftCardTransactionStatus,
  listCustomerOrders,
  getCustomerOrder,
  getOrderItems,
  getOrderStatus,
  getTracking,
  requestRefund,
  getRefundStatus,
  getCustomerContext,
} from '../services/windels/windels.gateway.service.js';
import {
  configureWindelsWebhook,
  windelsEventHealth,
  replayPendingWindelsEvents,
} from '../services/windels/windels.events.service.js';

/** WINDELS response envelope: adds request_id + correlation_id to every payload. */
function windelsResponse<T>(req: Request, res: Response, data: T, statusCode = 200): Response {
  return res.status(statusCode).json({
    success: true,
    data,
    meta: {
      request_id: (req as Request & { requestId?: string }).requestId,
      correlation_id: req.correlationId,
    },
  });
}

// ---- Service registration (Super Admin) ----

export async function registerService(req: Request, res: Response, next: NextFunction) {
  try {
    const body = (req.body ?? {}) as { capabilities?: string[] };
    const result = await registerWindelsService({ capabilities: body.capabilities as any, actorId: req.user?.userId });
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

// ---- Machine-to-machine token ----

const tokenSchema = z.object({
  client_id: z.string().min(1),
  client_secret: z.string().min(1),
  grant_type: z.literal('client_credentials').default('client_credentials'),
});

export async function serviceToken(req: Request, res: Response, next: NextFunction) {
  try {
    const body = tokenSchema.parse(req.body);
    const token = await issueServiceToken(body.client_id, body.client_secret);
    windelsResponse(req, res, { access_token: token, token_type: 'Bearer', expires_in: 900 }, 200);
  } catch (error) {
    const mapped = toWindelsError(error);
    res.status(mapped.statusCode).json({ success: false, error: { code: mapped.code, message: mapped.message } });
  }
}

// ---- Admin / health ----

export async function profile(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await getWindelsServiceProfile());
  } catch (error) {
    next(error);
  }
}

const webhookSchema = z.object({ url: z.string().url(), events: z.array(z.string()).optional(), actorId: z.number().optional() });

export async function configureWebhook(req: Request, res: Response, next: NextFunction) {
  try {
    const body = webhookSchema.parse(req.body);
    successResponse(res, await configureWindelsWebhook({ url: body.url, events: body.events ?? [], actorId: req.user?.userId }), 201);
  } catch (error) {
    next(error);
  }
}

export async function health(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, { service: await getWindelsServiceProfile(), events: await windelsEventHealth() });
  } catch (error) {
    next(error);
  }
}

export async function replayEvents(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await replayPendingWindelsEvents());
  } catch (error) {
    next(error);
  }
}

// ---- Commerce endpoints (service-authenticated) ----

const searchSchema = z.object({
  q: z.string().optional(),
  categoryId: z.number().int().optional(),
  minPrice: z.number().optional(),
  maxPrice: z.number().optional(),
  vendorId: z.number().int().optional(),
  country: z.string().optional(),
  tags: z.array(z.string()).optional(),
  sort: z.string().optional(),
  page: z.number().int().optional(),
  limit: z.number().int().optional(),
});

export async function search(req: Request, res: Response, next: NextFunction) {
  try {
    const q = searchSchema.parse(req.query as any);
    windelsResponse(req, res, await searchCatalog(q));
  } catch (error) {
    next(error);
  }
}

export async function productDetail(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.id);
    if (!id) throw createError(400, 'INVALID_REQUEST', 'Invalid product id');
    windelsResponse(req, res, await getProductDto(id));
  } catch (error) {
    next(error);
  }
}

export async function cart(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = actingUserId(req);
    windelsResponse(req, res, await getCart(userId));
  } catch (error) {
    next(error);
  }
}

const cartAddSchema = z.object({ productId: z.number().int(), quantity: z.number().int().min(1) });

export async function cartAdd(req: Request, res: Response, next: NextFunction) {
  try {
    const body = cartAddSchema.parse(req.body);
    const userId = actingUserId(req);
    windelsResponse(req, res, await addCartItem(userId, body.productId, body.quantity), 201);
  } catch (error) {
    next(error);
  }
}

const cartUpdateSchema = z.object({ productId: z.number().int(), quantity: z.number().int().min(0) });

export async function cartUpdate(req: Request, res: Response, next: NextFunction) {
  try {
    const body = cartUpdateSchema.parse(req.body);
    const userId = actingUserId(req);
    windelsResponse(req, res, await updateCartItem(userId, body.productId, body.quantity));
  } catch (error) {
    next(error);
  }
}

export async function cartRemove(req: Request, res: Response, next: NextFunction) {
  try {
    const productId = Number(req.params.productId);
    const userId = actingUserId(req);
    windelsResponse(req, res, await removeCartItem(userId, productId));
  } catch (error) {
    next(error);
  }
}

export async function cartClear(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = actingUserId(req);
    windelsResponse(req, res, await clearCart(userId));
  } catch (error) {
    next(error);
  }
}

const checkoutSchema = z.object({
  shippingAddress: z.any().optional(),
  notes: z.string().optional(),
  currency: z.string().optional(),
  couponCode: z.string().optional(),
  idempotencyKey: z.string().optional(),
});

export async function checkoutCreate(req: Request, res: Response, next: NextFunction) {
  try {
    const body = checkoutSchema.parse(req.body ?? {});
    const userId = actingUserId(req);
    windelsResponse(req, res, await createCheckout(userId, body), 201);
  } catch (error) {
    next(error);
  }
}

export async function checkoutGet(req: Request, res: Response, next: NextFunction) {
  try {
    const orderId = Number(req.params.orderId);
    const userId = actingUserId(req);
    windelsResponse(req, res, await getCheckout(userId, orderId));
  } catch (error) {
    next(error);
  }
}

export async function paymentMethods(req: Request, res: Response, next: NextFunction) {
  try {
    const country = (req.query.country as string) || undefined;
    const currency = (req.query.currency as string) || undefined;
    windelsResponse(req, res, await getPaymentMethods(country, currency));
  } catch (error) {
    next(error);
  }
}

const paymentInitSchema = z.object({ orderId: z.number().int(), idempotencyKey: z.string().optional(), country: z.string().optional() });

export async function paymentInitiate(req: Request, res: Response, next: NextFunction) {
  try {
    const body = paymentInitSchema.parse(req.body);
    const userId = actingUserId(req);
    windelsResponse(req, res, await initiatePayment(userId, body), 201);
  } catch (error) {
    next(error);
  }
}

const paymentStatusSchema = z.object({ orderId: z.number().int().optional(), intentKey: z.string().optional() });

export async function paymentStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const body = paymentStatusSchema.parse(req.body ?? req.query);
    const userId = actingUserId(req);
    windelsResponse(req, res, await getPaymentStatus(userId, body));
  } catch (error) {
    next(error);
  }
}

const giftValidateSchema = z.object({ code: z.string().min(1) });

export async function giftValidate(req: Request, res: Response, next: NextFunction) {
  try {
    const body = giftValidateSchema.parse(req.body ?? req.query);
    windelsResponse(req, res, await validateGiftCard(body.code));
  } catch (error) {
    next(error);
  }
}

const giftApplySchema = z.object({ code: z.string().min(1), orderId: z.number().int(), amount: z.number().positive() });

export async function giftApply(req: Request, res: Response, next: NextFunction) {
  try {
    const body = giftApplySchema.parse(req.body);
    const userId = actingUserId(req);
    windelsResponse(req, res, await applyGiftCard(userId, body.code, body.orderId, body.amount), 201);
  } catch (error) {
    next(error);
  }
}

export async function giftTransactions(req: Request, res: Response, next: NextFunction) {
  try {
    const body = giftValidateSchema.parse(req.body ?? req.query);
    const userId = actingUserId(req);
    windelsResponse(req, res, await getGiftCardTransactionStatus(body.code, userId));
  } catch (error) {
    next(error);
  }
}

export async function orders(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = actingUserId(req);
    windelsResponse(req, res, await listCustomerOrders(userId, { page: Number(req.query.page ?? 1), limit: Number(req.query.limit ?? 20), status: req.query.status as string | undefined }));
  } catch (error) {
    next(error);
  }
}

export async function orderDetail(req: Request, res: Response, next: NextFunction) {
  try {
    const orderId = Number(req.params.orderId);
    const userId = actingUserId(req);
    windelsResponse(req, res, await getCustomerOrder(userId, orderId));
  } catch (error) {
    next(error);
  }
}

export async function orderItems(req: Request, res: Response, next: NextFunction) {
  try {
    const orderId = Number(req.params.orderId);
    const userId = actingUserId(req);
    windelsResponse(req, res, await getOrderItems(userId, orderId));
  } catch (error) {
    next(error);
  }
}

export async function orderStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const orderId = Number(req.params.orderId);
    const userId = actingUserId(req);
    windelsResponse(req, res, await getOrderStatus(userId, orderId));
  } catch (error) {
    next(error);
  }
}

export async function tracking(req: Request, res: Response, next: NextFunction) {
  try {
    const orderId = Number(req.params.orderId);
    const userId = actingUserId(req);
    windelsResponse(req, res, await getTracking(userId, orderId));
  } catch (error) {
    next(error);
  }
}

const refundSchema = z.object({ orderId: z.number().int(), reason: z.string().min(3) });

export async function refundRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const body = refundSchema.parse(req.body);
    const userId = actingUserId(req);
    windelsResponse(req, res, await requestRefund(userId, body.orderId, body.reason), 201);
  } catch (error) {
    next(error);
  }
}

export async function refundStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const orderId = Number(req.params.orderId);
    const userId = actingUserId(req);
    windelsResponse(req, res, await getRefundStatus(userId, orderId));
  } catch (error) {
    next(error);
  }
}

export async function customerContext(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = actingUserId(req);
    windelsResponse(req, res, await getCustomerContext(userId));
  } catch (error) {
    next(error);
  }
}

export { toWindelsError };
