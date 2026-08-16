'use client';

import CommerceAssistantChat from '@/components/aiCommerceAssistant/CommerceAssistantChat';

/**
 * Step 191 (Part XVI proper implementation) — AI Commerce Assistant.
 * Grounded conversational commerce assistant: order status, product
 * search/questions, refund policy, loyalty — answered from verified
 * platform data only, with escalation to human agents.
 */
export default function AiCommerceAssistantPage() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-bold">AI Commerce Assistant</h1>
        <p className="text-sm text-gray-500 mt-1">
          Step 191 — order status, product questions, refund policy and loyalty answers, always from verified
          platform data. Escalate to a human agent anytime.
        </p>
      </div>
      <CommerceAssistantChat />
    </div>
  );
}
