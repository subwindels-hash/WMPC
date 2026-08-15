'use client';

import Link from 'next/link';

export default function EnterprisePlatformPage() {
  return (
    <div className="container mx-auto p-4">
      <h1 className="text-3xl font-bold mb-6">Enterprise Platform</h1>
      <p className="text-lg text-gray-600 mb-6">
        Explore and manage enterprise-level features for scaling your business.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <Card
          title="Organizations"
          description="Manage your company structure: organizations, branches, departments, and user permissions."
          link="/enterprise/organizations"
          linkText="Manage Organizations →"
        />
        <Card
          title="Integrations"
          description="Connect WMPC with your essential third-party services like ERP, CRM, and shipping providers."
          link="/enterprise/integrations"
          linkText="Manage Integrations →"
        />
        <Card
          title="AI Agents"
          description="Discover, manage, and deploy AI agents for commerce tasks. Monitor their performance and configure tools."
          link="/enterprise/ai-agents"
          linkText="Manage AI Agents →"
        />
        <Card
          title="Global Commerce"
          description="Configure multi-currency support, regional pricing, localization, and international tax rules."
          link="/enterprise/global-commerce"
          linkText="Configure Global Settings →"
        />
        <Card
          title="Fraud & Risk Engine"
          description="Manage fraud detection rules, risk scoring, and trust policies to protect your marketplace."
          link="/enterprise/risk-engine"
          linkText="Manage Risk Rules →"
        />
        <Card
          title="Business Intelligence"
          description="Access comprehensive dashboards and reports for platform administrators and vendors."
          link="/enterprise/bi/dashboard"
          linkText="View BI Dashboard →"
        />
        <Card
          title="Certification & DR"
          description="Oversee platform certification, load testing, security validation, and disaster recovery procedures."
          link="/enterprise/certification/status"
          linkText="Certification Status →"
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
