'use client';
import FormBuilder from '@/components/formsBuilder/FormBuilder';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Forms & Workflow Builder — Step 174</h1>
      <p className="text-xs text-gray-500">Drag-drop form builder, dynamic/conditional forms, file uploads, e-signatures, approval workflows, multi-step forms, validation rules, templates, AI form generation, workflow integration. Pure validateSubmission, evaluateConditional, validateFieldValue, multiStepProgress, aiGenerateForm. E-signatures reuse Step 184 CLM; approvals wire to Workflow Step 139.</p>
      <FormBuilder />
    </div>
  );
}
