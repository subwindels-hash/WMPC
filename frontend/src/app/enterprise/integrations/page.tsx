'use client';

import Link from 'next/link';

export default function EnterpriseIntegrationsPage() {
  return (
    <div className="container mx-auto p-4">
      <h1 className="text-3xl font-bold mb-6">Third-Party Integrations</h1>
      <p className="text-lg text-gray-600 mb-6">
        Connect WMPC with essential third-party services to extend your capabilities.
        Manage configurations for payments, shipping, communications, and more.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <IntegrationCard
          title="Payment Gateways"
          description="Connect and manage your preferred payment providers."
          link="/enterprise/integrations/payments"
        />
        <IntegrationCard
          title="Shipping Providers"
          description="Integrate with shipping carriers for real-time rates and label generation."
          link="/enterprise/integrations/shipping"
        />
        <IntegrationCard
          title="Communication Services"
          description="Connect email, SMS, and messaging services for notifications and customer outreach."
          link="/enterprise/integrations/communications"
        />
        <IntegrationCard
          title="CRM Systems"
          description="Synchronize customer data with your Customer Relationship Management tools."
          link="/enterprise/integrations/crm"
        />
        <IntegrationCard
          title="ERP Systems"
          description="Integrate with your Enterprise Resource Planning system for seamless data flow."
          link="/enterprise/integrations/erp"
        />
        <IntegrationCard
          title="Analytics Platforms"
          description="Connect to external analytics tools for deeper insights into your commerce data."
          link="/enterprise/integrations/analytics"
        />
      </div>
    </div>
  );
}

function IntegrationCard({ title, description, link }: { title: string; description: string; link: string }) {
  return (
    <div className="bg-white rounded-lg shadow-md p-6">
      <h3 className="text-xl font-semibold mb-3">{title}</h3>
      <p className="text-gray-600 mb-4">{description}</p>
      <Link href={link} className="text-blue-600 hover:underline font-medium">
        Configure →
      </Link>
    </div>
  );
}
