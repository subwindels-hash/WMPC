'use client';

import Script from 'next/script';
import { useEffect, useState } from 'react';

declare global {
  interface Window {
    Blockonomics?: {
      checkout: (options: {
        msg_area: string;
        intent_id: string;
        onPaymentDetected?: () => void;
      }) => void;
    };
  }
}

export default function BlockonomicsCheckoutPage() {
  const [intentId, setIntentId] = useState('');
  const [scriptLoaded, setScriptLoaded] = useState(false);
  const [message, setMessage] = useState('Preparing your Bitcoin checkout…');
  const [error, setError] = useState('');

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('intentId') ?? '';
    if (!/^pi_[A-Za-z0-9_-]{8,100}$/.test(id)) {
      setError('This payment link is invalid. Return to checkout and try again.');
      setMessage('');
      return;
    }
    setIntentId(id);
  }, []);

  useEffect(() => {
    if (!scriptLoaded || !intentId || !window.Blockonomics) return;
    try {
      window.Blockonomics.checkout({
        msg_area: 'blockonomics-payment-area',
        intent_id: intentId,
        onPaymentDetected: () => setMessage('Payment detected. Waiting for blockchain confirmation…'),
      });
      setMessage('');
    } catch {
      setError('The Bitcoin payment window could not be opened. Return to checkout and try again.');
    }
  }, [intentId, scriptLoaded]);

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12 text-slate-900">
      <Script
        src="https://www.blockonomics.co/js/checkout.js"
        strategy="afterInteractive"
        onLoad={() => setScriptLoaded(true)}
        onError={() => setError('Bitcoin checkout is temporarily unavailable. Return to checkout and try again.')}
      />
      <section className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-wide text-amber-700">Bitcoin payment</p>
        <h1 className="mt-2 text-2xl font-bold">Complete your payment</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Follow the instructions below. Your order will update after the payment is confirmed on the Bitcoin network.
        </p>
        {message && <p className="mt-5 rounded-lg bg-amber-50 p-3 text-sm text-amber-900" role="status">{message}</p>}
        {error && <p className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
        <div id="blockonomics-payment-area" className="mt-6 min-h-24" />
      </section>
    </main>
  );
}
