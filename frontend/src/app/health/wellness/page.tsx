'use client';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import HealthServiceBrowser from '@/components/health/HealthServiceBrowser';
export default function WellnessPage() {
  return (
    <PublicFeaturePage path="/health/wellness" eyebrow="WMPC Health · Wellness" title="Health & wellness programmes" description="Programmes from verified providers — enrolment is a booking with the provider delivering the programme. WMPC does not run medical programmes itself.">
      <HealthServiceBrowser endpoint="/pharmacy/wellness" emptyText="No wellness programmes are listed for this country yet. Verified providers can add wellness programmes from their provider dashboard." />
    </PublicFeaturePage>
  );
}
