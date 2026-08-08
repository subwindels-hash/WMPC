
'use client';
export default function FinancialCrimePage() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Financial Crime Prevention Platform — Step 162</h1>
      <p className="text-xs text-gray-500">AML/KYC/KYB/CDD/EDD/sanctions/PEP/adverse media screening; transaction monitoring, suspicious-activity detection, case management, risk scoring, network analysis, fraud-ring detection, AI behavioral analytics, financial-crime dashboards. Pure sanctionsMatch name/list, pepMatch, adverseMediaMatch riskScore, transactionRiskScore amount/currency/frequency/crossBorder/roundAmount, networkRiskScore relatedUsers/sameDevice/sameIp/sameAddress.</p>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4"><h4 className="font-semibold text-sm">Compliance Checks + AML Monitoring + Suspicious Activities + Cases + Risk Scoring + Network Analysis + Fraud Ring Detection</h4><div className="text-xs text-gray-500 mt-2">ComplianceCheck user_id/check_type KYC/KYB/AML/SANCTIONS/PEP/ADVERSE_MEDIA/status PENDING/IN_PROGRESS/PASSED/FAILED/REVIEW/provider/reference/result/risk_level LOW/MED/HIGH/CRITICAL, AmlTransactionMonitoring user_id/transaction_id/amount/currency/risk_score/status FLAGGED/CLEARED, SuspiciousActivityReport type money_laundering/fraud/sanctions/pep/adverse_media/description/status OPEN/INVESTIGATING/CLOSED/ESCALATED/risk_level, FinancialCrimeCase case_number/check_id/status OPEN/INVESTIGATING/RESOLVED/CLOSED/priority, RiskScoring user_id unique/score/factors/level, NetworkAnalysis related_user_ids/relationship_type same_device/same_ip/same_address/family/business/risk_score, FraudRingDetection ring_id/member_user_ids/pattern/confidence.</div></div>
        <div className="border rounded p-4 bg-red-50 dark:bg-red-900/10"><h4 className="font-semibold text-sm">AI Behavioral Analytics + Dashboards</h4><div className="text-xs text-gray-600 mt-1">Transaction monitoring amount/currency/risk_score, suspicious-activity detection, case management, risk scoring kyc/aml/sanctions/pep/adverse_media/transaction/behavior/network, network analysis, fraud-ring detection, AI behavioral analytics, financial-crime dashboards. Reuses ComplianceCheck/FraudAlert/SecurityEvent/RiskScore.</div></div>
      </div>
    </div>
  );
}
