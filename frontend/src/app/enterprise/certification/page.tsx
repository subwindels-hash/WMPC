'use client';

import Link from 'next/link';

export default function PlatformCertificationPage() {
  return (
    <div className="container mx-auto p-4">
      <h1 className="text-3xl font-bold mb-6">Platform Certification & Disaster Recovery</h1>
      <p className="text-lg text-gray-600 mb-6">
        Oversee the platform's compliance with critical standards. Manage testing procedures,
        review results, and ensure readiness for production and disaster scenarios.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <SectionCard
          title="Certification Checklist"
          description="Track progress across various testing areas including security, performance, and API compliance."
          link="/enterprise/certification/checklist"
          linkText="View Checklist →"
        />
        <SectionCard
          title="Test Execution"
          description="Initiate and monitor automated tests for different platform modules and integration points."
          link="/enterprise/certification/tests"
          linkText="Run Tests →"
        />
        <SectionCard
          title="Disaster Recovery"
          description="Review DR procedures, RPO/RTO objectives, and monitor the status of failover tests."
          link="/enterprise/certification/dr-status"
          linkText="DR Status →"
        />
        <SectionCard
          title="Production Readiness"
          description="Access the final checklist for go-live approval, ensuring all criteria are met."
          link="/enterprise/certification/readiness"
          linkText="Production Readiness →"
        />
      </div>
    </div>
  );
}

function SectionCard({ title, description, link, linkText }: { title: string; description: string; link: string; linkText: string }) {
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
