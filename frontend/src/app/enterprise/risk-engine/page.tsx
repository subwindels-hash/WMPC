'use client';

export default function EnterpriseRiskEnginePage() {
  return (
    <div className="container mx-auto p-4">
      <h1 className="text-3xl font-bold mb-6">Fraud, Risk & Trust Engine</h1>
      <p className="text-lg text-gray-600 mb-6">
        Manage and configure rules for detecting and mitigating fraud, assessing risk, and
        maintaining trust across the marketplace.
      </p>

      <div className="bg-white rounded-lg shadow-md p-6 mb-6">
        <h2 className="text-xl font-semibold mb-4">Risk Scoring & Rules</h2>
        <p className="text-gray-600 mb-2">
          Define rules for monitoring various risk factors such as payment fraud, account takeover,
          and suspicious vendor behavior. Configure risk scoring thresholds.
        </p>
        {/* Placeholder Link */}
        <p className="text-blue-600 hover:underline font-medium">Manage Risk Rules →</p>
      </div>

      <div className="bg-white rounded-lg shadow-md p-6 mb-6">
        <h2 className="text-xl font-semibold mb-4">Transaction Monitoring</h2>
        <p className="text-gray-600 mb-2">
          Review suspicious activities, high-risk transactions, and automated attacks.
          Take actions such as flagging, holding, or rejecting transactions.
        </p>
        {/* Placeholder Link */}
        <p className="text-blue-600 hover:underline">View Transaction Alerts →</p>
      </div>

      <div className="bg-white rounded-lg shadow-md p-6">
        <h2 className="text-xl font-semibold mb-4">Trust & Compliance</h2>
        <p className="text-gray-600 mb-2">
          Ensure compliance with regulations and maintain a trustworthy marketplace environment.
          Manage policies related to account security and data protection.
        </p>
        {/* Placeholder Link */}
        <p className="text-blue-600 hover:underline">Trust Policies →</p>
      </div>
    </div>
  );
}
