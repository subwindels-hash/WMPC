'use client';

import { useEffect, useState } from 'react';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import type { Homepage, HomepageTemplate } from '@/types/store.types';

const TEMPLATE_DESC: Record<HomepageTemplate, string> = {
  CLASSIC: 'Hero banner + category rail + shuffled product grid.',
  MINIMAL: 'Clean single-column grid, typographic.',
  BOLD: 'Large promo tiles + high-contrast deals grid.',
  EDITORIAL: 'Magazine-style sections + curated collections.',
  DEALS: 'Flash-deals-first layout with countdowns.',
};

/**
 * Session 4 — Multi-homepage template manager (Step 27).
 * Admin-controlled switching among the 5 seeded templates. Activates exactly
 * one (the backend enforces single-active in a transaction).
 */
export default function HomepageManager() {
  const [homepages, setHomepages] = useState<Homepage[]>([]);
  const [loading, setLoading] = useState(true);
  const [activating, setActivating] = useState<number | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await api.get('/storefront/homepages');
      setHomepages(res.data?.data ?? []);
    } catch {
      setHomepages([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function activate(id: number, template: HomepageTemplate) {
    setActivating(id);
    try {
      await api.put(`/storefront/homepages/${id}/activate`);
      toast.success(`${template} storefront activated`);
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed to switch template');
    } finally {
      setActivating(null);
    }
  }

  return (
    <Card title="Storefront homepage" subtitle="Multi-homepage system · admin-controlled switching">
      {loading ? (
        <div className="h-24 rounded-lg bg-gray-100 animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {homepages.map((hp) => (
            <div
              key={hp.id}
              className={`rounded-lg border p-4 ${
                hp.is_active ? 'border-primary-500 bg-primary-50' : 'border-gray-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <p className="font-semibold text-gray-900">{hp.name}</p>
                {hp.is_active && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-primary-600 text-white">Active</span>
                )}
              </div>
              <p className="mt-1 text-xs text-gray-500">{TEMPLATE_DESC[hp.template]}</p>
              <p className="mt-1 text-[10px] uppercase tracking-wide text-gray-400">{hp.template}</p>
              <div className="mt-3">
                <Button
                  size="sm"
                  variant={hp.is_active ? 'secondary' : 'primary'}
                  disabled={hp.is_active}
                  isLoading={activating === hp.id}
                  onClick={() => activate(hp.id, hp.template)}
                >
                  {hp.is_active ? 'Active' : 'Activate'}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
