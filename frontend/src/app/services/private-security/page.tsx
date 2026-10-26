'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import Loading from '@/components/ui/Loading';
import SmartImage from '@/components/ui/SmartImage';
import { formatNaira } from '@/lib/constants';
import {
  SECURITY_SERVICE_TYPES,
  securityServiceTypeName,
  type SecurityCatalogCountry,
  type SecurityProviderSummary,
} from '@/lib/securityHire';

/**
 * Private Security Hire — category landing.
 *
 * Everything shown is live API data: launched countries come from the
 * per-country policy the platform records, and providers/listings only ever
 * include vendors whose security licence verification is APPROVED and
 * unexpired. There are no demo providers: when no country is launched or no
 * provider is verified yet, the page says exactly that.
 */

interface CatalogResponse {
  serviceTypes: Array<{ slug: string; name: string; description: string; enabledInSelectedCountry: boolean | null }>;
  launchedCountries: SecurityCatalogCountry[];
  selectedCountry: (SecurityCatalogCountry & { maxPersonnelPerRequest: number }) | null;
}

interface SecurityListing {
  id: number;
  name: string;
  headline: string;
  description: string | null;
  price: number;
  currency: string;
  pricingUnit: string;
  image: string | null;
  rating: number;
  ratingCount: number;
  url: string;
  security: {
    serviceType: string;
    depositPercent: number;
    cancellationPolicy: string | null;
    qualifications: string[];
  };
  provider: { vendorId: number; legalName: string | null; licenceIssuer: string | null };
}

export default function PrivateSecurityPage() {
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [country, setCountry] = useState<string>('');
  const [serviceType, setServiceType] = useState<string>('all');
  const [providers, setProviders] = useState<SecurityProviderSummary[]>([]);
  const [listings, setListings] = useState<SecurityListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [revision, setRevision] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.get('/private-security/catalog', { params: country ? { country } : undefined });
      const data = response.data?.data as CatalogResponse;
      setCatalog(data);
      const effectiveCountry = country || data.launchedCountries[0]?.countryCode || '';
      if (!country && effectiveCountry) setCountry(effectiveCountry);
      if (effectiveCountry) {
        const params = { country: effectiveCountry, ...(serviceType !== 'all' ? { serviceType } : {}) };
        const [providerRes, listingRes] = await Promise.all([
          api.get('/private-security/providers', { params }).catch(() => null),
          api.get('/private-security/listings', { params }).catch(() => null),
        ]);
        setProviders(providerRes?.data?.data?.providers ?? []);
        setListings(listingRes?.data?.data ?? []);
      } else {
        setProviders([]);
        setListings([]);
      }
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [country, serviceType]);

  useEffect(() => { void load(); }, [load, revision]);

  const selectedCountry = useMemo(
    () => catalog?.launchedCountries.find((c) => c.countryCode === country) ?? null,
    [catalog, country],
  );
  const launched = Boolean(selectedCountry);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary-700">Professional services · Regulated category</p>
        <h1 className="mt-1 text-3xl font-black text-slate-900">🛡️ Private Security Hire</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          Hire licensed private security companies and verified professionals. Every provider here has passed WMPC
          verification of their business registration, private-security operating licence, insurance and personnel
          credentials — and stays listed only while those documents are valid. Payment is held in escrow and is
          released only when you confirm the service was completed.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href={`/services/private-security/request${country ? `?country=${country}` : ''}`} className="inline-flex min-h-10 items-center rounded-lg bg-primary-700 px-4 py-2 text-sm font-bold text-white hover:bg-primary-900">
            Request security personnel
          </Link>
          <Link href="/services/private-security/my" className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50">
            My requests & assignments
          </Link>
          <Link href="/dashboard/vendor/security" className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50">
            Security company? Get verified
          </Link>
        </div>

        <div className="mt-5 flex flex-wrap items-end gap-3">
          <label className="text-sm">
            <span className="mb-1 block font-semibold text-slate-700">Country</span>
            <select value={country} onChange={(e) => setCountry(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2">
              <option value="">Select a country</option>
              {(catalog?.launchedCountries ?? []).map((c) => (
                <option key={c.countryCode} value={c.countryCode}>{c.countryCode}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-semibold text-slate-700">Service type</span>
            <select value={serviceType} onChange={(e) => setServiceType(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2">
              <option value="all">All security services</option>
              {SECURITY_SERVICE_TYPES.map((t) => (
                <option key={t.slug} value={t.slug}>{t.name}</option>
              ))}
            </select>
          </label>
        </div>

        {selectedCountry && (
          <div className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-700">
            {selectedCountry.regulatorName && <p><strong>Licensing authority:</strong> {selectedCountry.regulatorName}</p>}
            {selectedCountry.regulatoryNote && <p className="mt-1">{selectedCountry.regulatoryNote}</p>}
            <p className="mt-1">Free cancellation until {selectedCountry.cancellationFreeHours} hours before the assignment starts. Armed services: {selectedCountry.armedServicesEnabled ? 'available only from providers with an approved firearms authorisation' : 'not offered in this country'}.</p>
            {selectedCountry.verificationLimitations && <p className="mt-1 text-xs text-slate-500">Verification note: {selectedCountry.verificationLimitations}</p>}
          </div>
        )}
      </header>

      <section aria-labelledby="security-types-heading" className="mt-6">
        <h2 id="security-types-heading" className="text-xl font-extrabold text-slate-900">Security services</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SECURITY_SERVICE_TYPES.map((type) => {
            const enabled = !selectedCountry || selectedCountry.enabledServiceTypes.includes(type.slug);
            return (
              <Link
                key={type.slug}
                href={launched && enabled ? `/services/private-security/request?serviceType=${type.slug}${country ? `&country=${country}` : ''}` : '#'}
                aria-disabled={!launched || !enabled}
                className={`flex items-start gap-3 rounded-xl border p-4 ${launched && enabled ? 'border-slate-200 bg-white hover:border-primary-300 hover:shadow-sm' : 'pointer-events-none border-slate-100 bg-slate-50 opacity-60'}`}
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xl" aria-hidden="true">{type.icon}</span>
                <span>
                  <strong className="block text-sm text-slate-900">{type.name}</strong>
                  <span className="mt-0.5 block text-xs leading-5 text-slate-500">{type.description}</span>
                  {selectedCountry && !enabled && <span className="mt-1 block text-[11px] font-bold text-amber-700">Not enabled in {country} yet</span>}
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {loading ? (
        <div className="mt-8 flex justify-center"><Loading text="Loading verified security providers…" /></div>
      ) : loadError ? (
        <div role="alert" className="mt-8 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Verified provider data is temporarily unavailable.{' '}
          <button type="button" className="font-bold underline" onClick={() => setRevision((v) => v + 1)}>Retry</button>
        </div>
      ) : !launched ? (
        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 text-sm leading-6 text-slate-600">
          <h2 className="text-lg font-extrabold text-slate-900">Not launched in this country yet</h2>
          <p className="mt-2">
            Private security is a regulated service. WMPC only enables hiring in a country after the licensing
            requirements for providers there have been recorded and document verification is in place, so no
            providers can be booked here yet. Licensed security companies can already{' '}
            <Link href="/dashboard/vendor/security" className="font-bold text-primary-700 underline">apply for verification</Link>{' '}
            so they are ready when their country launches.
          </p>
        </section>
      ) : (
        <>
          <section aria-labelledby="security-providers-heading" className="mt-8">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="security-providers-heading" className="text-xl font-extrabold text-slate-900">Verified security providers</h2>
              <span className="text-xs text-slate-500">{providers.length} providers</span>
            </div>
            {providers.length ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {providers.map((provider) => (
                  <article key={provider.vendorId} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="flex items-start gap-3">
                      {provider.logoUrl
                        ? <SmartImage src={provider.logoUrl} alt="" wrapperClassName="relative block h-12 w-12 overflow-hidden rounded-full" className="object-cover" />
                        : <div aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-lg">🛡️</div>}
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-bold text-slate-900">{provider.businessName || provider.legalName}</h3>
                        {provider.headline && <p className="line-clamp-2 text-xs text-slate-600">{provider.headline}</p>}
                        <span className="mt-1 inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">✓ Licence verified</span>
                      </div>
                    </div>
                    <dl className="mt-3 space-y-1 text-xs text-slate-600">
                      {provider.licence.number && <div className="flex justify-between gap-2"><dt>Licence</dt><dd className="font-semibold text-slate-800">{provider.licence.number}{provider.licence.issuer ? ` · ${provider.licence.issuer}` : ''}</dd></div>}
                      {provider.licence.expiresAt && <div className="flex justify-between gap-2"><dt>Licence valid until</dt><dd className="font-semibold text-slate-800">{new Date(provider.licence.expiresAt).toLocaleDateString()}</dd></div>}
                      {provider.insurance.provider && <div className="flex justify-between gap-2"><dt>Insured by</dt><dd className="font-semibold text-slate-800">{provider.insurance.provider}</dd></div>}
                      <div className="flex justify-between gap-2"><dt>Verification</dt><dd className="font-semibold text-slate-800">{provider.verificationMethod === 'OFFICIAL_REGISTRY' ? 'Official registry check' : 'Document review'}</dd></div>
                      {provider.ratingCount > 0 && <div className="flex justify-between gap-2"><dt>Rating</dt><dd className="font-semibold text-slate-800">★ {provider.rating.toFixed(1)} ({provider.ratingCount})</dd></div>}
                      <div className="flex justify-between gap-2"><dt>Completed jobs</dt><dd className="font-semibold text-slate-800">{provider.completedJobs}</dd></div>
                    </dl>
                    <p className="mt-2 text-xs text-slate-500">{provider.approvedServiceTypes.map(securityServiceTypeName).join(' · ')}</p>
                    <div className="mt-3 flex flex-wrap gap-2 text-xs">
                      <Link href={`/services/private-security/request?vendorId=${provider.vendorId}&country=${country}`} className="rounded-md bg-primary-700 px-3 py-1.5 font-bold text-white">Request a quote</Link>
                      <Link href={`/services/providers/${provider.vendorId}`} className="rounded-md border border-slate-300 px-3 py-1.5 font-semibold">View profile</Link>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="mt-3 rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-600">
                No verified security providers in {country} yet. Only providers who pass licence verification can appear here.
              </p>
            )}
          </section>

          <section aria-labelledby="security-listings-heading" className="mt-8">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="security-listings-heading" className="text-xl font-extrabold text-slate-900">Published security services</h2>
              <span className="text-xs text-slate-500">{listings.length} listings</span>
            </div>
            {listings.length ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {listings.map((listing) => (
                  <Link key={listing.id} href={listing.url} className="group overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-md">
                    {listing.image
                      ? <SmartImage src={listing.image} alt="" wrapperClassName="relative block h-36 w-full overflow-hidden bg-slate-100" className="object-cover" loading="lazy" />
                      : <div className="flex h-24 items-center justify-center bg-slate-50 text-3xl" aria-hidden="true">🛡️</div>}
                    <div className="p-4">
                      <span className="text-[10px] font-bold uppercase tracking-wide text-primary-700">{securityServiceTypeName(listing.security.serviceType)}</span>
                      <h3 className="mt-1 truncate text-base font-extrabold text-slate-900 group-hover:text-primary-700">{listing.name}</h3>
                      <p className="mt-1 line-clamp-2 min-h-10 text-xs leading-5 text-slate-600">{listing.headline}</p>
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="truncate text-xs text-slate-500">{listing.provider.legalName || 'Verified security provider'}</span>
                        <strong className="shrink-0 text-sm text-slate-900">{formatNaira(listing.price)}<span className="text-[10px] font-medium text-slate-500"> /{listing.pricingUnit.toLowerCase()}</span></strong>
                      </div>
                      {listing.security.depositPercent > 0 && <p className="mt-1 text-[11px] text-slate-500">Provider deposit terms: {listing.security.depositPercent}% (full amount is escrow-protected)</p>}
                      {listing.security.cancellationPolicy && <p className="mt-1 line-clamp-2 text-[11px] text-slate-500">Cancellation: {listing.security.cancellationPolicy}</p>}
                      <span className="mt-3 inline-flex text-xs font-bold text-primary-700">View service →</span>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="mt-3 rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-600">
                No published listings yet — post a request and verified providers can quote directly.
              </p>
            )}
          </section>
        </>
      )}

      <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7" aria-labelledby="how-it-works-heading">
        <h2 id="how-it-works-heading" className="text-lg font-extrabold text-slate-900">How hiring works</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-600">
          <li>Describe the assignment — service type, personnel, dates and area. Your exact address is only shared with the provider you book.</li>
          <li>Verified providers send quotations with price, terms and cancellation policy. Message them on WMPC before you decide.</li>
          <li>Accept a quote and pay through normal WMPC checkout. The full amount is held in escrow.</li>
          <li>The provider carries out the assignment. When — and only when — you confirm completion, the escrow is released under WMPC&apos;s service-completion payout policy.</li>
          <li>Problems? Cancel within the free window for a full escrow refund, or open a dispute and WMPC resolves the held funds. You can also report any provider for misconduct.</li>
        </ol>
      </section>
    </main>
  );
}
