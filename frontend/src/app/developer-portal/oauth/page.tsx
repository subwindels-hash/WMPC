'use client';

import Link from 'next/link';

export default function DeveloperPortalOAuthPage() {
  return (
    <div className="container mx-auto p-4">
      <h1 className="text-3xl font-bold mb-6">OAuth 2.0 Integration</h1>
      <p className="text-lg text-gray-600 mb-6">
        Integrate your applications securely using OAuth 2.0 for user authorization and access delegation.
        This guide outlines the flows and endpoints for implementing OAuth with WMPC.
      </p>

      <div className="bg-white rounded-lg shadow-md p-6 mb-6">
        <h2 className="text-xl font-semibold mb-4">Authorization Code Grant Flow</h2>
        <p className="text-gray-600 mb-2">
          We support the Authorization Code Grant flow, suitable for server-side applications.
          Follow these steps to allow users to grant your application access to their WMPC data:
        </p>
        <ol className="list-decimal list-inside ml-4 mb-4 text-gray-600">
          <li><strong>User Authorization Request:</strong> Redirect the user to our authorization server. with your <code>client_id</code>, <code>redirect_uri</code>, requested <code>scopes</code>, and a <code>state</code> parameter.</li>
          <li><strong>User Grants Access:</strong> The user reviews the requested permissions and authorizes your application.</li>
          <li><strong>Authorization Code:</strong> The user is redirected back to your <code>redirect_uri</code> with an authorization code.</li>
          <li><strong>Token Exchange:</strong> Your server exchanges the authorization code for an <code>access_token</code> and <code>refresh_token</code>.</li>
          <li><strong>API Access:</strong> Use the <code>access_token</code> in the `Authorization: Bearer <token>` header for API requests.</li>
          <li><strong>Token Refresh:</strong> Use the <code>refresh_token</code> to obtain new access tokens when they expire.</li>
        </ol>

        <h3 className="text-lg font-semibold mb-2">Endpoints:</h3>
        <ul className="list-disc list-inside ml-4 mb-4 text-gray-600">
          <li><strong>Authorization Endpoint:</strong> <code>POST /api/v1/oauth/authorize</code></li>
          <li><strong>Token Endpoint:</strong> <code>POST /api/v1/oauth/token</code></li>
        </ul>

        <Link href="/docs/api/oauth" className="text-blue-600 hover:underline font-medium">
          Read the full OAuth 2.0 documentation →
        </Link>
      </div>

      <div className="bg-white rounded-lg shadow-md p-6">
        <h2 className="text-xl font-semibold mb-4">Scopes</h2>
        <p className="text-gray-600 mb-2">
          Scopes define the specific permissions your application requests. Ensure you only request
          the necessary scopes for your application's functionality.
        </p>
        <Link href="/docs/api/scopes" className="text-blue-600 hover:underline font-medium">
          View available scopes →
        </Link>
      </div>
    </div>
  );
}
