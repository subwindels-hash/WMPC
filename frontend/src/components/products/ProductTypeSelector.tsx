'use client';
import { useEffect, useState } from 'react';
import { PRODUCT_TYPES, ProductType } from '@/lib/commerceTypes';

interface TypeCard {
  type: string;
  name: string;
  icon: string;
  description: string;
  useCases: string[];
  keyFeatures: string[];
  isActive?: boolean;
}

interface Props {
  value?: ProductType;
  onChange?: (v: ProductType) => void;
  onContinue?: (v: ProductType) => void;
}

/**
 * Spec §1 — "Select a Product Type": professional product-type cards with
 * name, icon, short description, main use cases, key features and a Continue
 * button per card. Cards come from the backend `/product-types` registry
 * (single source of truth) with the local lib as offline fallback.
 */
export default function ProductTypeSelector({ value, onChange, onContinue }: Props) {
  const [cards, setCards] = useState<TypeCard[]>(() =>
    PRODUCT_TYPES.map((t) => ({
      type: t.value,
      name: t.label,
      icon: t.icon,
      description: t.desc,
      useCases: [],
      keyFeatures: [],
    })),
  );

  useEffect(() => {
    const API = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');
    fetch(`${API}/api/v1/product-types`, {
      headers: { Authorization: `Bearer ${localStorage.getItem('wmpc_access_token')}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.data) && d.data.length) setCards(d.data);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {cards.map((t) => {
        const selected = value === t.type;
        return (
          <div
            key={t.type}
            className={`flex flex-col p-4 rounded-xl border-2 transition-all ${
              selected ? 'border-blue-600 bg-blue-50 dark:bg-blue-900/20' : 'border-gray-200 dark:border-gray-700 hover:border-gray-300'
            }`}
          >
            <div className="flex items-start gap-3">
              <span className="text-2xl">{t.icon}</span>
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-sm">{t.name}</div>
                <div className="text-[10px] text-gray-400 font-mono">{t.type}</div>
              </div>
            </div>
            <p className="text-xs text-gray-600 dark:text-gray-300 mt-2">{t.description}</p>
            {t.useCases.length > 0 && (
              <div className="mt-2">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">Use cases</div>
                <div className="flex flex-wrap gap-1 mt-1">
                  {t.useCases.slice(0, 4).map((u) => (
                    <span key={u} className="text-[10px] bg-gray-100 dark:bg-gray-800 rounded px-1.5 py-0.5 text-gray-600 dark:text-gray-300">
                      {u}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {t.keyFeatures.length > 0 && (
              <ul className="mt-2 space-y-0.5">
                {t.keyFeatures.slice(0, 5).map((f) => (
                  <li key={f} className="text-[10px] text-gray-500 dark:text-gray-400 flex gap-1">
                    <span className="text-green-600">✓</span> {f}
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-auto pt-3 flex gap-2">
              {onChange && (
                <button
                  type="button"
                  onClick={() => onChange(t.type as ProductType)}
                  className="text-xs px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800"
                >
                  {selected ? 'Selected' : 'Select'}
                </button>
              )}
              {onContinue && (
                <button
                  type="button"
                  aria-label={`Continue with ${t.name}`}
                  onClick={() => onContinue(t.type as ProductType)}
                  className="flex-1 text-xs font-semibold bg-black text-white px-3 py-1.5 rounded-lg hover:bg-gray-800"
                >
                  Continue →
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
