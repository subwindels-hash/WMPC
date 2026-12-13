'use client';

import { useState, FormEvent } from 'react';
import api from '@/lib/api';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Alert from '@/components/ui/Alert';
import BotProtection, { useBotChallenge } from '@/components/auth/BotProtection';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  const bot = useBotChallenge('password_reset');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    let captchaToken: string | undefined;
    try {
      captchaToken = await bot.getToken();
    } catch (challengeFailure) {
      setError((challengeFailure as Error).message);
      return;
    }
    setIsLoading(true);

    try {
      await api.post('/auth/forgot-password', { email, ...(captchaToken ? { captchaToken } : {}) });
      setSuccess(true);
    } catch (err: any) {
      setError(err.response?.data?.error?.message || 'Something went wrong');
      bot.reset();
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold text-gray-900">Forgot your password?</h1>
          <p className="mt-2 text-sm text-gray-500">
            Enter your email and we&apos;ll send you a reset link
          </p>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
          {success ? (
            <Alert variant="success">
              If an account with that email exists, a reset link has been sent.
              Please check your inbox.
            </Alert>
          ) : (
            <>
              {error && <Alert variant="error" className="mb-4">{error}</Alert>}
              <form onSubmit={handleSubmit} className="space-y-4">
                <Input
                  id="email"
                  label="Email address"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                />
                <BotProtection controller={bot} />

                <Button type="submit" isLoading={isLoading} className="w-full">
                  Send reset link
                </Button>
              </form>
            </>
          )}

          <p className="mt-5 text-sm text-gray-600">
            Lost access to the account used to buy software? <a href="/contact" className="font-semibold underline">Contact Windels support</a> and keep your receipt ready. Never send a license key, password or verification code in a message.
          </p>
          <div className="mt-6 text-center">
            <a href="/login" className="text-sm text-primary-600 hover:text-primary-700">
              ← Back to sign in
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
