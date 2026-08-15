'use client';

import { Suspense } from 'react';
import BotCheckoutResume from '@/components/checkout/BotCheckoutResume';

export default function TelegramCheckoutPage() {
  return (
    <Suspense fallback={<div className="text-center py-16 text-gray-500">Loading payment…</div>}>
      <BotCheckoutResume channel="tg" channelLabel="Telegram" />
    </Suspense>
  );
}
