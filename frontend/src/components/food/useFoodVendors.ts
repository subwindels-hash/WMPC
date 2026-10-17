'use client';

import { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import { SAMPLE_FOOD_VENDORS } from './demoFoodVendors';
import type { FoodVendor } from './food.types';

interface FoodVendorsResponse {
  vendors?: FoodVendor[];
}

/**
 * Loads public kitchens from the existing food catalog. Homepage quick order
 * passes allowSamples=false: empty/error states never substitute demo listings.
 * The legacy directory's opt-in sample behavior is preserved separately.
 */
export function useFoodVendors(limit = 8, allowSamples = true) {
  const [vendors, setVendors] = useState<FoodVendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [sample, setSample] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt(value => value + 1), []);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    api
      .get('/food/vendors', { params: { limit }, signal: controller.signal })
      .then((response) => {
        if (cancelled) return;
        const payload = response.data?.data as FoodVendorsResponse | FoodVendor[] | undefined;
        const list = Array.isArray(payload) ? payload : payload?.vendors;
        if (Array.isArray(list) && list.length) {
          setVendors(list.filter(vendor => allowSamples || (!vendor.sample && Number.isSafeInteger(vendor.id) && vendor.id > 0)).slice(0, limit));
          setSample(false);
        } else {
          setVendors(allowSamples ? SAMPLE_FOOD_VENDORS.slice(0, limit) : []);
          setSample(allowSamples);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setError('Food vendors are temporarily unavailable. Please try again.');
        setVendors(allowSamples ? SAMPLE_FOOD_VENDORS.slice(0, limit) : []);
        setSample(allowSamples);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [limit, allowSamples, attempt]);

  return { vendors, loading, sample, error, retry };
}
