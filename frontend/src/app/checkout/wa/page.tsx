'use client';

import { Suspense } from 'react';
import BotCheckoutResume from '@/components/checkout/BotCheckoutResume';

export default function WhatsAppCheckoutPage() {
  return (
    <Suspense fallback={<div className="text-center py-16 text-gray-500">Loading payment…</div>}>
      <BotCheckoutResume channel="wa" channelLabel="WhatsApp" />
    </Suspense>
  );
}
