'use client';

import Link from 'next/link';

export default function DeveloperPortalPage() {
  return (
    <div className="container mx-auto p-4">
      <h1 className="text-3xl font-bold mb-6">Developer Portal</h1>
      <p className="text-lg text-gray-600 mb-6">
        Welcome to the Developer Portal. Manage your API applications, view documentation,
        and monitor your usage of the WMPC Public APIs.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <Card
          title="API Documentation"
          description="Detailed reference for all available API endpoints, including authentication, scopes, and examples."
          link="/docs/api"
          linkText="View Docs →"
        />
        <Card
          title="My Applications"
          description="Register and manage your applications that consume WMPC APIs. Generate API keys and monitor usage."
          link="/developer-portal/applications"
          linkText="Manage Applications →"
        />
        <Card
          title="OAuth 2.0"
          description="Integrate your systems securely using OAuth 2.0 for user authorization and access delegation."
          link="/developer-portal/oauth"
          linkText="OAuth Guide →"
        />
        <Card
          title="Webhooks"
          description="Subscribe to real-time event notifications for orders, products, and more. Ensure your webhook endpoint is properly configured."
          link="/developer-portal/webhooks"
          linkText="Manage Webhooks →"
        />
        <Card
          title="Rate Limiting & Usage"
          description="Understand our API rate limits and monitor your application's usage to ensure smooth operation."
          link="/developer-portal/usage"
          linkText="View Usage →"
        />
        <Card
          title="API Versions"
          description="Information on current and upcoming API versions, including migration guides."
          link="/docs/api/versions"
          linkText="Versioning Info →"
        />
      </div>
    </div>
  );
}

function Card({ title, description, link, linkText }: { title: string; description: string; link: string; linkText: string }) {
  return (
    <div className="bg-white rounded-lg shadow-md p-6 flex flex-col justify-between">
      <h2 className="text-xl font-semibold mb-3">{title}</h2>
      <p className="text-gray-600 mb-4">{description}</p>
      <Link href={link} className="mt-auto text-blue-600 hover:underline font-medium">
        {linkText}
      </Link>
    </div>
  );
}
