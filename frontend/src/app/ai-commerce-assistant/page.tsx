'use client';
import AiCommerceAssistantChat from '@/components/aiCommerceAssistant/AiCommerceAssistantChat';

export default function AiCommerceAssistantPage() {
  return (
    <div className="p-4 max-w-7xl mx-auto">
      <div className="mb-4">
        <h1 className="text-2xl font-bold">AI Commerce Assistant — Step 191</h1>
        <p className="text-sm text-gray-500 mt-1">
          Intelligent assistant for product discovery, recommendations, order tracking, checkout assistance, and commerce support
        </p>
      </div>
      <AiCommerceAssistantChat />
    </div>
  );
}