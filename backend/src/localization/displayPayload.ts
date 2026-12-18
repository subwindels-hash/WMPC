/**
 * Visitor-localized price payloads
 * ============================================================
 * The storefront renders prices through one engine, but API consumers (mobile
 * apps, partners, server-rendered surfaces) need the same numbers. This module
 * attaches `displayPrice` to product payloads in the visitor's currency, so
 * an API response and a rendered page can never disagree.
 *
 * Two rules make it cache-safe:
 *
 *  1. Anything priced for a specific visitor is `private, no-store` — a shared
 *     edge cache can never hand one country's currency to another.
 *  2. When the visitor is in the platform currency (the common case today) the
 *     payload carries an identity display price and keeps its existing public-
 *     cache behaviour, so every product has one consistent price contract.
 */

import type { Request, Response } from 'express';
import { convertPrices, defaultCurrency, resolveLocalizationContext } from './displayCurrency.service.js';

export interface PricedItem {
  price?: unknown;
  display_price?: unknown;
  currency?: string | null;
  [key: string]: unknown;
}

export interface DisplayPrice {
  /**
   * Converted amount, decimal string, rounded to the target's minor units.
   * Null when no rate exists — consumers must say "unavailable" rather than
   * show another currency.
   */
  amount: string | null;
  currency: string;
  symbol: string;
  locale: string;
  /** Amount the conversion started from (the seller's listing price). */
  sourceAmount: string;
  sourceCurrency: string;
  status: string;
  provider: string | null;
  retrievedAt: string | null;
  precision: number;
  /** True when the rate is the disclosed estimate rather than a live quote. */
  estimated: boolean;
  displayOnly: true;
}

export interface LocalizedPayload<T> {
  items: (T & { displayPrice?: DisplayPrice | null })[];
  /** True when the response depends on who asked (never publicly cacheable). */
  perVisitor: boolean;
  currency: string;
  locale: string;
}

function amountOf(item: PricedItem): { amount: string; currency: string } | null {
  const raw = item.display_price ?? item.price;
  if (raw === null || raw === undefined) return null;
  const text = typeof raw === 'string' ? raw : String(raw);
  if (!/^-?\d+(\.\d+)?$/.test(text.trim())) return null;
  return { amount: text.trim(), currency: (item.currency ?? defaultCurrency()).toUpperCase() };
}

/**
 * Attach `displayPrice` to a list of priced items for the requesting visitor.
 *
 * One batch conversion for the whole page keeps every card on the same rate
 * snapshot. Items already in the visitor's currency simply carry an identity
 * display price, so consumers never need their own conversion logic.
 */
export async function localizePricedItems<T extends PricedItem>(
  req: Request,
  items: T[],
  options: { locale?: string | null; ignoreQueryOverrides?: boolean } = {},
): Promise<LocalizedPayload<T>> {
  const context = await resolveLocalizationContext(req, {
    ...(options.ignoreQueryOverrides ? { ignoreQueryOverrides: true } : {}),
  });
  const perVisitor = context.currency !== defaultCurrency();
  if (items.length === 0) {
    return { items, perVisitor: false, currency: context.currency, locale: context.locale };
  }

  const requests: { amount: string; currency: string; index: number }[] = [];
  items.forEach((item, index) => {
    const priced = amountOf(item);
    if (priced) requests.push({ ...priced, index });
  });

  const conversion = await convertPrices({
    items: requests.map(({ amount, currency }) => ({ amount, currency })),
    currency: context.currency,
    locale: options.locale ?? context.locale,
  });

  const localized = items.map((item) => ({ ...item })) as (T & { displayPrice?: DisplayPrice | null })[];
  requests.forEach(({ index }, position) => {
    const price = conversion.prices[position];
    if (!price) return;
    localized[index].displayPrice = {
      amount: price.amount,
      currency: price.currency,
      symbol: conversion.symbol,
      locale: conversion.locale,
      sourceAmount: price.originalAmount,
      sourceCurrency: price.originalCurrency,
      status: price.status,
      provider: price.rateProvider,
      // Identity conversion has no external quote timestamp. Keeping this null
      // makes anonymous NGN payloads deterministic so ETag/304 caching still
      // works now that every product carries displayPrice.
      retrievedAt: price.status === 'SAME_CURRENCY' ? null : price.rateRetrievedAt,
      precision: price.precision,
      estimated: price.status === 'ESTIMATED',
      displayOnly: true,
    };
  });

  return { items: localized, perVisitor, currency: context.currency, locale: context.locale };
}

/**
 * Mark a response that carries visitor-specific prices. Callers should use this
 * INSTEAD of their public-cache headers when `perVisitor` is true.
 */
export function markPerVisitor(res: Response): void {
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('Vary', 'Cookie, Accept-Language, CF-IPCountry, X-Vercel-IP-Country');
}
