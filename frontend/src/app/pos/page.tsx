'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { useAuth } from '@/hooks/useAuth';
import { retailApi, naira, type LocationInventoryRow, type PosTransactionRow, type PosTerminalRow } from '@/lib/retailApi';

type PaymentMethod = 'CASH' | 'CARD' | 'BANK_TRANSFER' | 'WALLET';
interface CartLine {
  productId: number;
  name: string;
  sku: string | null;
  barcode: string | null;
  unitPrice: number;
  quantity: number;
  discount: number;
  taxRatePct: number;
  stockAvailable: number;
}

const TAX_RATE = 7.5; // Nigeria VAT — server recalculates authoritatively.
const QUEUE_KEY = 'wmpc_pos_offline_queue_v1';

function readQueue(): Array<{ clientTxnId: string; lines: CartLine[]; payments: Array<{ method: PaymentMethod; amount: number }>; total: number; at: string }> {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) ?? '[]');
  } catch {
    return [];
  }
}
function writeQueue(q: unknown): void {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(q));
  } catch { /* storage unavailable — offline sales stay disabled */ }
}

const num = (v: string | number | null | undefined): number => Number(v ?? 0);

export default function PosTerminalPage() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading } = useAuth();
  const barcodeRef = useRef<HTMLInputElement>(null);

  const [terminals, setTerminals] = useState<PosTerminalRow[]>([]);
  const [terminalId, setTerminalId] = useState<number | null>(null);
  const [inventory, setInventory] = useState<LocationInventoryRow[]>([]);
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartDiscount, setCartDiscount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [tendered, setTendered] = useState('');
  const [online, setOnline] = useState(true);
  const [queued, setQueued] = useState(0);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<PosTransactionRow | null>(null);
  const [shiftId, setShiftId] = useState<number | null>(null);
  const [showShiftOpen, setShowShiftOpen] = useState(false);
  const [floatAmount, setFloatAmount] = useState('');
  const [showCloseShift, setShowCloseShift] = useState(false);
  const [actualCash, setActualCash] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  const terminal = useMemo(() => terminals.find((t) => t.id === terminalId) ?? null, [terminals, terminalId]);

  const refreshQueue = useCallback(() => setQueued(readQueue().length), []);

  const loadInventory = useCallback(async () => {
    try {
      const rows = await retailApi.inventory({ search: search || undefined });
      setInventory(rows);
    } catch {
      /* surfaced via connection banner */
    }
  }, [search]);

  // Keep the scanner lane focused: keyboard-wedge scanners type into whatever
  // input is active, so focus the barcode field on mount instead of using the
  // autoFocus prop (jsx-a11y/no-autofocus).
  useEffect(() => {
    barcodeRef.current?.focus();
  }, []);

  // Boot: resolve session + terminal + inventory.
  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.push('/vendor/login?next=/pos');
  }, [isLoading, isAuthenticated, router]);

  useEffect(() => {
    if (!isAuthenticated) return;
    refreshQueue();
    setOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, [isAuthenticated, refreshQueue]);

  useEffect(() => {
    if (!isAuthenticated) return;
    (async () => {
      try {
        const terms = await retailApi.terminals();
        setTerminals(terms.filter((t) => t.status === 'ACTIVE'));
        const saved = Number(localStorage.getItem('wmpc_pos_terminal') ?? 0);
        if (saved && terms.some((t) => t.id === saved)) setTerminalId(saved);
        await loadInventory();
        const shifts = await retailApi.myShifts().catch(() => []);
        const open = shifts.find((s) => s.status === 'OPEN');
        if (open) setShiftId(open.id);
      } catch (e) {
        toast.error((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ?? 'Failed to load POS session');
      }
    })();
  }, [isAuthenticated, loadInventory]);

  // Heartbeat while a terminal is selected.
  useEffect(() => {
    if (!terminalId) return;
    const t = setInterval(() => {
      void retailApi.heartbeat(terminalId).catch(() => undefined);
    }, 30_000);
    return () => clearInterval(t);
  }, [terminalId]);

  // Search debounce → server-side lookup fallback for barcodes.
  useEffect(() => {
    const t = setTimeout(() => {
      void loadInventory();
    }, 250);
    return () => clearTimeout(t);
  }, [search, loadInventory]);

  const subtotal = cart.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  const lineDiscounts = cart.reduce((s, l) => s + Math.min(l.discount, l.unitPrice * l.quantity), 0);
  const discountTotal = lineDiscounts + Math.min(cartDiscount, Math.max(0, subtotal - lineDiscounts));
  const taxable = Math.max(0, subtotal - discountTotal);
  const taxTotal = cart.reduce((s, l) => {
    const net = l.unitPrice * l.quantity - Math.min(l.discount, l.unitPrice * l.quantity);
    const share = subtotal - lineDiscounts > 0 ? net / (subtotal - lineDiscounts) : 0;
    return s + (taxable * share * l.taxRatePct) / 100;
  }, 0);
  const total = taxable + taxTotal;
  const change = paymentMethod === 'CASH' ? Math.max(0, (Number(tendered) || 0) - total) : 0;

  const addToCart = useCallback((row: LocationInventoryRow, qty = 1) => {
    const available = row.available;
    setCart((prev) => {
      const existing = prev.find((l) => l.productId === row.product_id);
      if (existing) {
        const nextQty = existing.quantity + qty;
        if (nextQty > available) {
          toast.error(`Only ${available} available at this branch`);
          return prev;
        }
        return prev.map((l) => (l.productId === row.product_id ? { ...l, quantity: nextQty } : l));
      }
      if (qty > available) {
        toast.error(available > 0 ? `Only ${available} available at this branch` : 'Out of stock at this branch');
        return prev;
      }
      return [
        ...prev,
        {
          productId: row.product_id,
          name: row.product_name,
          sku: row.product?.sku ?? null,
          barcode: null,
          unitPrice: num(row.product?.price),
          quantity: qty,
          discount: 0,
          taxRatePct: TAX_RATE,
          stockAvailable: available,
        },
      ];
    });
  }, []);

  /** Barcode scan / SKU entry: resolve through the POS lookup API first. */
  const resolveAndAdd = useCallback(
    async (code: string) => {
      const trimmed = code.trim();
      if (!trimmed || !terminalId) return;
      try {
        const found = await retailApi.lookup({ barcode: trimmed, terminalId });
        const row: LocationInventoryRow = {
          id: 0, branch_id: 0, product_id: found.productId, on_hand: 0, reserved: 0, damaged: 0, incoming: 0,
          cost_price: null, low_stock_threshold: 0, available: found.stockAvailable ?? 0, product_name: found.name,
          branch: { id: 0, name: '', code: '', store: { id: 0, name: '' } },
          product: { id: found.productId, name: found.name, slug: '', sku: found.sku, price: found.unitPrice, images: null, stock: found.stockAvailable ?? 0 },
        };
        setCart((prev) => {
          const existing = prev.find((l) => l.productId === found.productId);
          if (existing) {
            if (existing.quantity + 1 > (found.stockAvailable ?? 0)) {
              toast.error(`Only ${found.stockAvailable} available`);
              return prev;
            }
            return prev.map((l) => (l.productId === found.productId ? { ...l, quantity: l.quantity + 1, unitPrice: found.unitPrice } : l));
          }
          if ((found.stockAvailable ?? 0) < 1) {
            toast.error('Out of stock at this branch');
            return prev;
          }
          return [
            ...prev,
            {
              productId: found.productId,
              name: found.name,
              sku: found.sku,
              barcode: found.barcode,
              unitPrice: found.unitPrice,
              quantity: 1,
              discount: 0,
              taxRatePct: TAX_RATE,
              stockAvailable: found.stockAvailable ?? 0,
            },
          ];
        });
        toast.success(`Added ${found.name}`);
      } catch {
        toast.error(`Unknown barcode/SKU "${trimmed}" — search the catalogue or ask a manager`);
      }
    },
    [terminalId],
  );

  const filtered = useMemo(() => {
    if (categoryFilter === 'ALL') return inventory;
    return inventory.filter((r) => (r.product?.sku ?? '').includes(categoryFilter) || r.product_name.toUpperCase().includes(categoryFilter));
  }, [inventory, categoryFilter]);

  const clearCart = () => {
    setCart([]);
    setCartDiscount(0);
    setTendered('');
  };

  const doCheckout = useCallback(
    async (offline = false) => {
      if (!terminalId || cart.length === 0) return;
      setBusy(true);
      const clientTxnId = crypto.randomUUID();
      const payments = offline
        ? [{ method: 'CASH' as PaymentMethod, amount: Math.round(total * 100) / 100 }]
        : [{ method: paymentMethod, amount: paymentMethod === 'CASH' && Number(tendered) > total ? Math.round(total * 100) / 100 : Math.round(total * 100) / 100 }];
      const body = {
        terminalId,
        clientTxnId,
        offline,
        shiftId: shiftId ?? undefined,
        cartDiscount: cartDiscount || undefined,
        lines: cart.map((l) => ({ productId: l.productId, quantity: l.quantity, discount: l.discount || undefined, taxRatePct: l.taxRatePct })),
        payments,
      };
      try {
        const result = await retailApi.checkout(body);
        setReceipt(result.transaction);
        clearCart();
        await loadInventory();
        if (result.replay) toast('Already processed (idempotent replay)', { icon: 'ℹ️' });
        else toast.success(`Sale ${result.transaction.transaction_number} complete`);
      } catch (err) {
        const msg =
          (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ?? 'Checkout failed';
        if (offline || !online) {
          const q = readQueue();
          q.push({ clientTxnId, lines: cart, payments, total, at: new Date().toISOString() });
          writeQueue(q);
          refreshQueue();
          toast.success('Offline — sale queued for sync');
          clearCart();
        } else if (msg.includes('INSUFFICIENT') || msg.includes('STOCK')) {
          toast.error(msg);
          await loadInventory();
        } else {
          toast.error(msg);
        }
      } finally {
        setBusy(false);
      }
    },
    [terminalId, cart, cartDiscount, total, paymentMethod, tendered, shiftId, online, loadInventory, refreshQueue],
  );

  const syncQueued = useCallback(async () => {
    if (!terminalId) return;
    setBusy(true);
    try {
      // Replay queued sales through the idempotent checkout; the same
      // clientTxnId guarantees no double-deduction on retries.
      const q = readQueue();
      const remaining: typeof q = [];
      for (const item of q) {
        try {
          await retailApi.checkout({
            terminalId,
            clientTxnId: item.clientTxnId,
            offline: false,
            lines: item.lines.map((l) => ({ productId: l.productId, quantity: l.quantity, discount: l.discount || undefined, taxRatePct: l.taxRatePct })),
            payments: item.payments,
          });
        } catch {
          remaining.push(item);
        }
      }
      writeQueue(remaining);
      refreshQueue();
      await retailApi.syncOffline(terminalId);
      await loadInventory();
      toast.success(`Synced ${q.length - remaining.length} offline sale(s)`);
    } finally {
      setBusy(false);
    }
  }, [terminalId, refreshQueue, loadInventory]);

  // Auto-sync when connectivity returns.
  useEffect(() => {
    if (online && queued > 0) void syncQueued();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  if (!isAuthenticated) return <div className="flex min-h-screen items-center justify-center text-gray-500">Loading POS…</div>;

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      {/* ---------- Header ---------- */}
      <header className="flex flex-wrap items-center gap-3 border-b border-slate-800 bg-slate-900 px-4 py-2">
        <span className="text-lg font-black tracking-tight text-emerald-400">WMPC POS</span>
        <select
          className="rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-sm"
          value={terminalId ?? ''}
          onChange={(e) => {
            const id = Number(e.target.value);
            setTerminalId(id);
            localStorage.setItem('wmpc_pos_terminal', String(id));
          }}
        >
          <option value="">Select terminal…</option>
          {terminals.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} · {t.code} · {t.branch?.name}
            </option>
          ))}
        </select>
        <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${online ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400'}`}>
          {online ? 'ONLINE' : 'OFFLINE'}
        </span>
        {queued > 0 && (
          <button onClick={() => void syncQueued()} className="rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-bold text-amber-300 hover:bg-amber-500/30">
            {queued} queued — Sync now
          </button>
        )}
        <span className="ml-auto hidden text-sm text-slate-400 sm:block">
          {user?.firstName ?? ''} {user?.lastName ?? ''} {shiftId ? `· Shift #${shiftId}` : ''}
        </span>
        {!shiftId && terminalId ? (
          <button onClick={() => setShowShiftOpen(true)} className="rounded-md bg-emerald-600 px-3 py-1 text-sm font-semibold hover:bg-emerald-500">
            Open shift
          </button>
        ) : shiftId ? (
          <button onClick={() => setShowCloseShift(true)} className="rounded-md bg-slate-700 px-3 py-1 text-sm font-semibold hover:bg-slate-600">
            Close shift
          </button>
        ) : null}
        <a href="/pos/hardware" className="rounded-md bg-slate-800 px-3 py-1 text-sm text-slate-300 hover:bg-slate-700">Hardware</a>
      </header>

      {!terminalId && (
        <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-sm text-amber-300">
          Select or register a POS terminal to start selling.
        </div>
      )}

      <div className="flex flex-1 flex-col overflow-hidden lg:flex-row">
        {/* ---------- Catalogue ---------- */}
        <section className="flex flex-1 flex-col overflow-hidden p-4">
          <div className="mb-3 flex gap-2">
            <input
              ref={barcodeRef}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void resolveAndAdd(search);
                  setSearch('');
                }
              }}
              placeholder="Scan barcode or search SKU / product name…"
              className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-base outline-none ring-emerald-500 focus:ring"
            />
          </div>
          <div className="mb-3 flex flex-wrap gap-2 text-xs">
            {['ALL', ...new Set(inventory.slice(0, 40).map((r) => r.product_name.split(' ')[0].toUpperCase()))].slice(0, 8).map((c) => (
              <button
                key={c}
                onClick={() => setCategoryFilter(c)}
                className={`rounded-full px-3 py-1 font-semibold ${categoryFilter === c ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}
              >
                {c}
              </button>
            ))}
          </div>
          <div className="grid flex-1 auto-rows-min grid-cols-2 gap-3 overflow-y-auto pb-4 sm:grid-cols-3 xl:grid-cols-4">
            {filtered.map((row) => (
              <button
                key={row.id || row.product_id}
                disabled={row.available <= 0}
                onClick={() => addToCart(row)}
                className="flex flex-col rounded-xl border border-slate-800 bg-slate-900 p-3 text-left transition hover:border-emerald-500/60 disabled:opacity-40"
              >
                <div className="mb-2 flex h-20 items-center justify-center overflow-hidden rounded-lg bg-slate-800 text-3xl">
                  {(row.product?.images as unknown as string[] | null)?.[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={(row.product?.images as unknown as string[])[0]} alt="" className="h-full w-full object-cover" />
                  ) : (
                    '🛒'
                  )}
                </div>
                <span className="line-clamp-2 text-sm font-semibold">{row.product_name}</span>
                <span className="mt-1 text-emerald-400 font-bold">{naira(row.product?.price)}</span>
                <span className={`text-xs ${row.available <= row.low_stock_threshold ? 'text-amber-400' : 'text-slate-500'}`}>
                  {row.available} in stock{row.product?.sku ? ` · ${row.product.sku}` : ''}
                </span>
              </button>
            ))}
            {filtered.length === 0 && (
              <div className="col-span-full rounded-xl border border-dashed border-slate-700 p-8 text-center text-slate-500">
                No products stocked at this branch yet. A manager can add stock from Vendor → Retail → Inventory.
              </div>
            )}
          </div>
        </section>

        {/* ---------- Cart ---------- */}
        <aside className="flex w-full flex-col border-t border-slate-800 bg-slate-900 lg:w-[420px] lg:border-l lg:border-t-0">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
            <h2 className="font-bold">Current sale</h2>
            <button onClick={clearCart} className="text-xs text-rose-400 hover:text-rose-300">Clear</button>
          </div>
          <div className="flex-1 overflow-y-auto px-4 py-2">
            {cart.map((l) => (
              <div key={l.productId} className="flex items-center gap-2 border-b border-slate-800 py-2">
                <div className="flex-1">
                  <div className="text-sm font-semibold">{l.name}</div>
                  <div className="text-xs text-slate-500">{naira(l.unitPrice)} each</div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    className="h-7 w-7 rounded bg-slate-800 hover:bg-slate-700"
                    onClick={() => setCart((p) => p.map((x) => (x.productId === l.productId ? { ...x, quantity: Math.max(1, x.quantity - 1) } : x)))}
                  >
                    −
                  </button>
                  <span className="w-8 text-center text-sm">{l.quantity}</span>
                  <button
                    className="h-7 w-7 rounded bg-slate-800 hover:bg-slate-700"
                    onClick={() =>
                      setCart((p) =>
                        p.map((x) =>
                          x.productId === l.productId
                            ? { ...x, quantity: x.quantity + 1 <= x.stockAvailable ? x.quantity + 1 : (toast.error(`Only ${x.stockAvailable} available`), x.quantity) }
                            : x,
                        ),
                      )
                    }
                  >
                    +
                  </button>
                </div>
                <div className="w-20 text-right text-sm font-bold">{naira(num(l.unitPrice) * l.quantity)}</div>
                <button className="text-slate-500 hover:text-rose-400" onClick={() => setCart((p) => p.filter((x) => x.productId !== l.productId))}>
                  ✕
                </button>
              </div>
            ))}
            {cart.length === 0 && <div className="py-10 text-center text-sm text-slate-500">Scan or tap a product to begin.</div>}
          </div>

          <div className="border-t border-slate-800 px-4 py-3 text-sm">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-slate-400">Cart discount (₦)</span>
              <input
                type="number"
                min={0}
                value={cartDiscount || ''}
                placeholder="0"
                onChange={(e) => setCartDiscount(Math.max(0, Number(e.target.value)))}
                className="w-28 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-right"
              />
            </div>
            <div className="flex justify-between text-slate-400"><span>Subtotal</span><span>{naira(subtotal)}</span></div>
            <div className="flex justify-between text-slate-400"><span>Discount</span><span>−{naira(discountTotal)}</span></div>
            <div className="flex justify-between text-slate-400"><span>Tax (VAT {TAX_RATE}%)</span><span>{naira(taxTotal)}</span></div>
            <div className="mt-1 flex justify-between text-xl font-black text-emerald-400"><span>Total</span><span>{naira(total)}</span></div>

            <div className="mt-3 grid grid-cols-4 gap-1">
              {(['CASH', 'CARD', 'BANK_TRANSFER', 'WALLET'] as PaymentMethod[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setPaymentMethod(m)}
                  className={`rounded-md px-1 py-2 text-xs font-bold ${paymentMethod === m ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}
                >
                  {m.replace('_', ' ')}
                </button>
              ))}
            </div>
            {paymentMethod === 'CASH' && (
              <div className="mt-2 flex items-center gap-2">
                <span className="text-slate-400">Tendered</span>
                <input
                  type="number"
                  value={tendered}
                  onChange={(e) => setTendered(e.target.value)}
                  className="flex-1 rounded border border-slate-700 bg-slate-800 px-2 py-1.5 text-right"
                  placeholder="0.00"
                />
                <span className="w-28 text-right font-bold text-amber-400">Change {naira(change)}</span>
              </div>
            )}
            {paymentMethod !== 'CASH' && (
              <p className="mt-2 text-xs text-amber-400">
                {paymentMethod} is recorded as PENDING until the provider confirms — the receipt will not show it as settled.
              </p>
            )}
            <button
              disabled={busy || cart.length === 0 || !terminalId || (paymentMethod === 'CASH' && Number(tendered) > 0 && Number(tendered) < total)}
              onClick={() => void doCheckout(!online)}
              className="mt-3 w-full rounded-lg bg-emerald-500 py-3 text-base font-black text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {!online ? `QUEUE OFFLINE SALE · ${naira(total)}` : `CHARGE ${naira(total)}`}
            </button>
          </div>
        </aside>
      </div>

      {/* ---------- Receipt modal ---------- */}
      {receipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="max-h-[90vh] w-full max-w-sm overflow-y-auto rounded-xl bg-white p-6 text-black">
            <div id="wmpc-receipt" className="font-mono text-xs">
              <div className="text-center">
                <div className="text-base font-black">{String((receipt.receipt_payload as Record<string, unknown>)?.storeName ?? 'WMPC Store')}</div>
                <div>{String((receipt.receipt_payload as Record<string, unknown>)?.branchName ?? '')}</div>
                <div>{String((receipt.receipt_payload as Record<string, unknown>)?.terminalCode ?? '')} · Cashier: {receipt.cashier?.name ?? '—'}</div>
              </div>
              <hr className="my-2 border-dashed" />
              <div>Receipt: {receipt.transaction_number}</div>
              <div>Date: {new Date(receipt.created_at).toLocaleString()}</div>
              <hr className="my-2 border-dashed" />
              {receipt.items.map((i) => (
                <div key={i.id} className="flex justify-between">
                  <span>{i.quantity} × {i.product_name}</span>
                  <span>{naira(i.total)}</span>
                </div>
              ))}
              <hr className="my-2 border-dashed" />
              <div className="flex justify-between"><span>Subtotal</span><span>{naira(receipt.subtotal)}</span></div>
              <div className="flex justify-between"><span>Discount</span><span>−{naira(receipt.discount_total)}</span></div>
              <div className="flex justify-between"><span>Tax</span><span>{naira(receipt.tax_total)}</span></div>
              <div className="flex justify-between text-sm font-black"><span>TOTAL</span><span>{naira(receipt.total)}</span></div>
              {receipt.payments.map((p) => (
                <div key={p.id} className="flex justify-between">
                  <span>{p.method} {p.status === 'PENDING' ? '(pending)' : ''}</span>
                  <span>{naira(p.amount)}</span>
                </div>
              ))}
              <div className="flex justify-between"><span>Change</span><span>{naira(receipt.change_given)}</span></div>
              <hr className="my-2 border-dashed" />
              <div className="text-center">Thank you for shopping with us!</div>
              <div className="mt-1 text-center text-[10px] text-gray-500">Powered by WMPC Omnichannel</div>
            </div>
            <div className="mt-4 flex gap-2">
              <button onClick={() => window.print()} className="flex-1 rounded-lg bg-slate-800 py-2 font-semibold text-white hover:bg-slate-700">Print receipt</button>
              <button onClick={() => { setReceipt(null); barcodeRef.current?.focus(); }} className="flex-1 rounded-lg bg-emerald-600 py-2 font-semibold text-white hover:bg-emerald-500">New sale</button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- Shift modals ---------- */}
      {showShiftOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-xl bg-slate-900 p-6 text-slate-100">
            <h3 className="mb-3 font-bold">Open shift</h3>
            <label htmlFor="pos-shift-open-float" className="text-sm text-slate-400">Opening cash float (₦)</label>
            <input id="pos-shift-open-float" type="number" value={floatAmount} onChange={(e) => setFloatAmount(e.target.value)} className="mb-3 mt-1 w-full rounded border border-slate-700 bg-slate-800 px-3 py-2" />
            <button
              disabled={!terminalId}
              onClick={async () => {
                try {
                  const s = await retailApi.openShift({ terminalId: terminalId!, openingFloat: Number(floatAmount) || 0 });
                  setShiftId(s.id);
                  setShowShiftOpen(false);
                  toast.success('Shift opened');
                } catch (e) {
                  toast.error((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ?? 'Failed');
                }
              }}
              className="w-full rounded-lg bg-emerald-600 py-2 font-semibold hover:bg-emerald-500"
            >
              Open shift
            </button>
          </div>
        </div>
      )}

      {showCloseShift && shiftId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-xl bg-slate-900 p-6 text-slate-100">
            <h3 className="mb-3 font-bold">Close shift</h3>
            <label htmlFor="pos-shift-close-actual" className="text-sm text-slate-400">Actual cash in drawer (₦)</label>
            <input id="pos-shift-close-actual" type="number" value={actualCash} onChange={(e) => setActualCash(e.target.value)} className="mb-3 mt-1 w-full rounded border border-slate-700 bg-slate-800 px-3 py-2" />
            <button
              onClick={async () => {
                try {
                  const r = await retailApi.closeShift({ shiftId, actualClosing: Number(actualCash) || 0 });
                  toast[r.balanced ? 'success' : 'error'](
                    r.balanced ? 'Shift closed — balanced' : `Shift closed — variance ${naira(r.difference)} (expected ${naira(r.expected)})`,
                  );
                  setShiftId(null);
                  setShowCloseShift(false);
                } catch (e) {
                  toast.error((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ?? 'Failed');
                }
              }}
              className="w-full rounded-lg bg-rose-600 py-2 font-semibold hover:bg-rose-500"
            >
              Close shift
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
