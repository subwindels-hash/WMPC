'use client';
import ConsentCenter from '@/components/consentPrivacy/ConsentCenter';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Consent & Privacy Preference Center — Step 172</h1>
      <p className="text-xs text-gray-500">Cookie/marketing/email/SMS/push/WhatsApp/AI-personalization/data-sharing consent; consent history/versioning, preference center, privacy dashboard, self-service export/deletion requests, consent audit trail. Pure consentValid, canGrant/revokeAllowed, grantSummary, privacyRequestStatus. Retention/right-to-access mechanics remain owned by Data Governance Step 147.</p>
      <ConsentCenter />
    </div>
  );
}
