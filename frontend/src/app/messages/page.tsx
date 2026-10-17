'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import ChatWindow from '@/components/chat/ChatWindow';

function MessagesContent() {
  const params = useSearchParams();
  const id = Number(params.get('recipientId'));
  const recipientId = Number.isSafeInteger(id) && id > 0 ? id : null;
  return (
    <ProtectedRoute redirectTo={`/login?redirect=${encodeURIComponent(`/messages${params.toString() ? `?${params.toString()}` : ''}`)}`}>
      <DashboardLayout>
        <div className="space-y-4">
          <h1 className="text-2xl font-bold text-gray-900">Messages</h1>
          <ChatWindow recipientId={recipientId} />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}

export default function MessagesPage() {
  return <Suspense fallback={<p role="status">Loading messages…</p>}><MessagesContent /></Suspense>;
}
