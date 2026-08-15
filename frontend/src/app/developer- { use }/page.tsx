'use client';

import { useState } from 'react';
import Link from 'next/link';

export default function DeveloperPortalApplicationsPage() {
  const [apps, setApps] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useState(() => {
    // Fetch applications list
    const loadApps = async () => {
      try {
        // Placeholder fetch - replace with actual API call
        // const res = await api.get('/developer-portal/apps');
        // setApps(res.data.data.items);
        setApps([
          { id: 1, name: 'My First App', clientId: 'wmpc_app_abc123...', status: 'ACTIVE', createdAt: '2026-08-10T10:00:00Z' },
          { id: 2, name: 'Order Sync Service', clientId: 'wmpc_app_def456...', status: 'PENDING', createdAt: '2026-08-12T14:30:00Z' },
        ]);
      } catch (err) {
        setError('Failed to load applications.');
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    loadApps();
  }, []);

  return (
    <div className="container mx-auto p-4">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold">My Applications</h1>
        <Link href="/developer-portal/applications/new" className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700">
          + Register New Application
        </Link>
      </div>

      {error && <div className="text-red-500 mb-4">{error}</div>}
      {loading && <div className="text-center py-8">Loading applications...</div>}

      {!loading && !error && apps.length === 0 && (
        <div className="text-center py-8 text-gray-500">
          You haven't registered any applications yet. Click the button above to get started.
        </div>
      )}

      {!loading && !error && apps.length > 0 && (
        <div className="bg-white rounded-lg shadow-md overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Application Name</th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Client ID</th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Created</th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {apps.map((app) => (
                <tr key={app.id}>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{app.name}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{app.clientId}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${app.status === 'ACTIVE' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'}`}>
                      {app.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{new Date(app.createdAt).toLocaleDateString()}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    <Link href={`/developer-portal/applications/${app.id}/edit`} className="text-blue-600 hover:text-blue-800 mr-3">Edit</Link>
                    <Link href={`/developer-portal/applications/${app.id}/keys`} className="text-blue-600 hover:text-blue-800 mr-3">Keys</Link>
                    <Link href={`/developer-portal/applications/${app.id}/webhooks`} className="text-blue-600 hover:text-blue-800">Webhooks</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
