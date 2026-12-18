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
import PreviousPayoutAccountVerification, { type PreviousPayoutAccountGrant } from '@/components/payout/PreviousPayoutAccountVerification';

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
  const [payment, setPayment] = useState({ legalBusinessName: '', bankName: '', bankCode: '', bankAccountIdentifier: '', accountHolderName: '', gateway: 'PAYSTACK' as 'PAYSTACK' | 'FLUTTERWAVE' });
  const [previousGrant, setPreviousGrant] = useState<PreviousPayoutAccountGrant | null>(null);
  const [previousVerificationRequired, setPreviousVerificationRequired] = useState<boolean | null>(null);
  const [previousGrantResetKey, setPreviousGrantResetKey] = useState(0);
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [success, setSuccess] = useState('');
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

  function resetPreviousGrant() {
    setPreviousGrant(null);
    setPreviousVerificationRequired(null);
    setPreviousGrantResetKey((key) => key + 1);
  }

  async function saveStore(e: FormEvent) {
    e.preventDefault(); setBusy('store'); setError('');
    try {
      await api.put('/store/settings', { category: 'GENERAL', value: { store_name: storeName } });
      await load();
    } catch (err: any) { setError(err?.response?.data?.error?.message || 'Could not save store'); }
    finally { setBusy(null); }
  }

  async function savePayment(e: FormEvent) {
    e.preventDefault(); setError(''); setSuccess('');
    if (previousVerificationRequired === null) {
      setError('Previous payout account verification is still loading. Please try again.');
      return;
    }
    if (previousVerificationRequired === true && !previousGrant?.token) {
      setError('Verify your previous bank account before requesting a change');
      return;
    }
    setBusy('payment');
    const isChange = previousVerificationRequired === true;
    try {
      const response = await api.put('/creator/onboarding/payment', {
        ...payment,
        ...(previousGrant?.token ? {
          previousAccountVerificationToken: previousGrant.token,
          stepUpToken: previousGrant.stepUpToken,
        } : {}),
      });
      setState(response.data.data);
      setPayment({ legalBusinessName: '', bankName: '', bankCode: '', bankAccountIdentifier: '', accountHolderName: '', gateway: 'PAYSTACK' });
      resetPreviousGrant();
      setShowPaymentForm(false);
      setSuccess(isChange
        ? 'Your bank account change request has been submitted successfully. Your new payout account will become active after security review.'
        : 'Settlement details submitted for verification. Full account identifiers are never returned here.');
    } catch (err: any) { resetPreviousGrant(); setError(err?.response?.data?.error?.message || 'Could not save settlement account'); }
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
      {success && <Alert variant="success" onClose={() => setSuccess('')}>{success}</Alert>}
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
        <div className="mb-4">
          <PreviousPayoutAccountVerification
            accountType="VENDOR"
            onVerified={(grant) => setPreviousGrant(grant.token ? grant : null)}
            onContextChange={setPreviousVerificationRequired}
            disabled={busy === 'payment'}
            resetKey={previousGrantResetKey}
          />
        </div>
        {done('payment') && !showPaymentForm ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-emerald-700">✓ Settlement details submitted for verification. Full account identifiers are never returned here.</p>
            <Button type="button" variant="secondary" onClick={() => { setShowPaymentForm(true); resetPreviousGrant(); }}>Change settlement account</Button>
          </div>
        ) : (
          <form onSubmit={savePayment} className="grid max-w-2xl gap-3 sm:grid-cols-2">
            <Input id="legal-business-name" label="Legal business name" value={payment.legalBusinessName} onChange={(e) => setPayment({ ...payment, legalBusinessName: e.target.value })} required />
            <Input id="account-holder-name" label="Account holder" value={payment.accountHolderName} onChange={(e) => setPayment({ ...payment, accountHolderName: e.target.value })} required />
            <Input id="bank-name" label="Bank name" value={payment.bankName} onChange={(e) => setPayment({ ...payment, bankName: e.target.value })} required />
            <Input id="bank-code" label="Bank code" value={payment.bankCode} onChange={(e) => setPayment({ ...payment, bankCode: e.target.value })} required />
            <label className="text-sm font-medium text-gray-700">Verification provider
              <select className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2" value={payment.gateway} onChange={(e) => setPayment({ ...payment, gateway: e.target.value as 'PAYSTACK' | 'FLUTTERWAVE' })}>
                <option value="PAYSTACK">Paystack</option><option value="FLUTTERWAVE">Flutterwave</option>
              </select>
            </label>
            <Input id="account-identifier" type="password" autoComplete="off" inputMode="numeric" label="New 10-digit bank account number" value={payment.bankAccountIdentifier} onChange={(e) => setPayment({ ...payment, bankAccountIdentifier: e.target.value.replace(/\D/g, '').slice(0, 10) })} required minLength={10} maxLength={10} />
            <div className="sm:col-span-2"><Button type="submit" isLoading={busy === 'payment'} disabled={previousVerificationRequired === null || (previousVerificationRequired === true && !previousGrant?.token)}>Submit settlement details for review</Button></div>
          </form>
        )}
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
