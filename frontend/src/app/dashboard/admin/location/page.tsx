'use client';

import { useState } from 'react';

export default function AdminLocationManagement() {
  const [countries, setCountries] = useState([
    { id: 156, name: 'Nigeria', active: true },
    { id: 81, name: 'Ghana', active: true },
    { id: 231, name: 'United States', active: true },
  ]);

  const toggleCountry = (id: number) => {
    setCountries(prev =>
      prev.map(c =>
        c.id === id ? { ...c, active: !c.active } : c
      )
    );
  };

  return (
    <div className="max-w-6xl mx-auto p-6">
      <h1 className="text-2xl font-semibold mb-6">Location Management</h1>

      <div className="bg-white rounded-lg border p-6">
        <h2 className="font-medium mb-4">Country Management</h2>
        
        <table className="w-full">
          <thead>
            <tr className="border-b">
              <th className="text-left py-2">Country</th>
              <th className="text-left py-2">Status</th>
              <th className="text-right py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {countries.map(country => (
              <tr key={country.id} className="border-b">
                <td className="py-3">{country.name}</td>
                <td>
                  <span className={`px-2 py-0.5 text-xs rounded ${country.active ? 'bg-green-100 text-green-700' : 'bg-gray-100'}`}>
                    {country.active ? 'Active' : 'Disabled'}
                  </span>
                </td>
                <td className="text-right">
                  <button
                    onClick={() => toggleCountry(country.id)}
                    className="text-sm text-blue-600 hover:underline"
                  >
                    {country.active ? 'Disable' : 'Enable'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-8 text-sm text-gray-500">
        Note: Full searchable cascading dropdowns, bulk operations, and analytics dashboard coming in next iteration.
      </div>
    </div>
  );
}
