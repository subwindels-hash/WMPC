'use client';

import { useState, FormEvent } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Alert from '@/components/ui/Alert';
import Link from 'next/link';

export default function RegisterForm() {
  const [step, setStep] = useState<'account' | 'vendor'>('account');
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
  const [localError, setLocalError] = useState('');
  const { register, isLoading, error, clearError } = useAuth();
  const router = useRouter();

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearError();
    setLocalError('');

    if (step === 'account') {
      if (form.password !== form.confirmPassword) {
        setLocalError('Passwords do not match');
        return;
      }
      if (form.roleName === 'VENDOR') {
        setStep('vendor');
        return;
      }
    }

    // Register
    const result = await register({
      email: form.email,
      password: form.password,
      firstName: form.firstName,
      lastName: form.lastName,
      phone: form.phone || undefined,
      roleName: form.roleName,
      vendorType: form.roleName === 'VENDOR' ? form.vendorType : undefined,
      businessName: form.roleName === 'VENDOR' ? form.businessName : undefined,
      whatAreYouSelling: form.roleName === 'VENDOR' ? form.whatAreYouSelling : undefined,
    });

    if (result.meta?.requestStatus === 'fulfilled') {
      const redirectTo = (result.payload as any)?.redirectTo || '/dashboard';
      router.push(redirectTo);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 px-4 py-10">
      <div className="pointer-events-none absolute -left-32 top-0 h-80 w-80 rounded-full bg-violet-600/20 blur-3xl" aria-hidden="true" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-72 w-72 rounded-full bg-fuchsia-500/10 blur-3xl" aria-hidden="true" />
      <div className="relative w-full max-w-md">
        <div className="mb-6 text-center">
          <Link href="/" className="inline-flex items-center gap-2.5" aria-label="Windels Marketplace Community home">
            <span className="flex h-12 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-indigo-500 to-fuchsia-500 px-3 text-xl font-black text-white">
              <span className="-mr-1 -rotate-12">W</span><span className="rotate-12">W</span>
            </span>
            <span className="text-left">
              <strong className="block text-sm font-extrabold leading-none tracking-tight text-white">WINDELS <span className="text-violet-300">MARKETPLACE</span></strong>
              <span className="mt-1 block text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-400">Shop. Sell. Succeed.</span>
            </span>
          </Link>
          <h1 className="mt-6 text-2xl font-black text-white">Create your account</h1>
          <p className="mt-2 text-sm text-slate-400">Join the global Windels Marketplace Community</p>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-2xl">
          {(error || localError) && (
            <Alert variant="error" className="mb-4" onClose={() => { clearError(); setLocalError(''); }}>
              {error || localError}
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {step === 'account' ? (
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
                            ? 'border-primary-500 bg-primary-50 text-primary-700'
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
                  placeholder="+234 ..."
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

                <Button type="submit" isLoading={isLoading} className="w-full">
                  {form.roleName === 'VENDOR' ? 'Continue →' : 'Create account'}
                </Button>
              </>
            ) : (
              <>
                {/* Vendor Step */}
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
                  label="What are you selling?"
                  name="whatAreYouSelling"
                  value={form.whatAreYouSelling}
                  onChange={handleChange}
                  required
                />

                <div className="flex gap-3">
                  <Button
                    type="button"
                    variant="secondary"
                    className="flex-1"
                    onClick={() => setStep('account')}
                  >
                    ← Back
                  </Button>
                  <Button type="submit" isLoading={isLoading} className="flex-1">
                    Create account
                  </Button>
                </div>
              </>
            )}
          </form>

          <div className="mt-6 text-center">
            <p className="text-sm text-gray-500">
              Already have an account?{' '}
              <Link href="/login" className="font-medium text-violet-700 hover:text-violet-800">
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
