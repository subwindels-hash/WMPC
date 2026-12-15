'use client';

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Alert from '@/components/ui/Alert';
import Link from 'next/link';
import { useEffect } from 'react';
import { vendorSellingPrompt, hasSellingAnswer, composeSellingAnswer, SERVICE_CATALOG, VendorType } from '@/lib/vendorSellingPrompt';
import { REGISTRATION_COUNTRIES, dialCodeFor, swapPhoneDialCode } from '@/lib/countries';
import api from '@/lib/api';
import { BrandLockup } from '@/components/brand/BrandLogo';
import useRegistrationCountry from '@/hooks/useRegistrationCountry';

export default function VendorRegisterPage() {
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', password: '', businessName: '', whatAreYouSelling: '', vendorType: 'GENERAL', phone: '' });
  const { countryCode, chooseCountry } = useRegistrationCountry();
  // Service vendors answer "What services do you render?" by picking from the
  // platform's service catalogue (chips) plus optional free-text detail.
  const [serviceCategories, setServiceCategories] = useState<string[]>([]);
  const [serviceDetails, setServiceDetails] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const isService = form.vendorType === 'SERVICE';
  const selling = vendorSellingPrompt(form.vendorType as VendorType);

  // Professional services link here with ?vendorType=SERVICE so the form opens on the services question.
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get('vendorType');
    if (requested === 'GENERAL' || requested === 'FOOD' || requested === 'DIGITAL' || requested === 'SERVICE') {
      setForm(p => ({ ...p, vendorType: requested }));
    }
  }, []);

  function toggleServiceCategory(name: string) {
    setServiceCategories(prev => prev.includes(name) ? prev.filter(c => c !== name) : [...prev, name]);
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const sellingAnswer = isService
      ? composeSellingAnswer(serviceCategories, serviceDetails)
      : form.whatAreYouSelling.trim();
    if (!hasSellingAnswer(sellingAnswer)) {
      setError(isService ? 'Tell us which services you render' : 'Tell us what you are selling');
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      await api.post('/auth/register', {
        email: form.email.trim(),
        password: form.password,
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        countryCode,
        phone: form.phone.trim(),
        roleName: 'VENDOR',
        businessName: form.businessName.trim(),
        whatAreYouSelling: sellingAnswer,
        vendorType: form.vendorType,
      });
      router.push('/vendor/login?registered=1');
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Registration failed. Please review your details and try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // Layout only: the logo, heading and form keep their existing width, sizes and
  // internal order. The outer column supplies the clearance under the sticky
  // announcement bar; `m-auto` on the card centres it when the viewport has room
  // and resolves to zero when it does not, so a tall form can never overflow
  // upwards and slide its logo under the bar (which is what `items-center` did
  // on laptop-height screens).
  return (
    <div className="flex min-h-screen flex-col bg-gray-50 px-4 pt-10 pb-8 sm:pt-14 sm:pb-12 lg:pt-16 lg:pb-16">
      <div className="m-auto w-full max-w-md">
        <div className="text-center mb-8">
          {/* The approved WINDELS lockup, same component and height as the
              portal/admin sign-in surfaces — the hand-built "W" tile was a
              placeholder, not brand artwork. */}
          <Link href="/" className="inline-flex items-center" aria-label="Windels Marketplace Community home">
            <BrandLockup className="h-10" priority />
          </Link>
          <h1 className="mt-5 text-2xl font-bold text-gray-900">Register Your Business</h1>
          <p className="mt-3 text-sm text-gray-500">Start selling on WINDELS Marketplace.</p>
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
              <select id="country" value={countryCode} required aria-describedby="country-hint" onChange={(e) => { const value = e.target.value; chooseCountry(value); setForm(p => { const dial = dialCodeFor(value); return { ...p, phone: dial ? swapPhoneDialCode(p.phone, dial) : p.phone }; }); }} className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
                <option value="">Select your country</option>
                {REGISTRATION_COUNTRIES.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
              </select>
              <p id="country-hint" className="mt-1 text-xs text-gray-500">Suggested from your location or browser settings when available. Please check or change it.</p>
            </div>
            <Input id="phone" label="Phone number" type="tel" placeholder={dialCodeFor(countryCode) ? `${dialCodeFor(countryCode)} ...` : "International phone number"} value={form.phone} onChange={(e) => setForm(p => ({ ...p, phone: e.target.value }))} required />
            <Input id="biz" label="Business name" value={form.businessName} onChange={(e) => setForm(p => ({ ...p, businessName: e.target.value }))} required />
            <div>
              <label htmlFor="vendor-type" className="block text-sm font-medium text-gray-700 mb-1">Vendor type</label>
              <select id="vendor-type" value={form.vendorType} onChange={(e) => setForm(p => ({ ...p, vendorType: e.target.value }))} className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
                <option value="GENERAL">General</option>
                <option value="FOOD">Food</option>
                <option value="DIGITAL">Digital</option>
                <option value="SERVICE">Service</option>
              </select>
            </div>
            {isService ? (
              <div>
                <span id="selling-question" className="block text-sm font-medium text-gray-700 mb-1">{selling.label}</span>
                <p className="mb-2 text-xs text-gray-500">Pick everything your business offers — these match the service categories shoppers browse on WINDELS.</p>
                <div role="group" aria-labelledby="selling-question" className="flex flex-wrap gap-2">
                  {SERVICE_CATALOG.map(category => {
                    const picked = serviceCategories.includes(category.name);
                    return (
                      <button
                        key={category.slug}
                        type="button"
                        aria-pressed={picked}
                        onClick={() => toggleServiceCategory(category.name)}
                        className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${picked ? 'border-primary-600 bg-primary-600 text-white' : 'border-gray-300 bg-white text-gray-700 hover:border-primary-400'}`}
                      >
                        {category.name}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3">
                  <Input id="selling" label="Tell us more about your services (optional)" placeholder={selling.placeholder} value={serviceDetails} onChange={(e) => setServiceDetails(e.target.value)} />
                </div>
              </div>
            ) : (
              <Input id="selling" label={selling.label} placeholder={selling.placeholder} value={form.whatAreYouSelling} onChange={(e) => setForm(p => ({ ...p, whatAreYouSelling: e.target.value }))} required />
            )}
            <Input id="email" label="Email" type="email" value={form.email} onChange={(e) => setForm(p => ({ ...p, email: e.target.value }))} required />
            <Input id="password" label="Password" type="password" value={form.password} onChange={(e) => setForm(p => ({ ...p, password: e.target.value }))} required minLength={8} />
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
