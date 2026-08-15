'use client';

import Link from 'next/link';

export default function DeveloperPortalAPIDocsPage() {
  return (
    <div className="container mx-auto p-4">
      <h1 className="text-3xl font-bold mb-6">API Documentation</h1>
      <p className="text-lg text-gray-600 mb-6">
        Welcome to the WMPC Public API documentation. Here you'll find detailed
        information on all available endpoints, authentication methods, and usage guidelines.
      </p>

      <div className="bg-white rounded-lg shadow-md p-6 mb-6">
        <h2 className="text-xl font-semibold mb-4">Getting Started</h2>
        <p className="text-gray-600 mb-2">
          To get started, you'll need to register an application in the Developer Portal
          to obtain your API credentials (Client ID and Client Secret).
        </p>
        <p className="text-gray-600 mb-2">
          We primarily use OAuth 2.0 for authentication and authorization. Ensure your application
          implements the correct flow to obtain access tokens.
        </p>
        <Link href="/developer-portal/applications" className="text-blue-600 hover:underline font-medium">
          Register an Application →
        </Link>
      </div>

      <div className="bg-white rounded-lg shadow-md p-6 mb-6">
        <h2 className="text-xl font-semibold mb-4">API Versions</h2>
        <p className="text-gray-600 mb-2">
          We currently support API v1. Information about upcoming versions and deprecation schedules
          can be found in our versioning guide.
        </p>
        <Link href="/docs/api/versions" className="text-blue-600 hover:underline font-medium">
          API Versioning Details →
        </Link>
      </div>

      <div className="bg-white rounded-lg shadow-md p-6 mb-6">
        <h2 className="text-xl font-semibold mb-4">Core Concepts</h2>
        <p className="text-gray-600 mb-2">
          Understand key concepts such as Authentication, Scopes, Rate Limiting, and Error Handling
          to effectively use our APIs.
        </p>
        <ul className="list-disc list-inside text-gray-600">
          <li><strong>Authentication:</strong> Using API Keys or OAuth 2.0 Bearer Tokens.</li>
          <li><strong>Scopes:</strong> Define granular permissions for API access.</li>
          <li><strong>Rate Limiting:</strong> Understand request limits to avoid throttling.</li>
          <li><strong>Error Handling:</strong> Standardized error responses for easier debugging.</li>
        </ul>
        <Link href="/docs/api/concepts" className="text-blue-600 hover:underline font-medium">
          Core API Concepts →
        </Link>
      </div>

      <div className="bg-white rounded-lg shadow-md p-6">
        <h2 className="text-xl font-semibold mb-4">API Reference</h2>
        <p className="text-gray-600 mb-2">
          Browse the detailed reference for all available API endpoints, grouped by resource.
        </p>
        <Link href="/docs/api/reference" className="text-blue-600 hover:underline font-medium">
          Browse API Reference →
        </Link>
      </div>
    </div>
  );
}
