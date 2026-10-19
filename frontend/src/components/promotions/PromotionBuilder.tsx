'use client';

import { useState } from 'react';
import api from '@/lib/api';

type Promotion = {
  id: number;
  name: string;
  type: string;
  discount_value: number | string;
  discount_type?: string;
  scope: string;
  predicted_performance?: number | string | null;
  abuse_score?: number;
};

const TYPES = [
  'PERCENTAGE', 'FIXED', 'BOGO', 'MIX_MATCH', 'BUNDLE', 'VOLUME', 'TIERED', 'CATEGORY', 'BRAND', 'VENDOR',
  'CUSTOMER_GROUP', 'HAPPY_HOUR', 'HOLIDAY', 'BIRTHDAY', 'ANNIVERSARY', 'FIRST_PURCHASE', 'REFERRAL', 'CASHBACK',
  'FREE_SHIPPING', 'FREE_GIFT',
];
const DISCOUNT_TYPES = ['PERCENTAGE', 'FIXED', 'BOGO', 'FREE_SHIPPING', 'FREE_GIFT'];

type Condition = { key: string; operator: string; value: string };
type Props = { onCreated?: (promotion: Promotion) => void };

function errorMessage(error: unknown): string {
  const responseMessage = (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
  return responseMessage || (error instanceof Error ? error.message : '') || 'Promotion could not be created. Please try again.';
}

export default function PromotionBuilder({ onCreated }: Props) {
  const [name, setName] = useState('');
  const [type, setType] = useState('PERCENTAGE');
  const [discountType, setDiscountType] = useState('PERCENTAGE');
  const [value, setValue] = useState(20);
  const [conditions, setConditions] = useState<Condition[]>([{ key: 'min_spend', operator: '>=', value: '1000' }]);
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [usageLimit, setUsageLimit] = useState(100);
  const [result, setResult] = useState<Promotion | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const updateCondition = (index: number, patch: Partial<Condition>) => {
    setConditions((current) => current.map((condition, itemIndex) =>
      itemIndex === index ? { ...condition, ...patch } : condition,
    ));
  };

  const create = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setError('');

    const trimmedName = name.trim();
    if (trimmedName.length < 1) {
      setError('Enter a promotion name.');
      return;
    }
    if (!Number.isFinite(value) || value <= 0 || (discountType === 'PERCENTAGE' && value > 100)) {
      setError(discountType === 'PERCENTAGE' ? 'Percentage discount must be greater than 0 and no more than 100.' : 'Discount value must be greater than 0.');
      return;
    }
    if (!Number.isInteger(usageLimit) || usageLimit < 1) {
      setError('Usage limit must be a positive whole number.');
      return;
    }
    if (startsAt && endsAt && new Date(endsAt).getTime() <= new Date(startsAt).getTime()) {
      setError('End time must be later than start time.');
      return;
    }

    const conditionData: Record<string, { operator: string; value: string }> = {};
    for (const condition of conditions) {
      const key = condition.key.trim();
      if (!key) {
        setError('Every condition needs a key. Remove empty conditions or add a key.');
        return;
      }
      conditionData[key] = { operator: condition.operator, value: condition.value.trim() };
    }

    setSubmitting(true);
    try {
      const response = await api.post('/promotions', {
        name: trimmedName,
        type,
        discountType,
        discountValue: value,
        // Vendors may only create promotions for their own vendor catalog.
        scope: 'VENDOR',
        conditions: conditionData,
        startsAt: startsAt || undefined,
        endsAt: endsAt || undefined,
        usageLimit,
      });
      const promotion = response.data?.data as Promotion | undefined;
      if (!promotion || !Number.isInteger(promotion.id)) {
        throw new Error('The server returned an unexpected promotion response.');
      }
      setResult(promotion);
      onCreated?.(promotion);
      setName('');
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  };

  const numericValue = result ? Number(result.discount_value) : 0;
  const roi = result
    ? ((1000 - numericValue * 10 - 100) / (numericValue * 10 + 100) * 100).toFixed(1)
    : null;

  return (
    <section className="space-y-4 rounded border bg-white p-4 dark:bg-gray-900" aria-labelledby="promotion-builder-title">
      <h2 id="promotion-builder-title" className="font-semibold">Promotion Builder — 20 types + AI prediction</h2>
      <form onSubmit={create} className="space-y-4" noValidate>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="space-y-1 text-sm">
            <span>Promotion name</span>
            <input className="w-full rounded border p-2" placeholder="e.g. Summer Sale 20%" value={name} onChange={(event) => setName(event.target.value)} required />
          </label>
          <label className="space-y-1 text-sm">
            <span>Promotion type</span>
            <select className="w-full rounded border p-2" value={type} onChange={(event) => setType(event.target.value)}>
              {TYPES.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span>Discount type</span>
            <select className="w-full rounded border p-2" value={discountType} onChange={(event) => setDiscountType(event.target.value)}>
              {DISCOUNT_TYPES.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span>Discount value</span>
            <input type="number" min="0.01" max={discountType === 'PERCENTAGE' ? 100 : undefined} step="0.01" className="w-full rounded border p-2" value={value} onChange={(event) => setValue(Number(event.target.value))} required />
          </label>
          <div className="rounded border bg-slate-50 p-2 text-sm text-slate-700 md:col-span-2">
            Scope: <strong>your vendor catalog only</strong>. Vendor promotions cannot target other vendors or the whole marketplace.
          </div>
          <label className="space-y-1 text-sm">
            <span>Usage limit</span>
            <input type="number" min="1" step="1" className="w-full rounded border p-2" value={usageLimit} onChange={(event) => setUsageLimit(Number(event.target.value))} required />
          </label>
          <label className="space-y-1 text-sm">
            <span>Starts at (optional)</span>
            <input type="datetime-local" className="w-full rounded border p-2" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} />
          </label>
          <label className="space-y-1 text-sm">
            <span>Ends at (optional)</span>
            <input type="datetime-local" className="w-full rounded border p-2" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} />
          </label>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-medium">Conditions (key / operator / value)</h3>
            <button type="button" onClick={() => setConditions((current) => [...current, { key: 'min_qty', operator: '>=', value: '2' }])} className="rounded border px-2 py-1 text-xs">
              + Add condition
            </button>
          </div>
          <div className="mt-2 space-y-2">
            {conditions.map((condition, index) => (
              <div key={index} className="flex flex-wrap gap-2">
                <label className="sr-only" htmlFor={`promotion-condition-key-${index}`}>Condition key</label>
                <input id={`promotion-condition-key-${index}`} aria-label={`Condition ${index + 1} key`} className="min-w-0 flex-1 rounded border p-1 text-xs" value={condition.key} onChange={(event) => updateCondition(index, { key: event.target.value })} placeholder="min_spend|min_qty|customer_group|brand_id" />
                <label className="sr-only" htmlFor={`promotion-condition-op-${index}`}>Condition operator</label>
                <select id={`promotion-condition-op-${index}`} aria-label={`Condition ${index + 1} operator`} className="rounded border p-1 text-xs" value={condition.operator} onChange={(event) => updateCondition(index, { operator: event.target.value })}>
                  <option value=">=">&gt;=</option><option value="=">=</option><option value="in">in</option>
                </select>
                <label className="sr-only" htmlFor={`promotion-condition-value-${index}`}>Condition value</label>
                <input id={`promotion-condition-value-${index}`} aria-label={`Condition ${index + 1} value`} className="min-w-0 flex-1 rounded border p-1 text-xs" value={condition.value} onChange={(event) => updateCondition(index, { value: event.target.value })} />
                {conditions.length > 1 && (
                  <button type="button" aria-label={`Remove condition ${index + 1}`} onClick={() => setConditions((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="rounded border px-2 text-xs">
                    Remove
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {error && <div role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        <button type="submit" disabled={submitting} className="w-full rounded bg-black py-2 text-white disabled:cursor-not-allowed disabled:opacity-60">
          {submitting ? 'Creating promotion…' : 'Create vendor promotion'}
        </button>
      </form>

      {result && (
        <div className="space-y-1 rounded bg-gray-50 p-3 text-xs dark:bg-gray-800" role="status">
          <div className="font-semibold">
            {result.name} — {result.type} {numericValue}{result.discount_type === 'PERCENTAGE' ? '%' : ''}
            {result.predicted_performance != null && ` • Predicted performance: ${Number(result.predicted_performance)}%`}
            {result.abuse_score != null && ` • Abuse score: ${result.abuse_score}`}
            {roi !== null && ` • Estimated ROI: ${roi}%`}
          </div>
          <div>Scope: {result.scope} • Discount preview on ₦1,000: ₦{discountType === 'PERCENTAGE' ? Math.round((1000 * numericValue / 100) * 100) / 100 : Math.min(1000, numericValue)}</div>
          <div>Promotion created successfully. The server-provided promotion is now available in your vendor promotion list.</div>
        </div>
      )}
    </section>
  );
}
