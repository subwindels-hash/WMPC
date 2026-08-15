'use client';

import Link from 'next/link';

export default function EnterpriseGlobalCommercePage() {
  return (
    <div className="container mx-auto p-4">
      <h1 className="text-3xl font-bold mb-6">Global Commerce & Multi-Currency</h1>
      <p className="text-lg text-gray-600 mb-6">
        Configure settings for international expansion, including multi-currency support,
        regional pricing, localization, and country-specific commerce rules.
      </p>

      <div className="bg-white rounded-lg shadow-md p-6 mb-6">
        <h2 className="text-xl font-semibold mb-4">Internationalization Settings</h2>
        <p className="text-gray-600 mb-2">
          Manage supported countries, currencies, and exchange rates. Define regional pricing
          strategies and localization options.
        </p>
        <Link href="/enterprise/global-commerce/settings" className="text-blue-600 hover:underline font-medium">
          Configure Settings →
        </Link>
      </div>

      <div className="bg-white rounded-lg shadow-md p-6 mb-6">
        <h2 className="text-xl font-semibold mb-4">Tax Configuration</h2>
        <p className="text-gray-600 mb-2">
          Set up country-specific tax rules, rates, and calculations to ensure compliance
          with international regulations.
        </p>
        <Link href="/enterprise/global-commerce/taxes" className="text-blue-600 hover:underline font-medium">
          Manage Tax Rules →
        </Link>
      </div>

      <div className="bg-white rounded-lg shadow-md p-6">
        <h2 className="text-xl font-semibold mb-4">Payment Providers</h2>
        <p className="text-gray-600 mb-2">
          Configure and manage regional payment providers to support transactions in multiple currencies
          and markets.
        </p>
        <Link href="/enterprise/global-commerce/payments" className="text-blue-600 hover:underline font-medium">
          Configure Payment Providers →
        </Link>
      </div>
    </div>
  );
}
