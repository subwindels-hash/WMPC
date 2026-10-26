'use client';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import HealthServiceBrowser from '@/components/health/HealthServiceBrowser';
export default function ConsultationsPage() {
  return (
    <PublicFeaturePage path="/health/consultations" eyebrow="WMPC Health · Consultations" title="Consultations & appointments" description="Book consultations with verified, independently licensed doctors, clinics and pharmacists. Virtual visits are offered only where telehealth is legally enabled.">
      <HealthServiceBrowser endpoint="/pharmacy/services" emptyText="No consultation services are listed for this country yet. Verified providers can apply to offer consultations." />
    </PublicFeaturePage>
  );
}
