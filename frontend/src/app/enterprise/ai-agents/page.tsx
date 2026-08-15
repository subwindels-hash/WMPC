'use client';

import Link from 'next/link';

export default function EnterpriseAiAgentsPage() {
  return (
    <div className="container mx-auto p-4">
      <h1 className="text-3xl font-bold mb-6">AI Commerce Agents</h1>
      <p className="text-lg text-gray-600 mb-6">
        Manage and deploy AI agents for various commerce operations. Monitor their performance,
        configure their tools and permissions, and oversee sensitive actions.
      </p>

      <div className="grid grid-cols-1 md:grid-grid-cols-2 lg:grid-cols-3 gap-6">
        <AgentCard
          title="Customer Support Agent"
          description="Automates customer inquiries, provides product information, and assists with common issues."
          link="/enterprise/ai-agents/support"
          status="ACTIVE"
        />
        <AgentCard
          title="Sales Assistant Agent"
          description="Proactively recommends products, assists with upselling/cross-selling, and guides checkout."
          link="/enterprise/ai-agents/sales"
          status="ACTIVE"
        />
        <AgentCard
          title="Inventory Management Agent"
          description="Monitors stock levels, predicts risks, and suggests restocking actions."
          link="/enterprise/ai-agents/inventory"
          status="ACTIVE"
        />
        <AgentCard
          title="Fraud Detection Agent"
          description="Analyzes transactions for suspicious patterns and flags potential fraud."
          link="/enterprise/ai-agents/fraud"
          status="BETA"
        />
        <AgentCard
          title="Marketing Automation Agent"
          description="Generates campaign ideas, personalizes outreach, and automates marketing tasks."
          link="/enterprise/ai-agents/marketing"
          status="ACTIVE"
        />
        <AgentCard
          title="Reporting & Analytics Agent"
          description="Provides insights into sales data, customer behavior, and market trends."
          link="/enterprise/ai-agents/analytics"
          status="ACTIVE"
        />
      </div>

      <div className="mt-12 pt-6 border-t">
        <h2 className="text-2xl font-bold mb-4">Manage AI Agents</h2>
        <p className="text-gray-600 mb-4">
          Here you can register new agents, configure their tools and permissions, and monitor their activity.
        </p>
        <Link href="/enterprise/ai-agents/manage" className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700">
          Go to Agent Management →
        </Link>
      </div>
    </div>
  );
}

function AgentCard({ title, description, link, status }: { title: string; description: string; link: string; status: string }) {
  const statusClasses = status === 'ACTIVE' ? 'bg-green-100 text-green-800' : status === 'BETA' ? 'bg-yellow-100 text-yellow-800' : 'bg-gray-100 text-gray-600';
  return (
    <div className="bg-white rounded-lg shadow-md p-6 flex flex-col justify-between">
      <h3 className="text-xl font-semibold mb-3">{title}</h3>
      <p className="text-gray-600 mb-4">{description}</p>
      <div className="flex justify-between items-center mt-auto">
        <Link href={link} className="text-blue-600 hover:underline font-medium">
          View Details →
        </Link>
        <span className={`px-2 py-0.5 text-xs font-semibold rounded-full ${statusClasses}`}>
          {status}
        </span>
      </div>
    </div>
  );
}
