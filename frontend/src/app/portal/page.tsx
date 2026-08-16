'use client';

import Link from 'next/link';
import { ROLE_LABELS } from '@/lib/constants';

const PORTALS = [
  { role: 'CUSTOMER', href: '/customer/login', icon: '🛍️', color: 'from-green-500 to-emerald-600' },
  { role: 'VENDOR', href: '/vendor/login', icon: '🏪', color: 'from-blue-500 to-indigo-600' },
  { role: 'ADMIN', href: '/admin/login', icon: '⚙️', color: 'from-purple-500 to-violet-600' },
  { role: 'SUPER_ADMIN', href: '/super-admin/login', icon: '🔐', color: 'from-red-500 to-rose-600' },
  { role: 'CONTROL_ADMIN', href: '/control-admin/login', icon: '🛡️', color: 'from-orange-500 to-amber-600' },
  { role: 'DELIVERY', href: '/delivery/login', icon: '🚚', color: 'from-cyan-500 to-teal-600' },
];

export default function PortalPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-4xl">
        <div className="text-center mb-12">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-white/10 backdrop-blur rounded-2xl mb-6">
            <span className="text-white font-bold text-2xl">W</span>
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">
            WINDELS MarketPlace Community
          </h1>
          <p className="text-gray-400 text-lg">
            Choose your portal to sign in
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {PORTALS.map((portal) => (
            <Link
              key={portal.role}
              href={portal.href}
              className={`group relative overflow-hidden rounded-xl bg-gradient-to-br ${portal.color} p-[1px] transition-all duration-200 hover:scale-[1.02] hover:shadow-lg hover:shadow-${portal.color.split(' ')[0].replace('from-', '')}/20`}
            >
              <div className="relative h-full bg-gray-900/90 backdrop-blur rounded-xl p-6 transition-all duration-200 group-hover:bg-gray-900/70">
                <div className="text-3xl mb-3">{portal.icon}</div>
                <h3 className="text-lg font-semibold text-white mb-1">
                  {ROLE_LABELS[portal.role]}
                </h3>
                <p className="text-sm text-gray-400">
                  {portal.role === 'CUSTOMER' && 'Shop, browse and manage your orders'}
                  {portal.role === 'VENDOR' && 'Manage your store, products and sales'}
                  {portal.role === 'ADMIN' && 'Operational management and moderation'}
                  {portal.role === 'SUPER_ADMIN' && 'Full platform governance and control'}
                  {portal.role === 'CONTROL_ADMIN' && 'Permission-limited administrative access'}
                  {portal.role === 'DELIVERY' && 'Manage deliveries and earnings'}
                </p>
              </div>
            </Link>
          ))}
        </div>

        <div className="text-center mt-8">
          <p className="text-gray-500 text-sm">
            New customer?{' '}
            <Link href="/customer/register" className="text-primary-400 hover:text-primary-300 font-medium">
              Create an account
            </Link>
          </p>
          <p className="text-gray-500 text-sm mt-1">
            New vendor?{' '}
            <Link href="/vendor/register" className="text-primary-400 hover:text-primary-300 font-medium">
              Register your business
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}