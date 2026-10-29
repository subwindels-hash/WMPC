'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { findService } from '@/components/digital-services/catalog';

export default function ServiceDetail() {
  const params = useParams<{ service: string }>();
  const service = findService(params.service);
  return <ProtectedRoute allowedRoles={['CUSTOMER', 'VENDOR', 'DELIVERY']}><DashboardLayout><div className="mx-auto max-w-3xl space-y-5">
    <Link href="/dashboard/digital-services" className="text-sm font-semibold text-orange-800">← Digital Services</Link>
    {service ? <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8"><span className="text-3xl" aria-hidden="true">{service[2]}</span><h1 className="mt-3 text-3xl font-bold">{service[1]}</h1><p className="mt-3 text-slate-600">{service[3]}</p><div className="mt-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-900"><strong>Unavailable for purchase.</strong> Provider access, pricing and the end-to-end workflow have not yet been verified for this hub. No payment will be taken here.</div><h2 className="mt-6 font-bold">Pricing and availability</h2><p className="mt-2 text-sm text-slate-600">Live prices and coverage will be shown when a verified provider is available.</p><Link href="/dashboard/digital-services/usage" className="mt-6 inline-block font-semibold text-orange-800">View service transaction history →</Link></section> : <p>Service not found.</p>}
  </div></DashboardLayout></ProtectedRoute>;
}
