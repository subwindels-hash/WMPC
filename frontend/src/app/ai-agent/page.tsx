import WmpcAiAgent from '@/components/aiAgent/WmpcAiAgent';

export default function AiAgentPage() {
  return <main className="mx-auto max-w-6xl space-y-5 p-6">
    <div><h1 className="text-2xl font-bold">WINDELS Marketplace Community AI Agent</h1><p className="mt-1 text-sm text-gray-600">A native operational agent powered by WMPC-managed inference, authorized data, tools, workflows, and specialist agents.</p></div>
    <WmpcAiAgent />
  </main>;
}
