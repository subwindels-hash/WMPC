'use client';

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import ChatWindow from '@/components/chat/ChatWindow';

export default function MessagesPage() {
  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="space-y-4">
          <h1 className="text-2xl font-bold text-gray-900">Messages</h1>
          <ChatWindow />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
