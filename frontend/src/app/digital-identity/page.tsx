'use client';
import DigitalIdentityCenter from '@/components/digitalIdentity/DigitalIdentityCenter';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Digital Identity & Credential Platform — Step 182</h1>
      <p className="text-xs text-gray-500">Digital customer/vendor/employee/org IDs, digital certificates, verifiable credentials (VC), decentralized identity (DID) readiness, credential wallets, revocation/expiration, identity federation, trust chains, digital badges. Pure generateDid, credentialStatus, verifyCredentialProof, trustChainScore, walletScopes, revocationId. Reuses Step 177 verification results + Step 167 certificate logic — one credential system.</p>
      <DigitalIdentityCenter />
    </div>
  );
}
