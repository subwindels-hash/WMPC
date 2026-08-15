'use client';

import Link from 'next/link';

export default function DeveloperPortalUsagePage() {
  return (
    <div className="container mx-auto p-4">
      <h1 className="text-3xl font-bold mb-6">API Usage & Rate Limiting</h1>
      <p className="text-lg text-gray-600 mb-6">
        Understand how to monitor your API usage and adhere to our rate limits.
        Proper management ensures reliable access for all developers.
      </p>

      <div className="bg-white rounded-lg shadow-md p-6 mb-6">
        <h2 className="text-xl font-semibold mb-4">Rate Limiting Policy</h2>
        <p className="text-gray-600 mb-2">
          To ensure platform stability and fair usage, WMPC enforces rate limits on API access.
          The standard limit is **60 requests per minute per API key**.
        </p>
        <p className="text-gray-600 mb-2">
          Exceeding this limit will result in temporary throttling (HTTP 429 Too Many Requests).
          Rate limit status (remaining requests, reset time) is provided in the response headers.
        </p>
        <Link href="/docs/api/rate-limits" className="text-blue-600 hover:underline font-medium">
          View detailed rate limiting policies →
        </Link>
      </div>

      <div className="bg-white rounded-lg shadow-md p-6 mb-6">
        <h2 className="text-xl font-semibold mb-4">Monitoring Your Usage</h2>
        <p className="text-gray-600 mb-2">
          You can monitor your application's API usage directly from your developer dashboard.
          Track request counts, error rates, and identify potential bottlenecks.
        </p>
        <Link href="/developer-portal/usage/dashboard" className="text-blue-600 hover:underline font-medium">
          Go to Usage Dashboard →
        </Link>
      </div>

      <div className="bg-white rounded-lg shadow-md p-6">
        <h2 className="text-xl font-semibold mb-4">Best Practices</h2>
        <ul className="list-disc list-inside text-gray-600">
          <li>Implement exponential backoff for retries when encountering rate limits.</li>
          <li>Cache responses where appropriate to reduce unnecessary calls.</li>
          <li>Request only the scopes necessary for your application's functionality.</li>
          <li>Monitor your usage regularly and adjust your application logic if needed.</li>
        </ul>
      </div>
    </div>
  );
}
