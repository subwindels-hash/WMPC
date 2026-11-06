/**
 * Display-localization controller
 * ============================================================
 * Public, read-only surfaces the storefront needs before it can price a page:
 *
 *   GET  /localization/context      → country / currency / locale / rate health
 *   GET  /localization/countries    → worldwide country → currency selector data
 *   GET  /localization/display-currencies → approved ISO 4217 display options
 *   POST /localization/prices       → batch, server-side price conversion
 *
 * Every response is `Cache-Control: private, no-store` when it depends on the
 * visitor's IP or a manual selection, so an edge cache can never serve one
 * shopper's country (and therefore currency) to another.
 */

import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import {
  convertPrices,
  displayRateSnapshot,
  listCountries,
  listDisplayCurrencies,
  MAX_BATCH_ITEMS,
  rateHealth,
  resetDisplayRateCache,
  resolveLocalizationContext,
} from '../localization/displayCurrency.service.js';
import { geolocationStatus } from '../localization/ipGeolocation.service.js';
import { isIso4217Code, normalizeIso4217 } from '../localization/iso4217.js';

function noStore(res: Response): void {
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('Vary', 'Cookie, Accept-Language, CF-IPCountry, X-Vercel-IP-Country');
}

/** GET /localization/context — who/where/what currency the visitor is priced in. */
export async function context(req: Request, res: Response, next: NextFunction) {
  try {
    const resolved = await resolveLocalizationContext(req);
    // Rate provenance travels with the context so the UI can disclose
    // "estimated" vs "live" without a second round trip.
    const rates = await rateHealth(resolved.currency);
    // The single rate the storefront may render from (React formatting on both
    // the server and the client), with provenance and the ISO minor units.
    const displayRate = await displayRateSnapshot(resolved.currency);
    noStore(res);
    successResponse(res, { ...resolved, rates, displayRate });
  } catch (error) {
    next(error);
  }
}

/** GET /localization/countries — the selector's country list (static, cacheable). */
export async function countries(_req: Request, res: Response, next: NextFunction) {
  try {
    const list = listCountries();
    res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
    successResponse(res, list, 200, { total: list.length });
  } catch (error) {
    next(error);
  }
}

/** GET /localization/display-currencies — approved ISO 4217 display currencies. */
export async function displayCurrencies(_req: Request, res: Response, next: NextFunction) {
  try {
    const list = await listDisplayCurrencies();
    res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
    successResponse(res, list, 200, { total: list.length });
  } catch (error) {
    next(error);
  }
}

const priceItemSchema = z
  .object({
    amount: z.union([z.string().max(32), z.number()]),
    currency: z.string().min(3).max(3),
    // Echoed back so the caller can match results to its own cache slots. It is
    // never rendered or interpreted, and an odd value is simply dropped.
    key: z
      .string()
      .max(120)
      .regex(/^[A-Za-z0-9|._:-]+$/, 'key must be an opaque identifier')
      .optional()
      .nullable()
      .catch(null),
  })
  .strict();

const pricesSchema = z
  .object({
    currency: z.string().min(3).max(3).optional(),
    locale: z.string().max(35).optional(),
    items: z.array(priceItemSchema).max(MAX_BATCH_ITEMS),
  })
  .strict();

/**
 * POST /localization/prices — the conversion authority.
 *
 * The body is `.strict()`: a caller that tries to submit its own `rate`,
 * `rates` or `provider` gets a 400 instead of having the field quietly
 * ignored, which makes "the client cannot choose its own exchange rate" a
 * testable part of the contract rather than an implementation detail.
 */
export async function prices(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = pricesSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      const suppliedRate = z
        .object({ rate: z.unknown(), rates: z.unknown(), provider: z.unknown() })
        .partial()
        .safeParse(req.body ?? {});
      if (suppliedRate.success && (suppliedRate.data.rate !== undefined || suppliedRate.data.rates !== undefined || suppliedRate.data.provider !== undefined)) {
        throw createError(400, 'CLIENT_RATES_REJECTED', 'Exchange rates are resolved server-side; client-supplied rates are not accepted');
      }
      throw createError(400, 'INVALID_REQUEST', 'items must be an array of { amount, currency, key? }');
    }
    const { items, currency, locale } = parsed.data;
    if (items.length === 0) {
      noStore(res);
      return successResponse(res, {
        currency: normalizeIso4217(currency) ?? undefined,
        prices: [],
        displayOnly: true,
      });
    }
    const requestedCurrency = currency ? normalizeIso4217(currency) : null;
    if (currency && (!requestedCurrency || !isIso4217Code(requestedCurrency))) {
      throw createError(400, 'INVALID_CURRENCY', `${currency} is not an approved ISO 4217 currency`);
    }

    // The visitor's own context decides the locale (and the currency when the
    // caller did not pin one) — never a header or body field.
    const resolved = await resolveLocalizationContext(req, { skipIpLookup: Boolean(requestedCurrency) });
    const result = await convertPrices({
      items,
      currency: requestedCurrency ?? resolved.currency,
      locale: locale ?? resolved.locale,
    });
    noStore(res);
    successResponse(res, { ...result, country: resolved.country, countryName: resolved.countryName });
  } catch (error) {
    next(error);
  }
}

/** GET /localization/rates/health — freshness of the display rate table. */
export async function ratesHealth(req: Request, res: Response, next: NextFunction) {
  try {
    const currency = normalizeIso4217(req.query.currency) ?? undefined;
    if (req.query.currency !== undefined && (!currency || !isIso4217Code(currency))) {
      throw createError(400, 'INVALID_CURRENCY', 'currency must be an approved ISO 4217 code');
    }
    resetDisplayRateCache();
    successResponse(res, { ...(await rateHealth(currency ?? undefined)), geo: geolocationStatus() });
  } catch (error) {
    next(error);
  }
}
