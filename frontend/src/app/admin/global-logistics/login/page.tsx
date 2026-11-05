import PortalLoginForm from '@/components/auth/PortalLoginForm';

export default function LogisticsCountryLogin() {
  return <PortalLoginForm portalRole="LOGISTICS_COUNTRY_ADMIN" title="Logistics country administrator sign in" description="Access the countries assigned to your account." />;
}
