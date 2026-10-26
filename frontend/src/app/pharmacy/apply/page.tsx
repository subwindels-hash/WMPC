'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import api from '@/lib/api';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import { providerTypeLabel, verificationLabel } from '@/lib/pharmacy';
import toast from 'react-hot-toast';

interface CredentialRequirement {
  type: string;
  label?: string;
  mandatory?: boolean;
}

interface ProviderCredential {
  id: number;
  credential_type: string;
  issuer?: string | null;
  credential_number?: string | null;
  expires_at?: string | null;
  status: string;
  verification_method: string;
  rejection_reason?: string | null;
  expires_in_days?: number | null;
  mandatory: boolean;
}

interface ProviderProfile {
  id: number;
  provider_uid: string;
  legal_name: string;
  trading_name?: string | null;
  primary_type: string;
  provider_types: string[];
  registration_country: string;
  operating_countries: string[];
  status: string;
  verification_level: string;
  is_published: boolean;
  public_slug: string;
  accepts_prescriptions: boolean;
  credentials: ProviderCredential[];
  required_credentials: (string | CredentialRequirement)[];
  staff: { id: number; staff_role: string; full_name: string; can_review_prescriptions: boolean; can_dispense: boolean; is_active: boolean }[];
}

const PROVIDER_TYPES = ['PHARMACY', 'PHARMACIST', 'CLINIC', 'DOCTOR', 'DISTRIBUTOR', 'EQUIPMENT_VENDOR'];

const CREDENTIAL_TYPES = [
  'BUSINESS_REGISTRATION',
  'PHARMACY_PERMIT',
  'PHARMACIST_LICENCE',
  'PHARMACY_SUPERINTENDENT_LICENCE',
  'MEDICAL_LICENCE',
  'FACILITY_LICENCE',
  'MEDICINE_DISTRIBUTION_PERMIT',
  'IMPORT_PERMIT',
  'PRODUCT_REGISTRATION',
  'TAX_ID',
  'PROFESSIONAL_INDEMNITY',
  'OTHER',
];

function requirementType(requirement: string | CredentialRequirement): string {
  return typeof requirement === 'string' ? requirement : requirement.type;
}

export default function PharmacyApplyPage() {
  const isAuthenticated = useIsAuthenticated();
  const [provider, setProvider] = useState<ProviderProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [legalName, setLegalName] = useState('');
  const [tradingName, setTradingName] = useState('');
  const [providerTypes, setProviderTypes] = useState<string[]>(['PHARMACY']);
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [regulatorName, setRegulatorName] = useState('');
  const [registrationCountry, setRegistrationCountry] = useState('NG');
  const [operatingCountries, setOperatingCountries] = useState('NG');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [publicSummary, setPublicSummary] = useState('');
  const [offersDelivery, setOffersDelivery] = useState(false);
  const [offersPickup, setOffersPickup] = useState(false);
  const [acceptsPrescriptions, setAcceptsPrescriptions] = useState(false);
  const [applying, setApplying] = useState(false);

  const [credentialType, setCredentialType] = useState('PHARMACY_PERMIT');
  const [credentialNumber, setCredentialNumber] = useState('');
  const [issuer, setIssuer] = useState('');
  const [holderName, setHolderName] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [savingCredential, setSavingCredential] = useState(false);

  const [staffRole, setStaffRole] = useState('PHARMACIST');
  const [staffName, setStaffName] = useState('');
  const [staffLicence, setStaffLicence] = useState('');
  const [staffLicenceExpiry, setStaffLicenceExpiry] = useState('');
  const [canReview, setCanReview] = useState(true);
  const [canDispense, setCanDispense] = useState(true);
  const [savingStaff, setSavingStaff] = useState(false);

  const load = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    setError(null);
    try {
      const response = await api.get('/pharmacy/provider/me');
      const data = response.data?.data ?? null;
      setProvider(data);
      if (data) {
        setLegalName(data.legal_name ?? '');
        setTradingName(data.trading_name ?? '');
        setProviderTypes(data.provider_types ?? []);
        setRegistrationNumber(data.registration_number ?? '');
        setRegulatorName(data.regulator_name ?? '');
        setRegistrationCountry(data.registration_country ?? 'NG');
        setOperatingCountries((data.operating_countries ?? []).join(', '));
        setPublicSummary(data.public_summary ?? '');
        setOffersDelivery(Boolean(data.offers_delivery));
        setOffersPickup(Boolean(data.offers_pickup));
        setAcceptsPrescriptions(Boolean(data.accepts_prescriptions));
      }
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setError(message ?? 'Your healthcare application could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => { void load(); }, [load]);

  async function apply() {
    if (legalName.trim().length < 3) {
      toast.error('Enter the registered legal name.');
      return;
    }
    if (providerTypes.length === 0) {
      toast.error('Select at least one provider type.');
      return;
    }
    setApplying(true);
    try {
      await api.post('/pharmacy/provider/apply', {
        legalName: legalName.trim(),
        tradingName: tradingName.trim() || undefined,
        providerTypes,
        primaryType: providerTypes[0],
        registrationNumber: registrationNumber.trim() || undefined,
        regulatorName: regulatorName.trim() || undefined,
        registrationCountry: registrationCountry.toUpperCase(),
        operatingCountries: operatingCountries.split(',').map((code) => code.trim().toUpperCase()).filter((code) => code.length === 2),
        contactEmail: contactEmail.trim() || undefined,
        contactPhone: contactPhone.trim() || undefined,
        publicSummary: publicSummary.trim() || undefined,
        offersDelivery,
        offersPickup,
        acceptsPrescriptions,
      });
      toast.success('Application saved. Add your licences to continue.');
      await load();
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(message ?? 'Application could not be saved.');
    } finally {
      setApplying(false);
    }
  }

  async function addCredential() {
    let documentRef: string | undefined;
    let documentSha256: string | undefined;
    let documentMime: string | undefined;
    setSavingCredential(true);
    try {
      if (documentFile) {
        const form = new FormData();
        form.append('file', documentFile);
        const upload = await api.post('/pharmacy/documents', form, { headers: { 'Content-Type': 'multipart/form-data' } });
        documentRef = upload.data?.data?.documentRef;
        documentSha256 = upload.data?.data?.sha256;
        documentMime = upload.data?.data?.mime;
      }
      await api.post('/pharmacy/provider/credentials', {
        credentialType,
        credentialNumber: credentialNumber.trim() || undefined,
        issuer: issuer.trim() || undefined,
        holderName: holderName.trim() || undefined,
        expiresAt: expiresAt ? new Date(`${expiresAt}T00:00:00Z`).toISOString() : undefined,
        documentRef,
        documentSha256,
        documentMime,
      });
      toast.success('Credential submitted for review.');
      setCredentialNumber('');
      setIssuer('');
      setHolderName('');
      setExpiresAt('');
      setDocumentFile(null);
      await load();
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(message ?? 'Credential could not be saved.');
    } finally {
      setSavingCredential(false);
    }
  }

  async function submitForVerification() {
    try {
      await api.post('/pharmacy/provider/submit-verification');
      toast.success('Submitted. WMPC will review every licence before publishing anything.');
      await load();
    } catch (err) {
      const data = (err as { response?: { data?: { error?: { message?: string; details?: { missing?: string[]; invalid?: string[] } } } } })?.response?.data?.error;
      const missing = data?.details?.missing?.length ? ` Missing: ${data.details.missing.join(', ')}.` : '';
      const invalid = data?.details?.invalid?.length ? ` Invalid/expired: ${data.details.invalid.join(', ')}.` : '';
      toast.error(`${data?.message ?? 'Submission failed.'}${missing}${invalid}`);
    }
  }

  async function addStaff() {
    if (staffName.trim().length < 2) {
      toast.error('Enter the professional’s full name.');
      return;
    }
    setSavingStaff(true);
    try {
      await api.post('/pharmacy/provider/staff', {
        staffRole,
        fullName: staffName.trim(),
        licenceNumber: staffLicence.trim() || undefined,
        licenceExpiresAt: staffLicenceExpiry ? new Date(`${staffLicenceExpiry}T00:00:00Z`).toISOString() : undefined,
        canReviewPrescriptions: canReview,
        canDispense: canDispense,
      });
      toast.success('Staff member added.');
      setStaffName('');
      setStaffLicence('');
      setStaffLicenceExpiry('');
      await load();
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(message ?? 'Staff member could not be added.');
    } finally {
      setSavingStaff(false);
    }
  }

  if (!isAuthenticated) {
    return (
      <PublicFeaturePage path="/pharmacy/apply" eyebrow="Pharmacy & Healthcare · Provider verification" title="Apply to offer healthcare on WMPC">
        <div className="rounded-2xl border border-slate-300 bg-white p-6 text-sm text-slate-700">
          <p className="font-extrabold">Sign in with a vendor account</p>
          <p className="mt-1 text-xs">Healthcare applications are tied to a WMPC vendor account so licences, listings and orders stay attributable.</p>
          <div className="mt-3 flex gap-2">
            <Link href="/login?redirect=/pharmacy/apply" className="rounded-lg bg-primary-700 px-4 py-2 text-xs font-bold text-white">Sign in</Link>
            <Link href="/register" className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700">Create a vendor account</Link>
          </div>
        </div>
      </PublicFeaturePage>
    );
  }

  return (
    <PublicFeaturePage
      path="/pharmacy/apply"
      eyebrow="Pharmacy & Healthcare · Provider verification"
      title="Verification for pharmacies, clinics and licensed professionals"
      description="WMPC reviews the licences and permits your provider type requires. Nothing is published and no prescription can be dispensed until every mandatory credential is verified and valid."
      actions={<Link href="/pharmacy" className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 ring-1 ring-slate-300 hover:bg-[#E5E7EB]">Pharmacy home</Link>}
    >
      {loading && <div className="h-24 animate-pulse rounded-2xl bg-slate-100" />}

      {error && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900">
          {error}
          {error.toLowerCase().includes('vendor') && (
            <p className="mt-2">Healthcare onboarding reuses the existing WMPC vendor account. <Link href="/sell" className="font-bold underline">Become a vendor first</Link>.</p>
          )}
        </div>
      )}

      {provider && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">{provider.trading_name || provider.legal_name}</h2>
              <p className="text-[11px] text-slate-600">
                {provider.provider_types.map(providerTypeLabel).join(' · ')} · {provider.registration_country}
              </p>
            </div>
            <div className="text-right">
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                provider.status === 'VERIFIED' ? 'bg-emerald-100 text-emerald-800' : provider.status === 'REJECTED' || provider.status === 'SUSPENDED' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-900'
              }`}>
                {provider.status.replace(/_/g, ' ')}
              </span>
              <p className="mt-1 text-[10px] text-slate-500">{verificationLabel(provider.verification_level)} · {provider.is_published ? 'Publicly listed' : 'Not public'}</p>
            </div>
          </div>

          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-3">
              <h3 className="text-[11px] font-extrabold text-slate-800">Required credentials</h3>
              <ul className="mt-1 space-y-1 text-[11px] text-slate-600">
                {provider.required_credentials.map((requirement) => {
                  const type = requirementType(requirement);
                  const supplied = provider.credentials.find((credential) => credential.credential_type === type);
                  return (
                    <li key={type} className="flex items-center justify-between gap-2">
                      <span>{type.replace(/_/g, ' ').toLowerCase()}</span>
                      <span className={
                        !supplied ? 'text-slate-400'
                          : supplied.status === 'VERIFIED' ? 'font-bold text-emerald-700'
                            : supplied.status === 'REJECTED' || supplied.status === 'EXPIRED' ? 'font-bold text-red-700'
                              : 'font-bold text-amber-700'
                      }>
                        {supplied ? supplied.status.replace(/_/g, ' ').toLowerCase() : 'not submitted'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <h3 className="text-[11px] font-extrabold text-slate-800">Your professional staff</h3>
              {provider.staff.length === 0 ? (
                <p className="mt-1 text-[11px] text-slate-500">No staff recorded. A pharmacist must be attached before prescriptions can be reviewed or dispensed.</p>
              ) : (
                <ul className="mt-1 space-y-1 text-[11px] text-slate-600">
                  {provider.staff.map((member) => (
                    <li key={member.id}>
                      {member.full_name} · {member.staff_role.replace(/_/g, ' ').toLowerCase()}
                      {member.can_review_prescriptions ? ' · reviews prescriptions' : ''}
                      {member.can_dispense ? ' · dispenses' : ''}
                      {!member.is_active ? ' · inactive' : ''}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <button type="button" onClick={submitForVerification} className="mt-3 rounded-lg bg-primary-700 px-4 py-2 text-[11px] font-bold text-white">
            Submit for verification
          </button>
          <p className="mt-1 text-[10px] text-slate-500">
            Submission locks the application for review. Publication happens only after WMPC verifies every mandatory credential.
          </p>
        </section>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-extrabold text-slate-900">{provider ? 'Update business details' : 'Healthcare provider application'}</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-[11px] font-bold text-slate-700">
            Registered legal name
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" value={legalName} onChange={(event) => setLegalName(event.target.value)} />
          </label>
          <label className="text-[11px] font-bold text-slate-700">
            Trading name
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" value={tradingName} onChange={(event) => setTradingName(event.target.value)} />
          </label>
          <label className="text-[11px] font-bold text-slate-700">
            Business registration number
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" value={registrationNumber} onChange={(event) => setRegistrationNumber(event.target.value)} />
          </label>
          <label className="text-[11px] font-bold text-slate-700">
            Regulator (e.g. PCN, NAFDAC, medical council)
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" value={regulatorName} onChange={(event) => setRegulatorName(event.target.value)} />
          </label>
          <label className="text-[11px] font-bold text-slate-700">
            Registration country
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs uppercase" maxLength={2} value={registrationCountry} onChange={(event) => setRegistrationCountry(event.target.value.toUpperCase())} />
          </label>
          <label className="text-[11px] font-bold text-slate-700">
            Operating countries (comma separated)
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs uppercase" value={operatingCountries} onChange={(event) => setOperatingCountries(event.target.value)} />
          </label>
          <label className="text-[11px] font-bold text-slate-700">
            Contact email
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" value={contactEmail} onChange={(event) => setContactEmail(event.target.value)} />
          </label>
          <label className="text-[11px] font-bold text-slate-700">
            Contact phone
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" value={contactPhone} onChange={(event) => setContactPhone(event.target.value)} />
          </label>
        </div>

        <fieldset className="mt-3">
          <legend className="text-[11px] font-bold text-slate-700">Provider types (what you are licenced to do)</legend>
          <div className="mt-1 flex flex-wrap gap-2">
            {PROVIDER_TYPES.map((type) => (
              <label key={type} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-2 py-1 text-[11px] text-slate-700">
                <input
                  type="checkbox"
                  checked={providerTypes.includes(type)}
                  onChange={(event) => setProviderTypes((current) => event.target.checked ? [...current, type] : current.filter((item) => item !== type))}
                />
                {providerTypeLabel(type)}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="mt-3 flex flex-wrap gap-4 text-[11px] text-slate-700">
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={offersDelivery} onChange={(event) => setOffersDelivery(event.target.checked)} /> Offers delivery</label>
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={offersPickup} onChange={(event) => setOffersPickup(event.target.checked)} /> Offers pickup</label>
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={acceptsPrescriptions} onChange={(event) => setAcceptsPrescriptions(event.target.checked)} /> Accepts prescriptions</label>
        </div>

        <label className="mt-3 block text-[11px] font-bold text-slate-700">
          Public summary (shown when verified)
          <textarea className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" rows={2} value={publicSummary} onChange={(event) => setPublicSummary(event.target.value)} />
        </label>

        <button type="button" onClick={apply} disabled={applying} className="mt-3 rounded-lg bg-primary-700 px-4 py-2 text-[11px] font-bold text-white disabled:bg-slate-300">
          {applying ? 'Saving…' : provider ? 'Save business details' : 'Start application'}
        </button>
      </section>

      {provider && (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-extrabold text-slate-900">Licences and permits</h2>
            <p className="mt-1 text-[11px] text-slate-600">Documents are encrypted at rest, accessible only to authorised reviewers, and every review decision is recorded permanently.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-[11px] font-bold text-slate-700">
                Credential type
                <select className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" value={credentialType} onChange={(event) => setCredentialType(event.target.value)}>
                  {CREDENTIAL_TYPES.map((type) => <option key={type} value={type}>{type.replace(/_/g, ' ').toLowerCase()}</option>)}
                </select>
              </label>
              <label className="text-[11px] font-bold text-slate-700">
                Licence / registration number
                <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" value={credentialNumber} onChange={(event) => setCredentialNumber(event.target.value)} />
              </label>
              <label className="text-[11px] font-bold text-slate-700">
                Issuing authority
                <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" value={issuer} onChange={(event) => setIssuer(event.target.value)} />
              </label>
              <label className="text-[11px] font-bold text-slate-700">
                Name on the document
                <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" value={holderName} onChange={(event) => setHolderName(event.target.value)} />
              </label>
              <label className="text-[11px] font-bold text-slate-700">
                Expiry date
                <input type="date" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} />
              </label>
              <label className="text-[11px] font-bold text-slate-700">
                Document (PDF or image)
                <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" className="mt-1 block w-full text-xs" onChange={(event) => setDocumentFile(event.target.files?.[0] ?? null)} />
              </label>
            </div>
            <button type="button" onClick={addCredential} disabled={savingCredential} className="mt-3 rounded-lg bg-primary-700 px-4 py-2 text-[11px] font-bold text-white disabled:bg-slate-300">
              {savingCredential ? 'Uploading…' : 'Submit credential'}
            </button>

            {provider.credentials.length > 0 && (
              <ul className="mt-3 space-y-1 text-[11px] text-slate-700">
                {provider.credentials.map((credential) => (
                  <li key={credential.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                    <span>{credential.credential_type.replace(/_/g, ' ').toLowerCase()}{credential.credential_number ? ` · ${credential.credential_number}` : ''}</span>
                    <span className="flex flex-wrap gap-2">
                      {credential.expires_at && (
                        <span className={credential.expires_in_days != null && credential.expires_in_days < 30 ? 'font-bold text-amber-700' : 'text-slate-500'}>
                          expires {new Date(credential.expires_at).toLocaleDateString()}
                          {credential.expires_in_days != null ? ` (${credential.expires_in_days}d)` : ''}
                        </span>
                      )}
                      <span className="font-bold">{credential.status.replace(/_/g, ' ').toLowerCase()}</span>
                    </span>
                    {credential.rejection_reason && <span className="w-full text-[10px] text-red-700">{credential.rejection_reason}</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-extrabold text-slate-900">Professional staff</h2>
            <p className="mt-1 text-[11px] text-slate-600">Only named, licensed staff with the right permission can review prescriptions or dispense medicines.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-4">
              <label className="text-[11px] font-bold text-slate-700">
                Role
                <select className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" value={staffRole} onChange={(event) => setStaffRole(event.target.value)}>
                  {['PHARMACIST', 'PHARMACY_TECHNICIAN', 'MEDICAL_DIRECTOR', 'DOCTOR', 'NURSE', 'ADMIN'].map((role) => <option key={role} value={role}>{role.replace(/_/g, ' ').toLowerCase()}</option>)}
                </select>
              </label>
              <label className="text-[11px] font-bold text-slate-700 sm:col-span-2">
                Full name
                <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" value={staffName} onChange={(event) => setStaffName(event.target.value)} />
              </label>
              <label className="text-[11px] font-bold text-slate-700">
                Licence number
                <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" value={staffLicence} onChange={(event) => setStaffLicence(event.target.value)} />
              </label>
              <label className="text-[11px] font-bold text-slate-700">
                Licence expiry
                <input type="date" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" value={staffLicenceExpiry} onChange={(event) => setStaffLicenceExpiry(event.target.value)} />
              </label>
              <label className="flex items-center gap-1.5 text-[11px] text-slate-700"><input type="checkbox" checked={canReview} onChange={(event) => setCanReview(event.target.checked)} /> Can review prescriptions</label>
              <label className="flex items-center gap-1.5 text-[11px] text-slate-700"><input type="checkbox" checked={canDispense} onChange={(event) => setCanDispense(event.target.checked)} /> Can dispense</label>
            </div>
            <button type="button" onClick={addStaff} disabled={savingStaff} className="mt-3 rounded-lg bg-primary-700 px-4 py-2 text-[11px] font-bold text-white disabled:bg-slate-300">
              {savingStaff ? 'Saving…' : 'Add staff member'}
            </button>
          </section>
        </>
      )}

      <p className="text-[10px] leading-5 text-slate-500">
        WMPC never marks a provider verified from an application alone. Verification is recorded only after a reviewer has checked each mandatory licence against the
        issuing authority, and it lapses automatically when a licence expires.
      </p>
    </PublicFeaturePage>
  );
}
