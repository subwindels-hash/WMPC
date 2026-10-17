'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import { SAMPLE_FOOD_VENDORS } from './demoFoodVendors';
import type { FoodVendor } from './food.types';

interface FoodVendorsResponse {
  vendors?: FoodVendor[];
}

/**
 * Loads public food vendors from `GET /api/v1/food/vendors`.
 *
 * The endpoint only returns kitchens with an active menu, so an empty answer
 * is a legitimate "no food vendors yet" state — the sample kitchens keep the
 * homepage surface informative instead of collapsing to a blank box. Sample
 * rows are flagged so their dishes can never be added to a real cart.
 */
export function useFoodVendors(limit = 8) {
  const [vendors, setVendors] = useState<FoodVendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [sample, setSample] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    api
      .get('/food/vendors', { params: { limit } })
      .then((response) => {
        if (cancelled) return;
        const payload = response.data?.data as FoodVendorsResponse | FoodVendor[] | undefined;
        const list = Array.isArray(payload) ? payload : payload?.vendors;
        if (Array.isArray(list) && list.length) {
          setVendors(list.slice(0, limit));
          setSample(false);
        } else {
          setVendors(SAMPLE_FOOD_VENDORS.slice(0, limit));
          setSample(true);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setVendors(SAMPLE_FOOD_VENDORS.slice(0, limit));
        setSample(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [limit]);

  return { vendors, loading, sample };
}
