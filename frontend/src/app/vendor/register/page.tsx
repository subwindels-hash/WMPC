'use client';

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Alert from '@/components/ui/Alert';
import Link from 'next/link';
import { useEffect } from 'react';
import { vendorSellingPrompt, hasSellingAnswer, VendorType } from '@/lib/vendorSellingPrompt';
import { REGISTRATION_COUNTRIES, DEFAULT_REGISTRATION_COUNTRY, dialCodeFor, swapPhoneDialCode } from '@/lib/countries';

export default function VendorRegisterPage() {
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', password: '', businessName: '', whatAreYouSelling: '', vendorType: 'GENERAL', countryCode: DEFAULT_REGISTRATION_COUNTRY, phone: '' });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const selling = vendorSellingPrompt(form.vendorType as VendorType);

  // Professional services link here with ?vendorType=SERVICE so the form opens on the services question.
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get('vendorType');
    if (requested === 'GENERAL' || requested === 'FOOD' || requested === 'DIGITAL' || requested === 'SERVICE') {
      setForm(p => ({ ...p, vendorType: requested }));
    }
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!hasSellingAnswer(form.whatAreYouSelling)) {
      setError(form.vendorType === 'SERVICE' ? 'Tell us which services you render' : 'Tell us what you are selling');
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: form.email,
          password: form.password,
          firstName: form.firstName,
          lastName: form.lastName,
          countryCode: form.countryCode,
          phone: form.phone.trim(),
          roleName: 'VENDOR',
          businessName: form.businessName,
          whatAreYouSelling: form.whatAreYouSelling,
          vendorType: form.vendorType,
        }),
      });
      const data = await res.json();
      if (data.success) {
        router.push('/vendor/login');
      } else {
        setError(data.error?.message || 'Registration failed');
      }
    } catch (err: any) {
      setError('An unexpected error occurred');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link href="/portal" className="inline-block">
            <div className="mx-auto h-12 w-12 bg-blue-600 rounded-xl flex items-center justify-center">
              <span className="text-white font-bold text-xl">W</span>
            </div>
          </Link>
          <h1 className="mt-4 text-2xl font-bold text-gray-900">Register Your Business</h1>
          <p className="mt-2 text-sm text-gray-500">Start selling on WINDELS Marketplace.</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
          {error && <Alert variant="error" className="mb-4">{error}</Alert>}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Input id="first" label="First name" value={form.firstName} onChange={(e) => setForm(p => ({ ...p, firstName: e.target.value }))} required />
              <Input id="last" label="Last name" value={form.lastName} onChange={(e) => setForm(p => ({ ...p, lastName: e.target.value }))} required />
            </div>
            <div>
              <label htmlFor="country" className="block text-sm font-medium text-gray-700 mb-1">Country</label>
              <select id="country" value={form.countryCode} onChange={(e) => setForm(p => { const dial = dialCodeFor(e.target.value); return { ...p, countryCode: e.target.value, phone: dial ? swapPhoneDialCode(p.phone, dial) : p.phone }; })} className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
                {REGISTRATION_COUNTRIES.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
              </select>
            </div>
            <Input id="phone" label="Phone number" type="tel" placeholder="+234 ..." value={form.phone} onChange={(e) => setForm(p => ({ ...p, phone: e.target.value }))} required />
            <Input id="biz" label="Business name" value={form.businessName} onChange={(e) => setForm(p => ({ ...p, businessName: e.target.value }))} required />
            <Input id="selling" label={selling.label} placeholder={selling.placeholder} value={form.whatAreYouSelling} onChange={(e) => setForm(p => ({ ...p, whatAreYouSelling: e.target.value }))} required />
            <Input id="email" label="Email" type="email" value={form.email} onChange={(e) => setForm(p => ({ ...p, email: e.target.value }))} required />
            <Input id="password" label="Password" type="password" value={form.password} onChange={(e) => setForm(p => ({ ...p, password: e.target.value }))} required minLength={8} />
            <div>
              <label htmlFor="vendor-type" className="block text-sm font-medium text-gray-700 mb-1">Vendor type</label>
              <select id="vendor-type" value={form.vendorType} onChange={(e) => setForm(p => ({ ...p, vendorType: e.target.value }))} className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
                <option value="GENERAL">General</option>
                <option value="FOOD">Food</option>
                <option value="DIGITAL">Digital</option>
                <option value="SERVICE">Service</option>
              </select>
            </div>
            <Button type="submit" isLoading={isLoading} className="w-full">Register Your Business</Button>
          </form>
          <div className="mt-4 text-center">
            <p className="text-sm text-gray-500">
              Already registered? <Link href="/vendor/login" className="text-primary-600 font-medium">Sign in</Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}