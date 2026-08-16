'use client';

import { useState, FormEvent } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Alert from '@/components/ui/Alert';
import Link from 'next/link';

export default function CustomerRegisterPage() {
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', password: '' });
  const { login, isLoading, error, clearError } = useAuth();
  const router = useRouter();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearError();
    try {
      const res = await fetch('/api/v1/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, roleName: 'CUSTOMER' }),
      });
      const data = await res.json();
      if (data.success) {
        // Auto-login after registration
        const loginResult = await login({ email: form.email, password: form.password } as any);
        if ((loginResult as any).meta?.requestStatus === 'fulfilled') {
          router.push('/dashboard');
        }
      } else {
        throw new Error(data.error?.message || 'Registration failed');
      }
    } catch (err: any) {
      // Error will display from the login hook's error state
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link href="/portal" className="inline-block">
            <div className="mx-auto h-12 w-12 bg-green-600 rounded-xl flex items-center justify-center">
              <span className="text-white font-bold text-xl">W</span>
            </div>
          </Link>
          <h1 className="mt-4 text-2xl font-bold text-gray-900">Create Customer Account</h1>
          <p className="mt-2 text-sm text-gray-500">Join the WINDELS marketplace community.</p>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
          {error && <Alert variant="error" className="mb-4" onClose={clearError}>{error}</Alert>}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Input id="first" label="First name" value={form.firstName} onChange={(e) => setForm(p => ({ ...p, firstName: e.target.value }))} required />
              <Input id="last" label="Last name" value={form.lastName} onChange={(e) => setForm(p => ({ ...p, lastName: e.target.value }))} required />
            </div>
            <Input id="email" label="Email" type="email" value={form.email} onChange={(e) => setForm(p => ({ ...p, email: e.target.value }))} required />
            <Input id="password" label="Password" type="password" value={form.password} onChange={(e) => setForm(p => ({ ...p, password: e.target.value }))} required minLength={8} />
            <Button type="submit" isLoading={isLoading} className="w-full">Create Account</Button>
          </form>
          <div className="mt-4 text-center">
            <p className="text-sm text-gray-500">
              Already have an account?{' '}
              <Link href="/customer/login" className="text-primary-600 font-medium">Sign in</Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}