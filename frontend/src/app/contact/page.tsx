'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';

// Customer Marketplace Experience §36 — Contact WMPC.
// Submits into the existing support system; the API returns the ticket
// reference the customer can quote back to us.

const CATEGORIES = [
  { value: 'GENERAL', label: 'General enquiry' },
  { value: 'ORDER', label: 'An order' },
  { value: 'PAYMENT', label: 'Payment, wallet or gift card' },
  { value: 'VENDOR', label: 'A vendor' },
  { value: 'TECHNICAL', label: 'Something is broken' },
  { value: 'OTHER', label: 'Other' },
];

export default function ContactPage() {
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    category: 'GENERAL',
    orderNumber: '',
    message: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reference, setReference] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const payload: Record<string, unknown> = {
        name: form.name,
        email: form.email,
        category: form.category,
        message: form.message,
      };
      if (form.phone) payload.phone = form.phone;
      if (form.orderNumber) payload.orderNumber = form.orderNumber;
      const response = await api.post('/contact', payload);
      setReference(response.data.data?.reference ?? '');
      setForm({ name: '', email: '', phone: '', category: 'GENERAL', orderNumber: '', message: '' });
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'We could not send your message. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (reference) {
    return (
      <main className="mx-auto max-w-2xl px-6 py-16" data-testid="contact-confirmation">
        <div className="rounded-xl border border-green-200 bg-green-50 p-6">
          <h1 className="text-2xl font-bold text-green-900">Message received</h1>
          <p className="mt-2 text-green-800">
            Your reference number is <strong data-testid="contact-reference">{reference}</strong>. Keep it —
            quoting it gets you straight to the right person.
          </p>
          <p className="mt-2 text-sm text-green-700">
            We have emailed a confirmation and notified our support team. You will hear from us shortly.
          </p>
          <div className="mt-5 flex gap-3">
            <Link href="/" className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white">
              Back to WMPC
            </Link>
            <button type="button" onClick={() => setReference('')} className="rounded-lg border px-4 py-2 text-sm font-medium">
              Send another message
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl space-y-6 px-6 py-12" data-testid="contact-wmpc">
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-primary-600">Contact WMPC</p>
        <h1 className="mt-1 text-3xl font-bold">How can we help?</h1>
        <p className="mt-2 text-sm text-gray-600">
          Send us a message and we will reply by email. If it is about an order, include the order
          number so we can look it up straight away.
        </p>
      </header>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={submit} className="grid gap-4 rounded-xl border bg-white p-6">
        <Input
          id="contact-name"
          label="Full name"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          required
          maxLength={120}
        />
        <Input
          id="contact-email"
          type="email"
          label="Email address"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          required
        />
        <Input
          id="contact-phone"
          label="Phone number (optional)"
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
        />
        <label className="text-sm font-medium">
          What is this about?
          <select
            aria-label="What is this about?"
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className="mt-1 block w-full rounded-lg border px-3 py-2"
          >
            {CATEGORIES.map((category) => (
              <option key={category.value} value={category.value}>
                {category.label}
              </option>
            ))}
          </select>
        </label>
        {form.category === 'ORDER' && (
          <Input
            id="contact-order"
            label="Order number"
            value={form.orderNumber}
            onChange={(e) => setForm({ ...form, orderNumber: e.target.value })}
          />
        )}
        <label className="text-sm font-medium">
          Message
          <textarea
            aria-label="Message"
            value={form.message}
            onChange={(e) => setForm({ ...form, message: e.target.value })}
            required
            minLength={10}
            maxLength={5000}
            rows={6}
            className="mt-1 block w-full rounded-lg border px-3 py-2"
          />
          <span className="mt-1 block text-xs text-gray-400">{form.message.length}/5000</span>
        </label>
        <div>
          <Button type="submit" isLoading={busy}>
            Send message
          </Button>
        </div>
      </form>
    </main>
  );
}
