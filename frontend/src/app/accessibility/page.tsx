'use client';
import AccessibilityFramework from '@/components/accessibilityFramework/AccessibilityFramework';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Accessibility & Inclusive Design Framework</h1>
      <p className="text-xs text-gray-500">Step 263 — WCAG 2.2 AA, keyboard nav, screen reader, high-contrast themes, reduced motion, adjustable font sizes, color-blind accessibility, captions/transcripts, focus indicators, accessible forms/charts, voice-nav readiness, AI accessibility assistant, automated testing, audit reports. Pure auditScore, wcagRuleList, aiAccessibilityAssistant, colorBlindSafe. Extends AccessibilityAudit (Session 16).</p>
      <AccessibilityFramework />
    </div>
  );
}
