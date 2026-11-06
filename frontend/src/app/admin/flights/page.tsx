'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import type { RootState } from '@/store';
import {
  adminBookingDetail,
  adminBookings,
  adminCompleteRefund,
  adminCreateMarkupRule,
  adminDashboard,
  adminDecideRefund,
  adminDeleteMarkupRule,
  adminFailureReport,
  adminMarkupRules,
  adminRecordTickets,
  adminRefundRequests,
  adminReconcilePayments,
  adminReconcileTransaction,
  adminRetryFulfilment,
  adminRevenueReport,
  adminSaveCredentials,
  adminSuppliers,
  adminTestSupplier,
  adminTransactions,
  adminUpdateMarkupRule,
  adminUpdateSupplier,
  adminVerifySupplier,
  errorMessage,
  type AdminFlightBookingRow,
  type AdminFlightDashboard,
} from '@/lib/flights';

type Tab = 'overview' | 'bookings' | 'requests' | 'suppliers' | 'transactions' | 'reports' | 'markup';

const TABS: Array<{ value: Tab; label: string }> = [
  { value: 'overview', label: 'Overview' },
  { value: 'bookings', label: 'Bookings & ticketing' },
  { value: 'requests', label: 'Cancellations & refunds' },
  { value: 'suppliers', label: 'Suppliers & coverage' },
  { value: 'transactions', label: 'Supplier reconciliation' },
  { value: 'reports', label: 'Sales & performance' },
  { value: 'markup', label: 'Markup & commission' },
];

function naira(value: number | string | null | undefined): string {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) return '—';
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(amount);
}

function shortDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

const STATUS_BADGE: Record<string, string> = {
  CONFIRMED: 'bg-emerald-100 text-emerald-800',
  TICKET_PENDING: 'bg-amber-100 text-amber-900',
  SUPPLIER_FAILED: 'bg-red-100 text-red-800',
  REFUND_PENDING: 'bg-amber-100 text-amber-900',
  REFUNDED: 'bg-emerald-100 text-emerald-800',
  AWAITING_PAYMENT: 'bg-gray-100 text-gray-700',
  PAID: 'bg-sky-100 text-sky-800',
  SUPPLIER_PROCESSING: 'bg-sky-100 text-sky-800',
};

function AdminFlights() {
  const role = useSelector((state: RootState) => state.auth.user?.roleName);
  const isSuperAdmin = role === 'SUPER_ADMIN';
  const [tab, setTab] = useState<Tab>('overview');
  const [dashboard, setDashboard] = useState<AdminFlightDashboard | null>(null);
  const [bookings, setBookings] = useState<AdminFlightBookingRow[]>([]);
  const [bookingStatus, setBookingStatus] = useState('');
  const [bookingSearch, setBookingSearch] = useState('');
  const [detail, setDetail] = useState<Awaited<ReturnType<typeof adminBookingDetail>> | null>(null);
  const [requests, setRequests] = useState<Awaited<ReturnType<typeof adminRefundRequests>>>([]);
  const [suppliers, setSuppliers] = useState<Awaited<ReturnType<typeof adminSuppliers>>>([]);
  const [credentialDraft, setCredentialDraft] = useState<Record<string, Record<string, string>>>({});
  const [transactions, setTransactions] = useState<Array<Record<string, unknown>>>([]);
  const [paymentReport, setPaymentReport] = useState<Awaited<ReturnType<typeof adminReconcilePayments>> | null>(null);
  const [reconciliation, setReconciliation] = useState('PENDING');
  const [report, setReport] = useState<Awaited<ReturnType<typeof adminRevenueReport>> | null>(null);
  const [reportGroup, setReportGroup] = useState<'day' | 'airline' | 'supplier' | 'route'>('day');
  const [failures, setFailures] = useState<Awaited<ReturnType<typeof adminFailureReport>> | null>(null);
  const [rules, setRules] = useState<Awaited<ReturnType<typeof adminMarkupRules>>>([]);
  const [ruleDraft, setRuleDraft] = useState({ category: 'DOMESTIC', markupPercent: '5', commissionPercent: '0', markupFixed: '0', priority: '100' });
  const [ticketDraft, setTicketDraft] = useState('');
  const [decision, setDecision] = useState<Record<number, { approvedAmount?: string; note?: string; newOfferRef?: string }>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const run = useCallback(async (action: () => Promise<void>) => {
    setLoading(true);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadOverview = useCallback(async () => {
    await run(async () => setDashboard(await adminDashboard()));
  }, [run]);

  const loadBookings = useCallback(async () => {
    await run(async () => {
      const result = await adminBookings({ status: bookingStatus || undefined, q: bookingSearch || undefined, limit: 50 });
      setBookings(result.rows);
    });
  }, [run, bookingStatus, bookingSearch]);

  const loadRequests = useCallback(async () => {
    await run(async () => setRequests(await adminRefundRequests()));
  }, [run]);

  const loadSuppliers = useCallback(async () => {
    await run(async () => setSuppliers(await adminSuppliers()));
  }, [run]);

  const loadTransactions = useCallback(async () => {
    await run(async () => {
      const result = await adminTransactions({ reconciliation: reconciliation || undefined, limit: 100 });
      setTransactions(result.rows);
    });
  }, [run, reconciliation]);

  const loadReports = useCallback(async () => {
    await run(async () => {
      const [revenue, failure] = await Promise.all([adminRevenueReport({ groupBy: reportGroup }), adminFailureReport()]);
      setReport(revenue);
      setFailures(failure);
    });
  }, [run, reportGroup]);

  const loadRules = useCallback(async () => {
    await run(async () => setRules(await adminMarkupRules()));
  }, [run]);

  useEffect(() => {
    if (tab === 'overview') void loadOverview();
    if (tab === 'bookings') void loadBookings();
    if (tab === 'requests') void loadRequests();
    if (tab === 'suppliers') void loadSuppliers();
    if (tab === 'transactions') void loadTransactions();
    if (tab === 'reports') void loadReports();
    if (tab === 'markup') void loadRules();
  }, [tab, loadOverview, loadBookings, loadRequests, loadSuppliers, loadTransactions, loadReports, loadRules]);

  const openBooking = async (bookingRef: string) => {
    await run(async () => setDetail(await adminBookingDetail(bookingRef)));
  };

  const retryFulfilment = async (bookingRef: string) => {
    await run(async () => {
      await adminRetryFulfilment(bookingRef);
      setNotice('Supplier fulfilment retried.');
      setDetail(await adminBookingDetail(bookingRef));
      await loadBookings();
    });
  };

  const saveTickets = async () => {
    if (!detail) return;
    const tickets = ticketDraft
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, index) => {
        const [first, second] = line.split(',').map((part) => part.trim());
        if (second) return { passengerIndex: Number(first), ticketNumber: second };
        return { passengerIndex: index, ticketNumber: first };
      });
    await run(async () => {
      await adminRecordTickets(detail.booking_ref, tickets);
      setNotice('Ticket numbers recorded.');
      setTicketDraft('');
      setDetail(await adminBookingDetail(detail.booking_ref));
    });
  };

  const decide = async (requestId: number, action: 'APPROVE' | 'REJECT') => {
    const draft = decision[requestId] ?? {};
    await run(async () => {
      await adminDecideRefund(requestId, {
        action,
        note: draft.note,
        approvedAmount: draft.approvedAmount ? Number(draft.approvedAmount) : undefined,
        newOfferRef: draft.newOfferRef,
      });
      setNotice(action === 'APPROVE' ? 'Request approved.' : 'Request rejected.');
      await loadRequests();
    });
  };

  const completeRefund = async (requestId: number) => {
    const reference = window.prompt('Gateway/provider refund reference (from the Paystack/Flutterwave/Stripe dashboard)');
    if (!reference) return;
    await run(async () => {
      await adminCompleteRefund(requestId, { refundReference: reference });
      setNotice('Refund marked completed.');
      await loadRequests();
    });
  };

  const saveCredentials = async (code: string) => {
    const draft = credentialDraft[code] ?? {};
    const payload: Record<string, string | null> = {};
    for (const [key, value] of Object.entries(draft)) {
      if (value.trim()) payload[key] = value.trim();
    }
    if (Object.keys(payload).length === 0) {
      setError('Enter at least one credential value.');
      return;
    }
    await run(async () => {
      await adminSaveCredentials(code, payload);
      setCredentialDraft((current) => ({ ...current, [code]: {} }));
      setNotice(`Credentials sealed for ${code}. Values are write-only and never returned by the API.`);
      await loadSuppliers();
    });
  };

  const toggleSupplier = async (code: string, enabled: boolean) => {
    await run(async () => {
      await adminUpdateSupplier(code, { isEnabled: enabled, ...(enabled ? { status: 'SANDBOX' } : { status: 'DISABLED' }) });
      setNotice(`${code} ${enabled ? 'enabled' : 'disabled'}.`);
      await loadSuppliers();
    });
  };

  const testSupplier = async (code: string) => {
    await run(async () => {
      const result = await adminTestSupplier(code);
      setNotice(`${code} health: ${result.ok ? 'OK' : 'FAILED'} (${result.latencyMs}ms)${result.detail ? ` — ${result.detail}` : ''}`);
      await loadSuppliers();
    });
  };

  const verifySupplier = async (code: string) => {
    await run(async () => {
      const result = await adminVerifySupplier(code);
      const covered = (result as { results?: Array<{ airlineCode: string; status: string }> }).results ?? [];
      setNotice(`${code} coverage probe complete: ${covered.filter((row) => row.status === 'VERIFIED').length} verified of ${covered.length}.`);
      await loadSuppliers();
    });
  };

  const reconcile = async (id: number, status: 'MATCHED' | 'MISMATCH' | 'IGNORED') => {
    await run(async () => {
      await adminReconcileTransaction(id, { status });
      setNotice(`Transaction ${id} marked ${status}.`);
      await loadTransactions();
    });
  };

  const reconcilePayments = async () => {
    await run(async () => {
      const report = await adminReconcilePayments({ olderThanMinutes: 5 });
      setPaymentReport(report);
      setNotice(`Checked ${report.checked} pending gateway payments — ${report.settled} settled.`);
      await loadTransactions();
    });
  };

  const createRule = async () => {
    await run(async () => {
      await adminCreateMarkupRule({
        category: ruleDraft.category,
        markupPercent: Number(ruleDraft.markupPercent),
        commissionPercent: Number(ruleDraft.commissionPercent),
        markupFixed: Number(ruleDraft.markupFixed),
        priority: Number(ruleDraft.priority),
      });
      setNotice('Markup rule created.');
      await loadRules();
    });
  };

  const overviewCards = useMemo(() => {
    if (!dashboard) return [];
    const bookings = dashboard.bookings as Record<string, number>;
    return [
      { label: 'Bookings (30d)', value: bookings.last30 ?? 0 },
      { label: 'Ticketed', value: bookings.ticketed ?? 0 },
      { label: 'Ticket pending', value: bookings.ticketPending ?? 0 },
      { label: 'Failed', value: bookings.failed ?? 0 },
      { label: 'Gross (30d)', value: naira(dashboard.revenue.grossNgn30) },
      { label: 'Margin (30d)', value: naira(dashboard.revenue.marginNgn30) },
      { label: 'Open refunds', value: dashboard.refunds.open },
      { label: 'Unreconciled txns', value: dashboard.reconciliation.pending },
    ];
  }, [dashboard]);

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-7xl space-y-5">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Flight management</h1>
            <p className="text-sm text-gray-600">
              Suppliers, inventory coverage, ticketing, refunds, reconciliation and revenue.
              {!isSuperAdmin && ' Supplier configuration and markup are SUPER_ADMIN-only.'}
            </p>
          </div>
          <button onClick={() => void (tab === 'overview' ? loadOverview() : undefined)} disabled={loading}
            className="rounded-lg border border-gray-300 px-3 py-2 text-xs font-bold text-gray-700 disabled:opacity-50">
            {loading ? 'Working…' : 'Refresh'}
          </button>
        </header>

        <nav className="flex flex-wrap gap-1 border-b border-gray-200 pb-2">
          {TABS.map((item) => (
            <button key={item.value} onClick={() => setTab(item.value)}
              className={`rounded-t-lg px-3 py-2 text-xs font-bold ${tab === item.value ? 'bg-teal-700 text-white' : 'text-gray-600 hover:bg-gray-100'}`}>
              {item.label}
            </button>
          ))}
        </nav>

        {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
        {notice && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}

        {tab === 'overview' && dashboard && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {overviewCards.map((card) => (
                <div key={card.label} className="rounded-xl border border-gray-200 bg-white p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">{card.label}</p>
                  <p className="mt-1 text-lg font-extrabold text-gray-900">{card.value}</p>
                </div>
              ))}
            </div>

            {dashboard.alerts.length > 0 && (
              <div className="space-y-2">
                {dashboard.alerts.map((alert, index) => (
                  <div key={index} className={`rounded-lg border p-3 text-xs ${
                    alert.level === 'CRITICAL' ? 'border-red-200 bg-red-50 text-red-800'
                      : alert.level === 'WARN' ? 'border-amber-200 bg-amber-50 text-amber-900'
                        : 'border-gray-200 bg-gray-50 text-gray-700'}`}>
                    <strong>{alert.level}:</strong> {alert.message}
                  </div>
                ))}
              </div>
            )}

            <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 text-[11px] uppercase text-gray-500">
                  <tr>
                    <th className="px-3 py-2">Supplier</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Bookings 30d</th>
                    <th className="px-3 py-2">Confirmed</th>
                    <th className="px-3 py-2">Failed</th>
                    <th className="px-3 py-2">Success</th>
                    <th className="px-3 py-2">Last health</th>
                  </tr>
                </thead>
                <tbody>
                  {dashboard.suppliers.map((supplier) => (
                    <tr key={supplier.code} className="border-t border-gray-100">
                      <td className="px-3 py-2 font-semibold text-gray-900">{supplier.name}<span className="block text-[10px] text-gray-400">{supplier.code}</span></td>
                      <td className="px-3 py-2">
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${supplier.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'}`}>
                          {supplier.enabled ? supplier.status : 'DISABLED'}
                        </span>
                      </td>
                      <td className="px-3 py-2">{supplier.bookings30}</td>
                      <td className="px-3 py-2">{supplier.confirmed30}</td>
                      <td className="px-3 py-2">{supplier.failed30}</td>
                      <td className="px-3 py-2">{supplier.successRate === null ? '—' : `${supplier.successRate}%`}</td>
                      <td className="px-3 py-2">{supplier.lastHealthStatus ?? 'Never'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-gray-500">
              Revenue is computed from ledger entries in NGN. A supplier&apos;s coverage is only shown as verified after a
              live probe and a book/issue round trip.
            </p>
          </div>
        )}

        {tab === 'bookings' && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <input value={bookingSearch} onChange={(event) => setBookingSearch(event.target.value)}
                placeholder="Booking ref, PNR or payment reference"
                className="min-w-[220px] flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm" />
              <select value={bookingStatus} onChange={(event) => setBookingStatus(event.target.value)}
                className="rounded-lg border border-gray-300 px-2 py-2 text-sm">
                <option value="">All statuses</option>
                {['AWAITING_PAYMENT', 'PAID', 'SUPPLIER_PROCESSING', 'CONFIRMED', 'TICKET_PENDING', 'SUPPLIER_FAILED', 'REFUND_PENDING', 'REFUNDED', 'CANCELLED'].map((status) => (
                  <option key={status} value={status}>{status.replace(/_/g, ' ')}</option>
                ))}
              </select>
              <button onClick={() => void loadBookings()} className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-bold text-white">Filter</button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 text-[11px] uppercase text-gray-500">
                  <tr>
                    <th className="px-3 py-2">Reference</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Route</th>
                    <th className="px-3 py-2">PNR / tickets</th>
                    <th className="px-3 py-2">Charge</th>
                    <th className="px-3 py-2">Created</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {bookings.map((booking) => (
                    <tr key={booking.bookingRef} className="border-t border-gray-100">
                      <td className="px-3 py-2 font-mono font-semibold text-gray-900">{booking.bookingRef}</td>
                      <td className="px-3 py-2">
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${STATUS_BADGE[booking.status] ?? 'bg-gray-100 text-gray-700'}`}>
                          {booking.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-3 py-2">{booking.airlineCode ?? '—'} · {booking.itinerary?.[0]?.origin ?? '—'}→{booking.itinerary?.[0]?.destination ?? '—'}</td>
                      <td className="px-3 py-2">{booking.pnr ?? '—'} {booking.tickets.length > 0 ? `· ${booking.tickets.length} tkt` : ''}</td>
                      <td className="px-3 py-2">{naira(booking.chargeAmount)}</td>
                      <td className="px-3 py-2">{shortDate(booking.createdAt)}</td>
                      <td className="px-3 py-2">
                        <button onClick={() => void openBooking(booking.bookingRef)} className="text-xs font-bold text-teal-700">Open</button>
                      </td>
                    </tr>
                  ))}
                  {bookings.length === 0 && <tr><td colSpan={7} className="px-3 py-6 text-center text-gray-500">No bookings match.</td></tr>}
                </tbody>
              </table>
            </div>

            {detail && (
              <div className="rounded-xl border border-gray-200 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-sm font-bold text-gray-900">{detail.booking_ref}</p>
                    <p className="text-xs text-gray-500">
                      {detail.status.replace(/_/g, ' ')} · payment {detail.payment_status} · {detail.pnr ? `PNR ${detail.pnr}` : 'no PNR'} · supplier {detail.supplier?.name}
                    </p>
                  </div>
                  <button onClick={() => setDetail(null)} className="text-xs text-gray-500">Close</button>
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-bold text-gray-800">Passengers & tickets</p>
                    {(detail.tickets ?? []).map((ticket) => (
                      <p key={ticket.ticket_number} className="text-xs text-gray-600">{ticket.passenger_name} · {ticket.ticket_number}</p>
                    ))}
                    {(detail.tickets ?? []).length === 0 && <p className="text-xs text-gray-500">No ticket issued.</p>}
                    <div className="mt-2">
                      <textarea value={ticketDraft} onChange={(event) => setTicketDraft(event.target.value)}
                        rows={3} placeholder={"Record airline-issued tickets, one per line:\n0,ET-1234567890\n1,ET-1234567891"}
                        className="w-full rounded-lg border border-gray-300 px-2 py-1 text-xs" />
                      <button onClick={() => void saveTickets()} disabled={!ticketDraft.trim()}
                        className="mt-1 rounded-lg bg-teal-700 px-3 py-1.5 text-[11px] font-bold text-white disabled:opacity-50">
                        Record tickets
                      </button>
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-gray-800">Timeline</p>
                    <div className="max-h-48 space-y-1 overflow-y-auto">
                      {(detail.events ?? []).map((event) => (
                        <p key={event.id} className="text-[11px] text-gray-600">
                          {shortDate(event.created_at)} · <strong>{event.event}</strong> ({event.actor})
                        </p>
                      ))}
                    </div>
                    {detail.payment_status === 'PAID' && !['CONFIRMED', 'TICKET_PENDING'].includes(detail.status) && (
                      <button onClick={() => void retryFulfilment(detail.booking_ref)}
                        className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-amber-900">
                        Retry supplier fulfilment
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'requests' && (
          <div className="space-y-3">
            {requests.length === 0 && <p className="text-sm text-gray-500">No cancellation, refund or reschedule requests.</p>}
            {requests.map((request) => {
              const draft = decision[request.id] ?? {};
              const open = ['REQUESTED', 'APPROVED', 'PROCESSING'].includes(request.status);
              return (
                <div key={request.id} className="rounded-xl border border-gray-200 bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-gray-900">
                        #{request.id} · {request.type} · {request.booking.booking_ref}
                        <span className="ml-2 rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-bold text-gray-700">{request.status}</span>
                      </p>
                      <p className="text-xs text-gray-500">
                        {request.booking.payment_method ?? '—'} · charged {naira(request.booking.charge_amount)} · PNR {request.booking.pnr ?? '—'} · requested {shortDate(request.requested_at)}
                      </p>
                      {request.reason && <p className="mt-1 text-xs text-gray-600">Reason: {request.reason}</p>}
                      {request.admin_note && <p className="text-xs text-gray-600">Admin note: {request.admin_note}</p>}
                      {request.supplier_reference && <p className="text-xs text-gray-600">Supplier ref: {request.supplier_reference}</p>}
                    </div>
                    {request.approved_amount && <p className="text-sm font-bold text-gray-900">{naira(request.approved_amount)}</p>}
                  </div>

                  {request.status === 'REQUESTED' && (
                    <div className="mt-3 flex flex-wrap items-end gap-2">
                      <label className="text-[11px] font-semibold text-gray-600">
                        Approved amount (blank = supplier refund / full charge)
                        <input value={draft.approvedAmount ?? ''} onChange={(event) => setDecision({ ...decision, [request.id]: { ...draft, approvedAmount: event.target.value } })}
                          className="mt-1 block w-40 rounded border border-gray-300 px-2 py-1 text-xs" />
                      </label>
                      {request.type === 'RESCHEDULE' && (
                        <label className="text-[11px] font-semibold text-gray-600">
                          New offer reference
                          <input value={draft.newOfferRef ?? ''} onChange={(event) => setDecision({ ...decision, [request.id]: { ...draft, newOfferRef: event.target.value } })}
                            className="mt-1 block w-56 rounded border border-gray-300 px-2 py-1 text-xs" />
                        </label>
                      )}
                      <label className="min-w-[200px] flex-1 text-[11px] font-semibold text-gray-600">
                        Note
                        <input value={draft.note ?? ''} onChange={(event) => setDecision({ ...decision, [request.id]: { ...draft, note: event.target.value } })}
                          className="mt-1 block w-full rounded border border-gray-300 px-2 py-1 text-xs" />
                      </label>
                      <button onClick={() => void decide(request.id, 'APPROVE')}
                        className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-bold text-white">Approve</button>
                      <button onClick={() => void decide(request.id, 'REJECT')}
                        className="rounded-lg border border-red-300 px-3 py-2 text-xs font-bold text-red-700">Reject</button>
                    </div>
                  )}
                  {request.status === 'PROCESSING' && (
                    <button onClick={() => void completeRefund(request.id)}
                      className="mt-2 rounded-lg border border-teal-300 px-3 py-1.5 text-xs font-bold text-teal-800">
                      Mark gateway refund completed
                    </button>
                  )}
                  {open && request.booking.payment_method === 'WALLET' && request.status === 'REQUESTED' && (
                    <p className="mt-2 text-[11px] text-gray-500">Wallet payments are refunded immediately when approved.</p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {tab === 'suppliers' && (
          <div className="space-y-4">
            {!isSuperAdmin && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                Read-only. Supplier credentials, enablement and coverage verification require SUPER_ADMIN.
              </div>
            )}
            {suppliers.map((supplier) => (
              <div key={supplier.code} className="rounded-xl border border-gray-200 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-gray-900">
                      {supplier.name}
                      <span className="ml-2 rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-bold text-gray-600">{supplier.code}</span>
                      <span className={`ml-2 rounded px-1.5 py-0.5 text-[10px] font-bold ${supplier.isEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'}`}>
                        {supplier.isEnabled ? supplier.status : 'DISABLED'}
                      </span>
                    </p>
                    <p className="mt-1 text-xs text-gray-500">
                      {supplier.environment} · priority {supplier.priority} · {supplier.credentialsConfigured ? 'credentials sealed' : 'no credentials'}
                      {' · '}{supplier.airlineBookingReady.length > 0 ? `booking-ready: ${supplier.airlineBookingReady.join(', ')}` : 'no verified booking capability'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => void testSupplier(supplier.code)} disabled={!supplier.credentialsConfigured}
                      className="rounded-lg border border-gray-300 px-3 py-1.5 text-[11px] font-bold text-gray-700 disabled:opacity-50">Test health</button>
                    {isSuperAdmin && (
                      <>
                        <button onClick={() => void verifySupplier(supplier.code)} disabled={!supplier.credentialsConfigured}
                          className="rounded-lg border border-teal-300 px-3 py-1.5 text-[11px] font-bold text-teal-800 disabled:opacity-50">Verify coverage</button>
                        <button onClick={() => void toggleSupplier(supplier.code, !supplier.isEnabled)}
                          className={`rounded-lg px-3 py-1.5 text-[11px] font-bold text-white ${supplier.isEnabled ? 'bg-red-600' : 'bg-teal-700'}`}>
                          {supplier.isEnabled ? 'Disable' : 'Enable'}
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <p className="mt-2 rounded-lg bg-gray-50 p-2 text-[11px] text-gray-600">{supplier.contractNotes}</p>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-bold text-gray-800">Airline coverage</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {supplier.coverage.map((row) => (
                        <span key={row.airlineCode}
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            row.status === 'VERIFIED' ? 'bg-emerald-100 text-emerald-800'
                              : row.status === 'UNSUPPORTED' ? 'bg-red-100 text-red-700'
                                : 'bg-amber-100 text-amber-900'}`}>
                          {row.airlineCode} {row.status === 'VERIFIED' ? '✓' : row.status === 'UNSUPPORTED' ? '✗' : '?'}
                        </span>
                      ))}
                      {supplier.coverage.length === 0 && <span className="text-[11px] text-gray-500">No coverage rows.</span>}
                    </div>
                    <p className="mt-1 text-[10px] text-gray-500">UNVERIFIED means the supplier advertises it but no live booking has been proven.</p>
                  </div>

                  <div>
                    <p className="text-xs font-bold text-gray-800">Credentials (write-only)</p>
                    <div className="mt-1 space-y-1">
                      {supplier.credentialFields.map((field) => (
                        <label key={field.name} className="block text-[10px] font-semibold text-gray-600">
                          {field.label}{field.required ? ' *' : ''}
                          <input
                            type={field.secret ? 'password' : 'text'}
                            placeholder={field.placeholder ?? (supplier.credentialsConfigured ? 'Leave blank to keep stored value' : '')}
                            value={credentialDraft[supplier.code]?.[field.name] ?? ''}
                            onChange={(event) => setCredentialDraft({
                              ...credentialDraft,
                              [supplier.code]: { ...(credentialDraft[supplier.code] ?? {}), [field.name]: event.target.value },
                            })}
                            disabled={!isSuperAdmin}
                            autoComplete="new-password"
                            className="mt-0.5 w-full rounded border border-gray-300 px-2 py-1 text-xs disabled:bg-gray-50"
                          />
                        </label>
                      ))}
                    </div>
                    {isSuperAdmin && (
                      <button onClick={() => void saveCredentials(supplier.code)}
                        className="mt-2 rounded-lg bg-teal-700 px-3 py-1.5 text-[11px] font-bold text-white">
                        Seal credentials
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'transactions' && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <select value={reconciliation} onChange={(event) => setReconciliation(event.target.value)}
                className="rounded-lg border border-gray-300 px-2 py-2 text-xs">
                <option value="PENDING">Unreconciled</option>
                <option value="MISMATCH">Mismatched</option>
                <option value="MATCHED">Matched</option>
                <option value="">All</option>
              </select>
              <button onClick={() => void loadTransactions()} className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-bold text-white">Load</button>
              <button onClick={() => void reconcilePayments()} className="rounded-lg border border-gray-300 px-3 py-2 text-xs font-bold text-gray-700">
                Reconcile pending payments
              </button>
            </div>
            {paymentReport && (
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-gray-700">
                Checked {paymentReport.checked} stuck gateway payments · settled {paymentReport.settled} ·
                still pending {paymentReport.stillPending} · failed {paymentReport.failed}
                {paymentReport.results.some((row) => row.detail) && (
                  <> — first error: {paymentReport.results.find((row) => row.detail)?.detail}</>
                )}
              </p>
            )}
            <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 text-[11px] uppercase text-gray-500">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Supplier</th>
                    <th className="px-3 py-2">Operation</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Reference</th>
                    <th className="px-3 py-2">Amount</th>
                    <th className="px-3 py-2">Reconciliation</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((row) => (
                    <tr key={String(row.id)} className="border-t border-gray-100">
                      <td className="px-3 py-2">{String(row.id)}</td>
                      <td className="px-3 py-2">{String((row.supplier as { code?: string } | undefined)?.code ?? row.supplier_id ?? '—')}</td>
                      <td className="px-3 py-2">{String(row.operation)}</td>
                      <td className="px-3 py-2">{String(row.status)}</td>
                      <td className="px-3 py-2 font-mono text-[10px]">{String(row.supplier_reference ?? '—')}</td>
                      <td className="px-3 py-2">{row.amount ? `${row.currency ?? ''} ${Number(row.amount).toFixed(2)}` : '—'}</td>
                      <td className="px-3 py-2">{String(row.reconciliation_status)}</td>
                      <td className="px-3 py-2">
                        {row.reconciliation_status === 'PENDING' && (
                          <span className="flex gap-1">
                            <button onClick={() => void reconcile(Number(row.id), 'MATCHED')} className="text-[10px] font-bold text-emerald-700">Match</button>
                            <button onClick={() => void reconcile(Number(row.id), 'MISMATCH')} className="text-[10px] font-bold text-red-700">Mismatch</button>
                            <button onClick={() => void reconcile(Number(row.id), 'IGNORED')} className="text-[10px] font-bold text-gray-500">Ignore</button>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {transactions.length === 0 && <tr><td colSpan={8} className="px-3 py-6 text-center text-gray-500">No supplier transactions.</td></tr>}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-gray-500">
              Every supplier call (price, book, ticket, cancel, refund) writes a transaction row. Reconciliation compares
              these rows against supplier invoices; a mismatch should be escalated before the settlement period closes.
            </p>
          </div>
        )}

        {tab === 'reports' && report && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <select value={reportGroup} onChange={(event) => setReportGroup(event.target.value as typeof reportGroup)}
                className="rounded-lg border border-gray-300 px-2 py-2 text-xs">
                <option value="day">By day</option>
                <option value="airline">By airline</option>
                <option value="supplier">By supplier</option>
                <option value="route">By route</option>
              </select>
              <button onClick={() => void loadReports()} className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-bold text-white">Run report</button>
              <span className="text-[11px] text-gray-500">{new Date(report.from).toLocaleDateString()} → {new Date(report.to).toLocaleDateString()}</span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[
                ['Bookings', String(report.totals.bookings)],
                ['Confirmed', String(report.totals.confirmed)],
                ['Failed', String(report.totals.failed)],
                ['Gross NGN', naira(report.totals.grossNgn)],
                ['Margin NGN', naira(report.totals.marginNgn)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-gray-200 bg-white p-3">
                  <p className="text-[11px] uppercase text-gray-500">{label}</p>
                  <p className="text-sm font-extrabold text-gray-900">{value}</p>
                </div>
              ))}
            </div>

            <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 text-[11px] uppercase text-gray-500">
                  <tr>
                    <th className="px-3 py-2">{report.groupBy}</th>
                    <th className="px-3 py-2">Bookings</th>
                    <th className="px-3 py-2">Confirmed</th>
                    <th className="px-3 py-2">Failed</th>
                    <th className="px-3 py-2">Gross</th>
                    <th className="px-3 py-2">Cost</th>
                    <th className="px-3 py-2">Margin</th>
                    <th className="px-3 py-2">Conversion</th>
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map((row) => (
                    <tr key={row.key} className="border-t border-gray-100">
                      <td className="px-3 py-2 font-semibold text-gray-900">{row.label}</td>
                      <td className="px-3 py-2">{row.bookings}</td>
                      <td className="px-3 py-2">{row.confirmed}</td>
                      <td className="px-3 py-2">{row.failed}</td>
                      <td className="px-3 py-2">{naira(row.grossNgn)}</td>
                      <td className="px-3 py-2">{naira(row.costNgn)}</td>
                      <td className="px-3 py-2">{naira(row.marginNgn)}</td>
                      <td className="px-3 py-2">{row.conversionRate}%</td>
                    </tr>
                  ))}
                  {report.rows.length === 0 && <tr><td colSpan={8} className="px-3 py-6 text-center text-gray-500">No sales in this window.</td></tr>}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-gray-500">{report.note}</p>

            <div>
              <p className="text-sm font-bold text-gray-900">Failures and payment issues</p>
              {failures?.summary.length ? (
                <div className="mt-1 flex flex-wrap gap-2">
                  {failures.summary.map((row) => (
                    <span key={row.code} className="rounded bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-700">{row.code}: {row.count}</span>
                  ))}
                </div>
              ) : <p className="text-xs text-gray-500">No failures recorded.</p>}
              <div className="mt-2 space-y-1">
                {(failures?.rows ?? []).slice(0, 12).map((row) => (
                  <p key={row.bookingRef} className="text-[11px] text-gray-600">
                    <span className="font-mono font-semibold">{row.bookingRef}</span> · {row.status} · {row.failureCode ?? '—'} · {row.failureReason ?? ''}
                  </p>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'markup' && (
          <div className="space-y-4">
            <div className="grid gap-2 rounded-xl border border-gray-200 bg-white p-3 sm:grid-cols-6">
              <label className="text-[11px] font-semibold text-gray-600">Category
                <select value={ruleDraft.category} onChange={(event) => setRuleDraft({ ...ruleDraft, category: event.target.value })}
                  className="mt-1 w-full rounded border border-gray-300 px-2 py-1 text-xs">
                  <option value="DOMESTIC">Domestic</option>
                  <option value="INTERNATIONAL">International</option>
                </select>
              </label>
              <label className="text-[11px] font-semibold text-gray-600">Markup % (customer pays)
                <input value={ruleDraft.markupPercent} onChange={(event) => setRuleDraft({ ...ruleDraft, markupPercent: event.target.value })}
                  className="mt-1 w-full rounded border border-gray-300 px-2 py-1 text-xs" />
              </label>
              <label className="text-[11px] font-semibold text-gray-600">Commission % (recorded)
                <input value={ruleDraft.commissionPercent} onChange={(event) => setRuleDraft({ ...ruleDraft, commissionPercent: event.target.value })}
                  className="mt-1 w-full rounded border border-gray-300 px-2 py-1 text-xs" />
              </label>
              <label className="text-[11px] font-semibold text-gray-600">Fixed markup
                <input value={ruleDraft.markupFixed} onChange={(event) => setRuleDraft({ ...ruleDraft, markupFixed: event.target.value })}
                  className="mt-1 w-full rounded border border-gray-300 px-2 py-1 text-xs" />
              </label>
              <label className="text-[11px] font-semibold text-gray-600">Priority
                <input value={ruleDraft.priority} onChange={(event) => setRuleDraft({ ...ruleDraft, priority: event.target.value })}
                  className="mt-1 w-full rounded border border-gray-300 px-2 py-1 text-xs" />
              </label>
              <button onClick={() => void createRule()} disabled={!isSuperAdmin}
                className="self-end rounded-lg bg-teal-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Add rule</button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 text-[11px] uppercase text-gray-500">
                  <tr>
                    <th className="px-3 py-2">Scope</th>
                    <th className="px-3 py-2">Markup %</th>
                    <th className="px-3 py-2">Commission %</th>
                    <th className="px-3 py-2">Fixed</th>
                    <th className="px-3 py-2">Priority</th>
                    <th className="px-3 py-2">Active</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {rules.map((rule) => (
                    <tr key={rule.id} className="border-t border-gray-100">
                      <td className="px-3 py-2">{[rule.category, rule.airline_code, rule.origin && `${rule.origin}→${rule.destination}`, rule.cabin].filter(Boolean).join(' · ') || 'Global'}</td>
                      <td className="px-3 py-2">{Number(rule.markup_percent)}%</td>
                      <td className="px-3 py-2">{Number(rule.commission_percent)}%</td>
                      <td className="px-3 py-2">{naira(rule.markup_fixed)}</td>
                      <td className="px-3 py-2">{rule.priority}</td>
                      <td className="px-3 py-2">
                        <button disabled={!isSuperAdmin}
                          onClick={() => void run(async () => { await adminUpdateMarkupRule(rule.id, { isActive: !rule.is_active }); await loadRules(); })}
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${rule.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'}`}>
                          {rule.is_active ? 'ACTIVE' : 'INACTIVE'}
                        </button>
                      </td>
                      <td className="px-3 py-2">
                        {isSuperAdmin && (
                          <button onClick={() => void run(async () => { await adminDeleteMarkupRule(rule.id); await loadRules(); })}
                            className="text-[10px] font-bold text-red-700">Delete</button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {rules.length === 0 && <tr><td colSpan={7} className="px-3 py-6 text-center text-gray-500">No markup rules.</td></tr>}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-gray-500">
              The most specific rule wins (supplier → airline → route → cabin → category), then the lowest priority
              number. Commission is recorded for reporting; only markup changes what the customer pays.
            </p>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

export default function AdminFlightsPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <AdminFlights />
    </ProtectedRoute>
  );
}
