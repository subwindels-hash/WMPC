'use client';
import FinancialCrimeDashboard from '@/components/financialCrime/FinancialCrimeDashboard';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Financial Crime Prevention Platform — Step 162 (Batch 2 deep)</h1>
      <p className="text-xs text-gray-500">AML/KYC/KYB/CDD/EDD/sanctions/PEP/adverse media screening; transaction monitoring, suspicious-activity detection, case management, risk scoring, network analysis, fraud-ring detection, AI behavioral analytics, financial-crime dashboards. Pure sanctionsMatch/pepMatch/adverseMediaMatch/transactionRiskScore/networkRiskScore.</p>
      <FinancialCrimeDashboard />
    </div>
  );
}
