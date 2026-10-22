'use client';
import { useEffect, useState } from 'react';
import ProductTypeSelector from '@/components/products/ProductTypeSelector';
import TypedProductBuilder from '@/components/products/TypedProductBuilder';
import type { ProductType } from '@/lib/commerceTypes';
import ProtectedRoute from '@/components/auth/ProtectedRoute';

/**
 * Spec §1 — Vendor Dashboard → Products → Create Product:
 * STEP 1: "Select a Product Type" (professional cards with use cases,
 * key features and a Continue button per card).
 * STEP 2: the type-specific creation workflow, driven by the backend
 * `/product-types/:type` schema (never forced through irrelevant fields).
 */
function NewProductPageInner() {
  const [step, setStep] = useState<'select' | 'build'>('select');
  const [type, setType] = useState<ProductType | null>(null);

  useEffect(() => {
    const requestedType = new URLSearchParams(window.location.search).get('type')?.toUpperCase();
    if (requestedType === 'SERVICE' || requestedType === 'BOOKING') {
      setType(requestedType);
      setStep('build');
    }
  }, []);

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      {step === 'select' ? (
        <>
          <div>
            <h1 className="text-2xl font-bold">Create Product — Select a Product Type</h1>
            <p className="text-xs text-gray-500 mt-1">
              WMPC loads the right creation workflow, checkout behavior, delivery rules and analytics for each type.
            </p>
          </div>
          <ProductTypeSelector
            value={type ?? undefined}
            onChange={(v) => setType(v)}
            onContinue={(v) => {
              setType(v);
              setStep('build');
            }}
          />
        </>
      ) : (
        <TypedProductBuilder
          type={type as string}
          onBack={() => {
            setStep('select');
          }}
          onCreated={() => {
            if (new URLSearchParams(window.location.search).get('onboarding') === '1') {
              window.location.assign('/vendor/onboarding#product');
            }
          }}
        />
      )}
    </div>
  );
}

export default function NewProductPage() {
  return (
    <ProtectedRoute allowedRoles={['VENDOR', 'SUPER_ADMIN']}>
      <NewProductPageInner />
    </ProtectedRoute>
  );
}
