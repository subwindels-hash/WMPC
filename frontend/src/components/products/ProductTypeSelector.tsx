'use client';
import { PRODUCT_TYPES, ProductType } from '@/lib/commerceTypes';

interface Props {
  value: ProductType;
  onChange: (v: ProductType) => void;
}

export default function ProductTypeSelector({ value, onChange }: Props) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
      {PRODUCT_TYPES.map(t => (
        <button
          key={t.value}
          type="button"
          onClick={() => onChange(t.value as ProductType)}
          className={`text-left p-4 rounded-lg border-2 transition-all ${value === t.value ? 'border-blue-600 bg-blue-50 dark:bg-blue-900/20' : 'border-gray-200 dark:border-gray-700 hover:border-gray-300'}`}
        >
          <div className="flex items-start gap-3">
            <span className="text-2xl">{t.icon}</span>
            <div className="flex-1">
              <div className="font-semibold text-sm">{t.label}</div>
              <div className="text-xs text-gray-500 mt-1 line-clamp-2">{t.desc}</div>
              <div className="text-[10px] text-gray-400 mt-2 font-mono">{t.value}</div>
            </div>
          </div>
        </button>
      ))}
    </div>
  );
}
