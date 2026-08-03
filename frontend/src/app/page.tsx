'use client';

import { useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '@/store';
import { fetchProfile } from '@/store/authSlice';
import { getAccessToken } from '@/lib/api';
import { DASHBOARD_ROUTES, APP_NAME, APP_FULL_NAME } from '@/lib/constants';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';

export default function HomePage() {
  const { user, isAuthenticated, isLoading } = useSelector(
    (state: RootState) => state.auth
  );
  const dispatch = useDispatch();
  const router = useRouter();

  useEffect(() => {
    const token = getAccessToken();
    if (token && !isAuthenticated) {
      dispatch(fetchProfile() as any);
    }
  }, [dispatch, isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated && user) {
      const route = DASHBOARD_ROUTES[user.roleName] || '/dashboard';
      router.replace(route);
    }
  }, [isAuthenticated, user, router]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin h-10 w-10 border-4 border-primary-600 border-t-transparent rounded-full" />
      </div>
    );
  }

  if (isAuthenticated) return null;

  // Landing page for unauthenticated users
  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-950 via-primary-900 to-primary-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="text-center">
          <div className="mx-auto h-16 w-16 bg-white/10 rounded-2xl flex items-center justify-center backdrop-blur-sm">
            <span className="text-white font-bold text-3xl">W</span>
          </div>
          <h1 className="mt-8 text-5xl font-bold text-white tracking-tight">
            {APP_FULL_NAME}
          </h1>
          <p className="mt-4 text-xl text-primary-200 max-w-2xl mx-auto">
            The Enterprise Commerce Operating System — marketplace, fintech, AI,
            cybersecurity, governance, and everything in between.
          </p>
          <div className="mt-10 flex gap-4 justify-center">
            <Button
              size="lg"
              className="bg-white text-primary-900 hover:bg-primary-50"
              onClick={() => router.push('/register')}
            >
              Get Started
            </Button>
            <Button
              size="lg"
              variant="ghost"
              className="text-white hover:bg-white/10"
              onClick={() => router.push('/login')}
            >
              Sign In
            </Button>
          </div>
        </div>

        {/* Feature highlights */}
        <div className="mt-24 grid grid-cols-1 md:grid-cols-3 gap-8">
          {[
            {
              title: 'Multi-Vendor Marketplace',
              desc: 'General, Food, Digital, and Service vendors — all on one platform with location-based visibility.',
              icon: '🏪',
            },
            {
              title: 'Fintech & Wallet',
              desc: 'Digital wallet, escrow protection, multi-gateway payments (Paystack, Flutterwave, Stripe).',
              icon: '💰',
            },
            {
              title: 'AI-Powered',
              desc: 'AI search, recommendations, fraud detection, customer care agents, and a command center.',
              icon: '🤖',
            },
          ].map((feature) => (
            <div
              key={feature.title}
              className="bg-white/5 backdrop-blur-sm rounded-xl border border-white/10 p-6"
            >
              <span className="text-4xl">{feature.icon}</span>
              <h3 className="mt-4 text-lg font-semibold text-white">{feature.title}</h3>
              <p className="mt-2 text-sm text-primary-200">{feature.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
