'use client';

import { vendorSellingPrompt, hasSellingAnswer } from '@/lib/vendorSellingPrompt';
import { REGISTRATION_COUNTRIES, dialCodeFor, swapPhoneDialCode } from '@/lib/countries';
import { useState, FormEvent } from 'react';
import { useAuth } from '@/hooks/useAuth';
import useRegistrationCountry from '@/hooks/useRegistrationCountry';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Alert from '@/components/ui/Alert';
import Link from 'next/link';
import { BrandLockup } from '@/components/brand/BrandLogo';
import SocialLoginButtons from '@/components/auth/SocialLoginButtons';
import BotProtection, { useBotChallenge } from '@/components/auth/BotProtection';
import { setGoogleAdsEnhancedUserData, trackGoogleAdsEvent } from '@/lib/googleAds/tag';

export default function RegisterForm() {
  const [form, setForm] = useState({
    email: '',
    password: '',
    confirmPassword: '',
    firstName: '',
    lastName: '',
    phone: '',
    roleName: 'CUSTOMER' as 'CUSTOMER' | 'VENDOR' | 'DELIVERY',
    vendorType: 'GENERAL' as 'GENERAL' | 'FOOD' | 'DIGITAL' | 'SERVICE',
    businessName: '',
    whatAreYouSelling: '',
  });
  const { countryCode, chooseCountry } = useRegistrationCountry();
  const [localError, setLocalError] = useState('');
  const { register, isLoading, error, clearError } = useAuth();
  const bot = useBotChallenge('register');
  const router = useRouter();

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    if (name === 'countryCode') chooseCountry(value);
    setForm((prev) => {
      const next = name === 'countryCode' ? { ...prev } : { ...prev, [name]: value };
      // Every role: picking a country also switches the phone number to that country's calling code.
      if (name === 'countryCode') {
        const dial = dialCodeFor(value);
        if (dial && prev.phone.trim()) next.phone = swapPhoneDialCode(prev.phone, dial);
      }
      return next;
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearError();
    setLocalError('');

    if (form.password !== form.confirmPassword) {
      setLocalError('Passwords do not match');
      return;
    }
    if (form.roleName === 'VENDOR' && !hasSellingAnswer(form.whatAreYouSelling)) {
      setLocalError(form.vendorType === 'SERVICE' ? 'Tell us which services you render' : 'Tell us what you are selling');
      return;
    }

    // Server-side bot protection: a token is required only when the Super Admin
    // has enabled a challenge for registration. If verification cannot produce
    // one, we stop here rather than sending a request the backend will reject.
    let captchaToken: string | undefined;
    try {
      captchaToken = await bot.getToken();
    } catch (challengeFailure) {
      setLocalError((challengeFailure as Error).message);
      return;
    }

    // Register
    const result = await register({
      email: form.email,
      password: form.password,
      firstName: form.firstName,
      lastName: form.lastName,
      phone: form.phone || undefined,
      countryCode,
      roleName: form.roleName,
      vendorType: form.roleName === 'VENDOR' ? form.vendorType : undefined,
      businessName: form.roleName === 'VENDOR' ? form.businessName : undefined,
      whatAreYouSelling: form.roleName === 'VENDOR' ? form.whatAreYouSelling : undefined,
      ...(captchaToken ? { captchaToken } : {}),
    });

    if (result.meta?.requestStatus === 'fulfilled') {
      // Emit only after account creation succeeds. Explicit registration data
      // is hashed in memory and never persisted by the Google Ads module.
      trackGoogleAdsEvent('sign_up', { method: 'marketplace_registration' });
      void setGoogleAdsEnhancedUserData({ email: form.email, phone: form.phone ? `${dialCodeFor(countryCode)}${form.phone}` : undefined }).catch(() => false);
      const redirectTo = (result.payload as any)?.redirectTo || '/dashboard';
      router.push(redirectTo);
    } else {
      bot.reset();
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-10">
      <div className="relative w-full max-w-md">
        <div className="mb-6 text-center">
          <Link href="/" className="inline-flex items-center" aria-label="Windels Marketplace Community home">
            <BrandLockup className="h-10" priority />
          </Link>
          <h1 className="mt-6 text-2xl font-black text-gray-900">Create your account</h1>
          <p className="mt-2 text-sm text-gray-500">Join the global Windels Marketplace Community</p>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-2xl">
          {(error || localError) && (
            <Alert variant="error" className="mb-4" onClose={() => { clearError(); setLocalError(''); }}>
              {error || localError}
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <>
                {/* Role Selection */}
                <div>
                  {/* A group caption, not a field label: it describes the
                      radiogroup below rather than a single control, so it is
                      a span referenced by aria-labelledby. A <label> here
                      would point at nothing. */}
                  <span id="role-selection-label" className="block text-sm font-medium text-gray-700 mb-2">
                    I am a
                  </span>
                  <div
                    role="radiogroup"
                    aria-labelledby="role-selection-label"
                    className="grid grid-cols-3 gap-2"
                  >
                    {[
                      { value: 'CUSTOMER', label: 'Customer', icon: '🛒' },
                      { value: 'VENDOR', label: 'Vendor', icon: '🏪' },
                      { value: 'DELIVERY', label: 'Delivery', icon: '🚚' },
                    ].map(({ value, label, icon }) => (
                      <button
                        key={value}
                        type="button"
                        // These buttons are a single-choice group. Without the
                        // radio role and checked state, assistive technology
                        // announces three unrelated buttons and never says
                        // which one is selected.
                        role="radio"
                        aria-checked={form.roleName === value}
                        onClick={() => setForm((p) => ({ ...p, roleName: value as any }))}
                        className={`p-3 rounded-lg border text-center transition-colors ${
                          form.roleName === value
                            ? 'border-slate-500 bg-[#E5E7EB] text-slate-800'
                            : 'border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        {/* Decorative: the adjacent text already names the
                            option, so announcing the emoji adds noise. */}
                        <span className="text-2xl" aria-hidden="true">
                          {icon}
                        </span>
                        <span className="block text-sm font-medium mt-1">{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="countryCode" className="block text-sm font-medium text-gray-700 mb-2">
                    Country
                  </label>
                  <select
                    id="countryCode"
                    name="countryCode"
                    value={countryCode}
                    onChange={handleChange}
                    required
                    aria-describedby="country-hint"
                    className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  >
                    <option value="">Select your country</option>
                    {REGISTRATION_COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>{c.name}</option>
                    ))}
                  </select>
                  <p id="country-hint" className="mt-1 text-xs text-gray-500">Suggested from your location or browser settings when available. Please check or change it.</p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Input
                    id="firstName"
                    label="First name"
                    name="firstName"
                    value={form.firstName}
                    onChange={handleChange}
                    required
                  />
                  <Input
                    id="lastName"
                    label="Last name"
                    name="lastName"
                    value={form.lastName}
                    onChange={handleChange}
                    required
                  />
                </div>

                <Input
                  id="email"
                  label="Email address"
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="you@example.com"
                  required
                />

                <Input
                  id="phone"
                  label="Phone number (optional)"
                  type="tel"
                  name="phone"
                  value={form.phone}
                  onChange={handleChange}
                  placeholder={dialCodeFor(countryCode) ? `${dialCodeFor(countryCode)} ...` : "International phone number"}
                />

                <Input
                  id="password"
                  label="Password"
                  type="password"
                  name="password"
                  value={form.password}
                  onChange={handleChange}
                  placeholder="Min 8 characters"
                  required
                  minLength={8}
                />

                <Input
                  id="confirmPassword"
                  label="Confirm password"
                  type="password"
                  name="confirmPassword"
                  value={form.confirmPassword}
                  onChange={handleChange}
                  required
                />

                {form.roleName === 'VENDOR' && (
                  <>
                {/* Vendor details: asked on this page whenever Vendor is chosen */}
                <div>
                  <label htmlFor="vendor-type" className="block text-sm font-medium text-gray-700 mb-2">
                    Vendor Type
                  </label>
                  <select id="vendor-type"
                    name="vendorType"
                    value={form.vendorType}
                    onChange={handleChange}
                    className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  >
                    <option value="GENERAL">General</option>
                    <option value="FOOD">Food</option>
                    <option value="DIGITAL">Digital</option>
                    <option value="SERVICE">Service</option>
                  </select>
                </div>

                <Input
                  id="businessName"
                  label="Business name"
                  name="businessName"
                  value={form.businessName}
                  onChange={handleChange}
                  required
                />

                <Input
                  id="whatAreYouSelling"
                  label={vendorSellingPrompt(form.vendorType).label}
                  placeholder={vendorSellingPrompt(form.vendorType).placeholder}
                  name="whatAreYouSelling"
                  value={form.whatAreYouSelling}
                  onChange={handleChange}
                  required
                />
                  </>
                )}

                <BotProtection controller={bot} />

                <Button type="submit" isLoading={isLoading} className="w-full">
                  Create account
                </Button>
            </>
          </form>

          {/* Social sign-up creates a CUSTOMER account. Showing it while the
              visitor has selected Vendor/Delivery would create the wrong kind
              of account, so it only appears on the customer form. */}
          {form.roleName === 'CUSTOMER' && <SocialLoginButtons />}

          <div className="mt-6 text-center">
            <p className="text-sm text-gray-500">
              Already have an account?{' '}
              <Link href="/login" className="font-medium text-primary-700 hover:text-primary-800">
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
