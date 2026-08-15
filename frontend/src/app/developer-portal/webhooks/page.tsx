'use client';

import Link from 'next/link';

export default function DeveloperPortalWebhooksPage() {
  return (
    <div className="container mx-auto p-4">
      <h1 className="text-3xl font-bold mb-6">Webhook Subscriptions</h1>
      <p className="text-lg text-gray-600 mb-6">
        Manage your webhook subscriptions to receive real-time event notifications.
        Add new endpoints, select events, and view delivery logs.
      </p>

      <div className="bg-white rounded-lg shadow-md p-6">
        <h2 className="text-xl font-semibold mb-4">Your Webhook Endpoints</h2>
        <p className="text-gray-500 mb-2">
          Webhook management UI will be implemented here. You'll be able to:
        </p>
        <ul className="list-disc list-inside ml-4 mb-4 text-gray-500">
          <li>Register new webhook endpoints</li>
          <li>Select events to subscribe to</li>
          <li>View delivery logs and status</li>
          <li>Configure retry policies</li>
          <li>Manage webhook secrets</li>
        </ul>
        <Link href="/docs/api/webhooks" className="text-blue-600 hover:underline font-medium">
          Webhook Documentation →
        </Link>
      </div>
    </div>
  );
}
