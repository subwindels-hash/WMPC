'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Alert from '@/components/ui/Alert';
import api from '@/lib/api';

interface Step { id: string; label: string; complete: boolean; href: string }
interface OnboardingState {
  status: 'IN_PROGRESS' | 'COMPLETED';
  current_step: string;
  completed_steps: string[];
  progress_pct: number;
  steps: Step[];
}

function VendorOnboarding() {
  const [state, setState] = useState<OnboardingState | null>(null);
  const [storeName, setStoreName] = useState('');
  const [payment, setPayment] = useState({ legalBusinessName: '', bankName: '', bankAccountIdentifier: '', accountHolderName: '' });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const response = await api.get('/creator/onboarding');
      setState(response.data.data);
    } catch (e: any) {
      setError(e?.response?.data?.error?.message || 'Could not load onboarding');
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function saveStore(e: FormEvent) {
    e.preventDefault(); setBusy('store'); setError('');
    try {
      await api.put('/store/settings', { category: 'GENERAL', value: { store_name: storeName } });
      await load();
    } catch (err: any) { setError(err?.response?.data?.error?.message || 'Could not save store'); }
    finally { setBusy(null); }
  }

  async function savePayment(e: FormEvent) {
    e.preventDefault(); setBusy('payment'); setError('');
    try {
      const response = await api.put('/creator/onboarding/payment', payment);
      setState(response.data.data);
      setPayment({ legalBusinessName: '', bankName: '', bankAccountIdentifier: '', accountHolderName: '' });
    } catch (err: any) { setError(err?.response?.data?.error?.message || 'Could not save settlement account'); }
    finally { setBusy(null); }
  }

  const done = (id: string) => state?.steps.find((step) => step.id === id)?.complete ?? false;
  return (
    <div className="space-y-6" data-testid="vendor-onboarding">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary-600">Seller launch path</p>
          <h1 className="mt-1 text-3xl font-bold text-gray-900">Open your store</h1>
          <p className="mt-2 text-sm text-gray-500">Complete verified business setup, then publish your first product.</p>
        </div>
        {state?.status === 'COMPLETED' && <Link href="/dashboard/vendor" className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white">Go to dashboard</Link>}
      </div>

      {error && <Alert variant="error" onClose={() => setError('')}>{error}</Alert>}
      <Card>
        <div className="flex items-center justify-between gap-4">
          <div><p className="text-sm font-semibold">Launch progress</p><p className="text-xs text-gray-500">Based on saved records—not self-reported checkboxes.</p></div>
          <strong className="text-xl">{state?.progress_pct ?? 0}%</strong>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-gray-100"><div className="h-full bg-primary-600 transition-all" style={{ width: `${state?.progress_pct ?? 0}%` }} /></div>
        <ol className="mt-5 grid gap-3 sm:grid-cols-5">
          {(state?.steps ?? []).map((step, index) => <li key={step.id} className={`rounded-lg border p-3 text-sm ${step.complete ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : state?.current_step === step.id ? 'border-slate-400 bg-[#E5E7EB]' : 'border-gray-200 text-gray-500'}`}><span className="font-semibold">{step.complete ? '✓' : index + 1}. {step.label}</span></li>)}
        </ol>
      </Card>

      <section id="profile"><Card title="1. Business profile"><p className="text-sm text-gray-600">{done('profile') ? 'Your business identity is ready.' : 'Add your business name and what you sell.'}</p><Link href="/profile" className="mt-3 inline-block text-sm font-semibold text-primary-600">Review profile →</Link></Card></section>

      <section id="store"><Card title="2. Store identity">
        {done('store') ? <p className="text-sm text-emerald-700">✓ Store identity saved.</p> : <form onSubmit={saveStore} className="flex max-w-xl flex-col gap-3 sm:flex-row sm:items-end"><Input id="onboarding-store-name" label="Public store name" value={storeName} onChange={(e) => setStoreName(e.target.value)} required minLength={2} /><Button type="submit" isLoading={busy === 'store'}>Save store</Button></form>}
      </Card></section>

      <section id="payment"><Card title="3. Settlement account">
        {done('payment') ? <p className="text-sm text-emerald-700">✓ Settlement details submitted for verification. Full account identifiers are never returned here.</p> : <form onSubmit={savePayment} className="grid max-w-2xl gap-3 sm:grid-cols-2">
          <Input id="legal-business-name" label="Legal business name" value={payment.legalBusinessName} onChange={(e) => setPayment({ ...payment, legalBusinessName: e.target.value })} required />
          <Input id="account-holder-name" label="Account holder" value={payment.accountHolderName} onChange={(e) => setPayment({ ...payment, accountHolderName: e.target.value })} required />
          <Input id="bank-name" label="Bank name" value={payment.bankName} onChange={(e) => setPayment({ ...payment, bankName: e.target.value })} required />
          <Input id="account-identifier" label="Account number / provider token" value={payment.bankAccountIdentifier} onChange={(e) => setPayment({ ...payment, bankAccountIdentifier: e.target.value })} required minLength={6} />
          <div className="sm:col-span-2"><Button type="submit" isLoading={busy === 'payment'}>Submit settlement details</Button></div>
        </form>}
      </Card></section>

      {state?.steps.some((step) => step.id === 'licensing') && (
        <section id="licensing"><Card title="4. Publish a license plan">
          <p className="text-sm text-gray-600">{done('licensing') ? '✓ Every managed-licensing digital product has a published plan.' : 'Managed-licensing products need a published plan before seller setup is complete.'}</p>
          <Link href="/vendor/products/licensing" className="mt-3 inline-block text-sm font-semibold text-primary-600">Review product license plans →</Link>
        </Card></section>
      )}

      <section id="product"><Card title={`${state?.steps.some((step) => step.id === 'licensing') ? '5' : '4'}. Create your first product`}><p className="text-sm text-gray-600">{done('product') ? '✓ Your catalog has its first product.' : 'Choose the correct product type, save a draft, or publish when ready.'}</p><Link href="/vendor/products/new?onboarding=1" className="mt-3 inline-block rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white">{done('product') ? 'Add another product' : 'Create first product'} →</Link></Card></section>
    </div>
  );
}

export default function VendorOnboardingPage() {
  return <ProtectedRoute allowedRoles={['VENDOR']}><DashboardLayout><VendorOnboarding /></DashboardLayout></ProtectedRoute>;
}
