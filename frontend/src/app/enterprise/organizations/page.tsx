'use client';

import Link from 'next/link';

export default function EnterpriseOrganizationsPage() {
  return (
    <div className="container mx-auto p-4">
      <h1 className="text-3xl font-bold mb-6">Organization Management</h1>
      <p className="text-lg text-gray-600 mb-6">
        Manage your enterprise structure, including organizations, branches, departments, and user permissions.
      </p>

      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-semibold">Organizations</h2>
        <Link href="/enterprise/organizations/new" className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700">
          + New Organization
        </Link>
      </div>

      {/* Placeholder for organization list */}
      <div className="bg-white rounded-lg shadow-md p-6">
        <p className="text-gray-500">Organization list will be displayed here.</p>
        {/* Example of a table structure:
        <table className="min-w-full divide-y divide-gray-200">
          <thead>...</thead>
          <tbody>...</tbody>
        </table>
        */}
      </div>
    </div>
  );
}
