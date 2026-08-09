# Session 19 — Platform Intelligence, Governance & Experience (Steps 171–180) + Session 20 — Commerce Operating System & Enterprise Intelligence (Steps 181–190) — PLAN

**Status:** 🟡 PLANNED — awaiting explicit confirmation before any code (Global Rules: wait for confirmation between sessions; Session 18 is complete).
**Predecessor state:** 449 models / 63 enums, 430 tests (46 files), backend + frontend builds green, 91+ routes.
**Existing placeholders in schema (to expand, NOT to replace):** `CalendarEvent` (Step 173), `DynamicForm`/`FormSubmission` (Step 174), `SecretEntry` (Step 175), `AiAgent`/`AiAgentTask` (Step 181), `DigitalIdentity` (Step 182), `Contract` (Step 184), `CommandCenterDashboard`/`OperationalAlert` (Step 190), plus `intelligence.service.ts` (Steps 171/174 preview: scheduling conflict, form validation, secret encryption) and `commerceOS.service.ts` (Step 184 preview: contract expiry) already mounted at `/intelligence` and `/commerce-os`.

---

## Part A — Session 19: Platform Intelligence, Governance & Experience (Steps 171–180)

### Step 171 — Search Intelligence Platform (doubles as AI Knowledge Base, v4.7 merge)
- **Reuse:** existing `search.service.ts` + PostgreSQL-backed abstraction (Session 3), Knowledge Graph Step 159 semantic search, voice/image/barcode/QR from Session 3/14, GeoIP.
- **Add:** SearchIndex/SearchSynonym/SearchSuggestion/SavedSearch/SearchAnalytics models; full-text + semantic/hybrid ranking helpers; NL enterprise search across documents (Step 151), contracts (Step 184), policies (Step 186), conversations (Step 126/188), tickets (Step 145) via existing owners — **no new entity tables**.
- **UI:** `/search-intelligence` SearchIntelligenceManager (query + autocomplete + facets + analytics + merchandising).

### Step 172 — Consent & Privacy Preference Center
- **Add:** ConsentRecord/ConsentVersion/PrivacyRequest models; consent state machine, versioning, export/deletion request workflow (reuses Data Governance Step 147 retention/right-to-access), audit trail.
- **UI:** `/consent-center` ConsentCenter.

### Step 173 — Scheduling & Calendar Platform (expand `CalendarEvent`)
- **Reuse:** Step 174 calendar refs, Step 174 Scheduling from Session 19 planning (already flagged in CLAUDE.md), Appointment Bookings Step 129 sub-module, Notification Center reminders.
- **Add:** CalendarEvent/CalendarResource/CalendarAvailability/RecurringRule/CalendarSync; availability + timezone + recurring + AI scheduling assistant (Agent OS intent).
- **UI:** `/calendar` CalendarPlatform (week view + booking + availability + capacity).

### Step 174 — Forms & Workflow Builder (expand `DynamicForm`/`FormSubmission`)
- **Reuse:** Workflow Engine Step 139, `intelligence.service.ts` validateSubmission, e-signature via Step 184 CLM.
- **Add:** FormTemplate/DynamicForm (fields JSON, conditional logic, validation rules, multi-step)/FormSubmission; AI form generation (Copilot Step 137); approval wiring to workflow nodes.
- **UI:** `/forms-builder` FormBuilder.

### Step 175 — Secrets & Key Management Platform (expand `SecretEntry`)
- **Reuse:** key management from Session 3 payment HMAC/signing, Step 170 FutureCryptography, Secrets Step 175 placeholder, observability Step 148.
- **Add:** SecretEntry/EncryptionKey/CertificateEntry/RotationPolicy; auto-rotation scheduling (BullMQ), API-key mgmt, encryption policies, access auditing.
- **UI:** `/secrets` SecretsManager (vault + keys + certs + rotation).

### Step 176 — FinOps & Cost Intelligence Platform
- **Reuse:** Wallet/Ledger double-entry, BI Step 138 dashboards, observability metrics Step 148, tenant usage Step 158.
- **Add:** CostItem/CostForecast/BudgetAlert/FinOpsDashboard; per-service/AI-model/storage/API/database/network cost analysis, CAC/ROI, vendor profitability, forecast + alerts.
- **UI:** `/finops` FinOpsDashboard.

### Step 177 — Identity Verification Marketplace
- **Reuse:** KYC/KYB Step 162 checks, 2FA Session 3, provider abstraction pattern from `nigeria-providers/`.
- **Add:** VerificationProvider/VerificationAttempt/VerificationDocument; multi-provider failover/comparison/cost optimization/health + AI recommendations; gov ID/face/liveness/AML screening orchestration.
- **UI:** `/identity-verification` IdentityVerificationMarketplace.

### Step 178 — Trust & Reputation Platform
- **Reuse:** review/rating systems, dispute history, vendor SLA scoring, community reputation Step 168.
- **Add:** TrustScore (customer + vendor dimensions), TrustFactor/TrustAdjustment/TrustAuditLog; AI continuous scoring with explainability.
- **UI:** `/trust-reputation` TrustReputationCenter.

### Step 179 — Experimentation & Feature Optimization Platform
- **Reuse:** Feature Flags Step 153 (canary/percentage/kill switch), A/B tests Step 142 CMS, BI stats.
- **Add:** Experiment/ExperimentVariant/ExperimentMetric/ExperimentDashboard; statistical analysis, auto-rollback, AI experiment recommendations.
- **UI:** `/experiments` ExperimentationCenter.

### Step 180 — Metadata, Governance & Architecture Repository
- **Reuse:** ADR Step 170, ARCH_DECISION_LOG discipline, Data Governance Step 147, Business Rules Step 159.
- **Add:** MetadataSchema/MetadataField/ArchitectureDecision(expand)/GovernancePolicy/Sop/ComplianceChecklist/RiskRegister/TechnologyRadar; DDD domain map, bounded contexts, glossary, standards, CAB workflows.
- **UI:** `/governance-repository` GovernanceRepository.

---

## Part B — Session 20: Commerce Operating System & Enterprise Intelligence (Steps 181–190)

### Step 181 — AI Agent Operating System (expand `AiAgent`/`AiAgentTask`) — **incl. v4.8 200 AI Customer Care Agents & Visual Product Discovery**
- **Reuse:** Agent OS semantics already present in aiCopilot (Step 137), AI-SOC (Step 127 — treated as a specialization on this OS, not a separate framework), workflow AI-decision nodes (Step 139), AiModelManager (Step 149).
- **Add:** AgentRegistry/AgentVersion/AgentPromptVersion/AgentMemory/AgentTool/AgentPermission/AgentSession/AgentMetric; registry/discovery/lifecycle/scheduling/orchestration, agent-to-agent comms, shared context, human-in-the-loop approval, safety guardrails, audit logs.
- **v4.8 specialization (NOT a new framework):** 200 fixed-identity, permission-scoped Customer Care agents across departments (Marketplace Support, Product Specialists, Order/Payment/Vendor/Affiliate/Event/Travel Support, Dispute & Escalation), auto-routed by intent detection, always labeled AI, escalation via agent-to-agent comms + shared context; **visual product discovery** = image upload → image analysis + similarity search on existing embeddings (Step 171) + product media (Step 129) → ranked lookalike/cheaper/premium/different-color alternatives; supervisory layer for routing quality/hallucinations; analytics via BI Step 138.
- **UI:** `/ai-agents` AgentOsConsole (registry + fleet health + memory + tools + the 200-agent workforce) + `/ai-agents/customer-care` CustomerCareWorkforce.

### Step 182 — Digital Identity & Credential Platform (expand `DigitalIdentity`)
- **Reuse:** Step 177 verification results, Step 167 certificates, Step 181 agent identity.
- **Add:** DigitalIdentity/DigitalCredential/VerifiableCredential/CredentialWallet/TrustChain; VC issuance/revocation/expiry, DID readiness, digital badges.

### Step 183 — Enterprise Asset Management (EAM)
- **Add:** Asset/AssetAssignment/AssetMaintenance/AssetDepreciation/AssetAudit; hardware/IT/software/vehicles/warehouses; preventive maintenance scheduling (reuses Step 173 calendar).

### Step 184 — Contract Lifecycle Management (expand `Contract`)
- **Reuse:** `commerceOS.service.ts` isContractExpired, Step 165 ContractManagement, Step 151 DAM, e-signature from Step 174 forms.
- **Add:** Contract/ContractClause/ContractVersion/ContractApproval/ContractObligation/ContractRenewal; AI drafting (Copilot), clause library, negotiation tracking, renewal/obligation tracking, risk scoring.

### Step 185 — Master Data Management (MDM)
- **Reuse:** golden records over existing Customer/Vendor/Product/Category/Brand/Supplier masters.
- **Add:** MdmRecord/MdmDuplicate/MdmMergeRequest/MdmQualityScore; duplicate detection/merging, stewardship, validation, lineage to ERP/CRM sync (Step 144).

### Step 186 — Policy Management Platform (Enterprise Audit & Compliance Center, v4.7 merge)
- **Reuse:** Step 180 governance repo, Step 147 compliance, Step 151 DAM evidence, Step 137 AI compliance summaries, Step 229 Security Repository (future), Step 270 Charter (future).
- **Add:** Policy/PolicyVersion/PolicyApproval/PolicyEnforcement/ComplianceDashboard/EvidenceItem; compliance dashboards + evidence repo + approval chains + AI compliance assistant.

### Step 187 — Content Intelligence Platform
- **Reuse:** Step 151 DAM, CMS Step 142, AI tagging from AiModel, moderation Step 74.
- **Add:** ContentAsset/ContentTag/ContentClassification/TranscodeJob; AI image/video tagging, OCR, speech-to-text, transcoding, brand asset libraries, CDN optimization, copyright tracking.

### Step 188 — Real-Time Collaboration Platform (internal, distinct from customer-facing Step 126)
- **Reuse:** Socket.io infra (Step 3/20), Notification Center delivery, Step 126 messaging primitives, meeting recording via Step 187.
- **Add:** Workspace/WorkspaceMember/CollaborationSession/CollaborationMessage/Whiteboard/MeetingNote; team chat, voice/video, screen share, shared whiteboards, presence/cursors, AI summaries + translation/live captions.

### Step 189 — Edge Computing & Offline Platform
- **Add:** EdgeDevice/EdgeCache/OfflineQueue/SyncConflict; offline-first mobile + offline POS, edge sync, conflict resolution, background sync, bandwidth optimization.

### Step 190 — Command Center & Global Operations Console (expand `CommandCenterDashboard`/`OperationalAlert`) — v4.7 AI Command Center merge
- **Reuse:** BI Step 138 KPIs, Observability Step 148, Fraud Step 10, AI-SOC Step 127, Digital Twin Step 160, Notification Center, **and routes natural-language commands via Step 181 Agent OS** ("show declining vendors", "freeze account", "generate revenue report"…).
- **Add:** CommandCenterDashboard/OperationalAlert (already placeholder) + CommandCenterWidget/CommandExecution; real-time dashboards + predictive alerts + executive cockpit.
- **UI:** `/command-center` CommandCenter.

---

## Part C — Sequencing & Rules

1. **Vertical slices:** each step = schema (additive) + service (pure helpers first) + controller + routes + deep-UI manager + tests, deployable after every step.
2. **Additive migrations only:** no FK from existing tables to new; all new tables `ON DELETE CASCADE` where FK to product/order/user; safe to drop; backward compatible.
3. **Reuse matrix enforced** (no second billing/calendar/streaming/messaging/certificate/ledger/search stack): billing→Wallet/Escrow (Section 16), calendar→Step 173, streaming→LiveStream Step 20, messaging→Step 126/188, certificates→Step 167, ledger→Step 8–9, search→Step 171, agents→Step 181, compliance dashboards→Step 186, command parsing→Step 181 Agent OS.
4. **Known spec gaps:** Part XVI Steps 191–200 and Part XXI Steps 271–280 are undefined in the spec — NOT invented; flagged to product owner before any attempt.
5. **Global Rules:** folder/file structure shown before code for Session 19; Architecture Decision Log appended at end of each session; wait for explicit confirmation before Session 19 code.
6. **v4.7/v4.8 merges** (AI Knowledge Base 171, Policy Platform 186, Command Center 190, AI Agent Marketplace → Step 247, 200 AI Customer Care Agents + Visual Product Discovery → Step 181, external gift card payments → Step 290): built inside the documented home steps, never as new parts/sessions/parallel systems.
