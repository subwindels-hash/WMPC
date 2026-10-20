'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';

const TIMES = [
  { value: 'ASAP', label: 'As soon as possible' },
  { value: 'TODAY', label: 'Later today' },
  { value: 'TOMORROW', label: 'Tomorrow' },
  { value: 'THIS_WEEK', label: 'Sometime this week' },
] as const;

interface VendorContact {
  id: number;
  name: string;
  logo: string | null;
  isVerified: boolean;
  phone: string | null;
  chatEnabled: boolean;
  isFoodVendor: boolean;
}

/** `tel:` targets keep a leading `+` and lose spaces, dashes and brackets. */
export function phoneHref(phone: string): string {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/[^\d]/g, '');
  return trimmed.startsWith('+') ? `tel:+${digits}` : `tel:${digits}`;
}

/**
 * "Request any dish" panel on a food vendor's page.
 *
 * A shopper who cannot find what they want describes the meal and sends it
 * straight to the kitchen over WMPC chat (the existing DIRECT conversation
 * with that vendor, created on demand), or taps the number the vendor
 * publishes to call and order by phone.
 */
export default function FoodRequestPanel({
  vendorId,
  vendorName,
  redirectPath,
}: {
  vendorId: number;
  vendorName: string;
  /** Where to return after sign-in; defaults to this vendor page. */
  redirectPath?: string;
}) {
  const isAuthenticated = useIsAuthenticated();
  const [contact, setContact] = useState<VendorContact | null>(null);
  const [contactLoading, setContactLoading] = useState(true);
  const [food, setFood] = useState('');
  const [servings, setServings] = useState('');
  const [budget, setBudget] = useState('');
  const [neededBy, setNeededBy] = useState<string>('ASAP');
  const [notes, setNotes] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<{ conversationId: number } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setContactLoading(true);
    api
      .get(`/food/vendors/${vendorId}/profile`)
      .then((response) => {
        if (!cancelled) setContact((response.data?.data ?? null) as VendorContact | null);
      })
      .catch(() => {
        if (!cancelled) setContact(null);
      })
      .finally(() => {
        if (!cancelled) setContactLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [vendorId]);

  const signInHref = `/login?redirect=${encodeURIComponent(redirectPath ?? `/stores/${vendorId}`)}`;
  const phone = contact?.phone?.trim() || '';
  const chatEnabled = contact?.chatEnabled !== false;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (sending) return;
    setError('');
    setSending(true);
    try {
      const response = await api.post(`/food/vendors/${vendorId}/requests`, {
        food: food.trim(),
        servings: servings ? Number(servings) : undefined,
        budget: budget ? Number(budget) : undefined,
        neededBy,
        notes: notes.trim() || undefined,
      });
      setSent({ conversationId: Number(response.data?.data?.conversationId) || 0 });
      setFood('');
      setServings('');
      setBudget('');
      setNotes('');
      setNeededBy('ASAP');
    } catch (requestError: unknown) {
      const err = requestError as { response?: { status?: number; data?: { error?: { message?: string } } } };
      setError(
        err.response?.status === 401
          ? 'Please sign in to send your request to the kitchen.'
          : err.response?.data?.error?.message || 'We could not send your request. Please try again.'
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <section
      aria-labelledby="food-request-heading"
      className="overflow-hidden rounded-2xl border border-[#A8B0BA] bg-white shadow-sm"
    >
      <div className="border-b border-[#A8B0BA] bg-[linear-gradient(135deg,#F1F5F9_0%,#E5E7EB_55%,#C0C0C0_100%)] px-5 py-4">
        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#374151]">🍲 Custom food request</p>
        <h2 id="food-request-heading" className="mt-1 text-lg font-extrabold text-slate-900">
          Not on the menu? Ask {vendorName} to cook it
        </h2>
        <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-600">
          Tell the kitchen whatever you want to eat — a family pot of jollof, a birthday cake, a tray of small chops.
          Send the request in chat, or call the number the vendor publishes to order by phone.
        </p>
      </div>

      <div className="grid gap-5 px-5 py-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div>
          {sent ? (
            <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
              <p className="font-bold">Request sent to {vendorName} 🎉</p>
              <p className="mt-1 text-xs leading-5">
                The kitchen has it in their WMPC inbox and will reply with what they can prepare, the price and the
                delivery time.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  href="/messages"
                  className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-600"
                >
                  Open Messages
                </Link>
                <button
                  type="button"
                  onClick={() => setSent(null)}
                  className="rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs font-bold text-emerald-800"
                >
                  Send another request
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-3">
              <label className="block text-xs font-bold text-slate-700">
                What would you like to eat?
                <textarea
                  value={food}
                  onChange={(event) => setFood(event.target.value)}
                  required
                  minLength={3}
                  maxLength={500}
                  rows={3}
                  placeholder="e.g. Jollof rice and grilled chicken for 6 people, mild pepper"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block text-xs font-bold text-slate-700">
                  Servings
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={servings}
                    onChange={(event) => setServings(event.target.value)}
                    placeholder="e.g. 6"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                  />
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Budget (₦)
                  <input
                    type="number"
                    min={1}
                    value={budget}
                    onChange={(event) => setBudget(event.target.value)}
                    placeholder="Optional"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                  />
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Needed
                  <select
                    value={neededBy}
                    onChange={(event) => setNeededBy(event.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                  >
                    {TIMES.map((time) => (
                      <option key={time.value} value={time.value}>{time.label}</option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block text-xs font-bold text-slate-700">
                Anything else the kitchen should know?
                <input
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  maxLength={300}
                  placeholder="Delivery area, allergies, spice level…"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                />
              </label>

              {error && (
                <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                  {error}
                </p>
              )}

              {isAuthenticated ? (
                <button
                  type="submit"
                  disabled={sending || food.trim().length < 3 || !chatEnabled}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <MarketplaceIcon name="messages" className="h-4 w-4" />
                  {sending ? 'Sending…' : 'Send request in chat'}
                </button>
              ) : (
                <Link
                  href={signInHref}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-amber-700"
                >
                  <MarketplaceIcon name="messages" className="h-4 w-4" />
                  Sign in to send your request
                </Link>
              )}

              {!chatEnabled && !contactLoading && (
                <p className="text-[10px] font-semibold text-slate-500">
                  This kitchen has switched off chat requests. Please call the number beside to order.
                </p>
              )}
            </form>
          )}
        </div>

        <aside className="flex flex-col justify-center rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-500">Prefer to talk?</p>
          {phone ? (
            <>
              <a
                href={phoneHref(phone)}
                className="mt-2 flex items-center gap-2 rounded-xl bg-white px-3 py-3 text-sm font-extrabold text-slate-900 shadow-sm ring-1 ring-slate-200 transition hover:ring-amber-300"
              >
                <span aria-hidden="true" className="text-lg">📞</span>
                <span className="min-w-0">
                  <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-500">Call to order</span>
                  <span className="block truncate">{phone}</span>
                </span>
              </a>
              <p className="mt-2 text-[10px] leading-4 text-slate-500">
                Call {vendorName} directly and tell them what you want. Prices and delivery are agreed with the
                kitchen; keep the chat open so the order stays documented on WMPC.
              </p>
            </>
          ) : (
            <p className="mt-2 text-xs leading-5 text-slate-500">
              {contactLoading
                ? 'Checking the kitchen’s contact details…'
                : `${vendorName} has not published a phone number yet — send your request in chat and they will reply there.`}
            </p>
          )}
        </aside>
      </div>
    </section>
  );
}
