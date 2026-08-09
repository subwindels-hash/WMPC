'use client';
import SecretsManager from '@/components/secretsKeyManagement/SecretsManager';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Secrets & Key Management Platform — Step 175</h1>
      <p className="text-xs text-gray-500">Secrets vault, encryption keys, certificate management, HSM/cloud KMS integration, automatic secret/certificate rotation, API key management, signing keys, encryption policies, access auditing. Pure encryptSecret/decryptSecret (AES-256-GCM), generateApiKey, rotationDue, nextRotationDate, certificateStatus, policyCompliant. Reuses Session 3 HMAC signing + Step 170 cryptoAgility — no new KMS.</p>
      <SecretsManager />
    </div>
  );
}
