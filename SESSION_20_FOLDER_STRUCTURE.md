# Session 20 — Commerce Operating System & Enterprise Intelligence (Steps 181–190) — Folder/File Structure (created/modified)

**Global Rule Compliance:** structure shown before code. Session 20 = 10 vertical slices (schema + service + controller + routes + deep-UI manager + tests per step), all additive, deployable after every step. Existing placeholders (`AiAgent`/`AiAgentTask`/`DigitalIdentity`/`Contract`/`CommandCenterDashboard`/`OperationalAlert`) extended, never replaced.

## 1. Backend — Prisma schema (additive, 487 → 533 models)

| Step | New models | Purpose |
|---|---|---|
| 181 AI Agent OS | `AiAgentDepartment` (routing_intents, lead_agent_id), `AiAgentMemory` (SHORT/LONG, importance 1-10, expires_at), `AiAgentTool` (permissions JSON, is_enabled), `AiAgentSession` (session_key unique, shared context, participants, HANDED_OFF), `AiAgentPromptVersion` (version + prompt + is_active), `AiAgentPermission` (agent+resource+action unique), `AiAgentMetric` (period/tasks/avg_latency_ms/success_rate/cost_units) | Dynamic registry/orchestration/memory/tools/sessions/versions/permissions/health — the OS the v4.8 workforce + AI-SOC run on |
| 182 Digital Identity | `DigitalCredential` (identity_id FK, VALID/REVOKED/EXPIRED), `VerifiableCredential` (revocation_id unique, proof JSON), `CredentialWallet` (user_id unique), `TrustChain` (root/issuer/subject/depth/trust_score) | VC lifecycle + DID readiness + credential wallets + trust chains |
| 183 EAM | `Asset` (8 types, status, value, depreciation_rate, lifecycle_stage), `AssetAssignment` (condition NEW→DAMAGED), `AssetMaintenance` (PREVENTIVE/CORRECTIVE, cost/vendor), `AssetDepreciation` (STRAIGHT_LINE/DECLINING), `AssetAudit` (findings JSON) | Physical/IT/software/vehicles/warehouses/buildings/equipment/licenses |
| 184 CLM | `ContractClause` (7 categories, is_standard), `ContractVersion` (contract+version unique), `ContractApproval` (multi-level), `ContractObligation` (5 types, OVERDUE), `ContractRenewal` (AUTO/MANUAL, notice_days) | Authoring/clause library/versioning/approvals/renewals/obligation tracking |
| 185 MDM | `MdmRecord` (10 master entities, golden_fields, external_refs, quality_score), `MdmDuplicate` (similarity, matched_fields), `MdmMergeRequest` (PENDING→COMPLETED), `MdmQualityScore` (4 dimensions) | Golden records + dedupe + merging + stewardship |
| 186 Policy Mgmt | `PolicyVersion` (policy FK to governance_policies, unique per policy), `PolicyApproval` (chains), `PolicyEnforcement` (rule/enforced/result), `ComplianceDashboard` (period unique), `EvidenceItem` (DAM URLs) | Compliance center layer over Step 180 policy master + Step 151 DAM evidence repo |
| 187 Content Intelligence | `ContentAsset` (type/hash/brand/copyright_owner/license), `ContentTag` (confidence, ai|human), `ContentClassification` (ocr|speech|rules), `TranscodeJob` (format/resolution/progress) | AI tagging/OCR/STT/transcoding/brand library/copyright |
| 188 Real-Time Collab | `Workspace` (TEAM/PROJECT/DEPARTMENT), `WorkspaceMember` (roles, unique), `CollaborationSession` (5 types, recording_url), `CollaborationMessage` (TEXT/FILE/SIGNAL), `Whiteboard` (board_data), `MeetingNote` (AI_SUMMARY/TRANSCRIPT/ACTION_ITEM) | Internal enterprise collaboration (distinct from Step 126) |
| 189 Edge & Offline | `EdgeDevice` (POS/MOBILE/KIOSK/BRANCH/GATEWAY, sync_mode), `EdgeCache` (device+entity unique), `OfflineQueue` (operation/payload/retries), `SyncConflict` (local/remote payloads + resolution) | Offline-first POS/mobile, edge sync, conflict resolution, bandwidth optimization |
| 190 Command Center | `CommandCenterWidget` (KPI/CHART/HEATMAP/FEED/ALERT_LIST/MAP), `CommandExecution` (command_text/intent/target_module/params/status) | Natural-language command interface routed via Step 181 Agent OS + widget layer |

All FK to product/order/user are ON DELETE CASCADE; no FK from existing tables to new; backward compatible. Schema valid via WASM parser ✅ (stub-engine offline fallback), client generated.

## 2. Backend — services (10 NEW files)

| File | Pure helpers (testable, no DB) | Prisma wrappers |
|---|---|---|
| `aiAgentOs.service.ts` | **buildCustomerCareRoster (200 fixed-identity agents, 9 departments, languages/escalation)**, routeToAgent (intent→department, confidence), agentHealthScore (HEALTHY/DEGRADED/UNHEALTHY), memoryRecall (keyword+importance), validateAgentPermission (exact + wildcard), taskCost, supervisorReview (max length + banned terms), cosineSimilarity, **visualProductDiscovery (lookalike/cheaper/premium/different_color)** | createDepartment, listDepartments, addMemory, listMemories, addTool, listTools, openSession, handoffSession (shared context), addPromptVersion, grantPermission, recordMetric, registerCustomerCareWorkforce (upserts 200) |
| `digitalIdentity.service.ts` | generateDid (did:wmpc:…), credentialStatus, verifyCredentialProof, trustChainScore (0.9^depth decay), walletScopes, revocationId | createCredential, listCredentials, issueVerifiableCredential, listVerifiableCredentials, revokeCredential, upsertWallet, addTrustChainEntry |
| `enterpriseAsset.service.ts` | assetLifecycle (AVAILABLE/ASSIGNED/IN_MAINTENANCE/MAINTENANCE_OVERDUE/RETIRED), maintenanceDue, straightLineDepreciation, assetUtilization, auditScore | createAsset, listAssets, assignAsset, scheduleMaintenance, listMaintenance, recordDepreciation, conductAudit |
| `contractLifecycle.service.ts` | clauseCoverage, contractRiskScore (expiry + overdue obligations + high value), renewalNoticeWindow (NONE/RENEW/NOTICE/EXPIRED), obligationStatus | addClause, listClauses, versionContract, listVersions, addApproval, listApprovals, addObligation, listObligations, scheduleRenewal, listRenewals |
| `masterData.service.ts` | similarityScore (Jaccard), duplicateCandidate (≥70%), qualityScore, mergePlan (conflict flags), recordStewardship (ENRICH/REVIEW/MERGE_CANDIDATE/NO_ACTION) | createMdmRecord, listMdmRecords, recordDuplicate, listDuplicates, createMergeRequest, approveMerge (promotes golden fields + closes duplicates), updateQuality |
| `policyManagement.service.ts` | policyEffective, enforcementCheck, approvalChain, evidenceChain, complianceSummary, aiComplianceAssistant (violations → recommendation + confidence) | createPolicyVersion, listPolicyVersions, addPolicyApproval, listPolicyApprovals, recordEnforcement, listEnforcements, upsertComplianceDashboard, attachEvidence, listEvidence |
| `contentIntelligence.service.ts` | contentTypeByExtension, tagConfidence, classificationScore, transcodeProgress, copyrightCheck, moderationFlag | registerContentAsset, listContentAssets, tagAsset, listTags, classifyAsset, listClassifications, createTranscodeJob, listTranscodeJobs |
| `collaboration.service.ts` | workspacePermission (role matrix), sessionTypeValid, messageSanitize (max 4000), presenceState, aiMeetingSummary (action keywords) | createWorkspace, listWorkspaces, addWorkspaceMember, listWorkspaceMembers, openSession, sendMessage, listMessages, createWhiteboard, listWhiteboards, addMeetingNote, listMeetingNotes |
| `edgeOffline.service.ts` | syncStrategy (IMMEDIATE/BATCH/DEFERRED), conflictResolution (LOCAL_WINS/REMOTE_WINS/MERGED/MANUAL), queueBackoff (2^retries capped 60s), bandwidthOptimization (per connection), cacheFreshness | registerDevice, listDevices, upsertCache, enqueueOperation, listQueue, markSynced, openConflict, resolveConflict |
| `commandCenter.service.ts` | **parseCommand (17 NL phrases → intents)**, **routeIntent (→ existing module endpoints)**, alertSeverityScore (GREEN/AMBER/RED), widgetLayout (HEATMAP/MAP 2-col), executiveSummary | addWidget, listWidgets, executeCommand (records CommandExecution), listExecutions |

## 3. Backend — controllers + routes (10 NEW pairs) + mounts in `routes/index.ts`

| Mount prefix | Key endpoints (all `authenticate`; writes ADMIN/SUPER_ADMIN where sensitive) |
|---|---|
| `/ai-agents` | POST/GET departments, POST memories, GET agents/:id/memories, POST tools, POST sessions (+ :id/handoff), POST prompt-versions, POST permissions, POST metrics, **POST customer-care-workforce** |
| `/digital-identity` | POST credentials, GET identities/:id/credentials, POST verifiable-credentials (+ :id/revoke), GET users/:id/verifiable-credentials, POST wallets, POST trust-chains |
| `/enterprise-assets` | POST/GET assets, POST assets/:id/assign, POST/GET maintenance, POST depreciation, POST audits |
| `/contracts-clm` | POST clauses, GET contracts/:id/clauses, POST versions, POST approvals, GET contracts/:id/approvals, POST obligations, GET contracts/:id/obligations, POST/GET renewals |
| `/master-data` | POST/GET records, POST/GET duplicates, POST merge-requests (+ :id/approve), POST quality |
| `/policies` | POST versions, GET policies/:id/versions, POST approvals, GET policies/:id/approvals, POST/GET enforcements, POST compliance-dashboard, POST evidence, GET policies/:id/evidence |
| `/content-intelligence` | POST/GET assets, POST tags, GET assets/:id/tags, POST classifications, POST/GET transcode-jobs |
| `/collaboration` | POST/GET workspaces, POST members, GET workspaces/:id/members, POST sessions, POST messages, GET sessions/:id/messages, POST whiteboards, POST notes |
| `/edge` | POST/GET devices, POST cache, POST/GET queue, POST queue/:id/synced, POST conflicts (+ :id/resolve) |
| `/command-center` | POST widgets, GET dashboards/:id/widgets, **POST commands (NL → route)**, GET commands |

Existing `/commerce-os` (agents/identities/contracts/dashboards/alerts) untouched and compatible.

## 4. Frontend — 10 deep-UI managers + 10 route pages

| Component | Page | Live API wiring |
|---|---|---|
| `aiAgents/AiAgentOsConsole.tsx` | `/ai-agents` | registry + departments + memories + **deploy 200-agent workforce** + intent routing + fleet health + **visual product discovery demo** |
| `digitalIdentity/DigitalIdentityCenter.tsx` | `/digital-identity` | DIDs + credentials + VC issuance/revocation + trust chain + proof check |
| `enterpriseAsset/EnterpriseAssetManager.tsx` | `/enterprise-assets` | asset register + maintenance scheduling + depreciation calc |
| `contractLifecycle/ContractLifecycleManager.tsx` | `/contracts-clm` | contracts + clauses + obligations + risk + renewal window |
| `masterData/MasterDataManager.tsx` | `/master-data` | golden records + Jaccard dedupe + quality + merge |
| `policyManagement/PolicyManagementCenter.tsx` | `/policies` | policies + versions + evidence + enforcement + AI compliance assistant |
| `contentIntelligence/ContentIntelligenceManager.tsx` | `/content-intelligence` | asset register + AI tagging + transcode + moderation + copyright |
| `collaboration/CollaborationManager.tsx` | `/collaboration` | workspaces + sessions + messages + AI meeting summary + permissions |
| `edgeOffline/EdgeOfflineManager.tsx` | `/edge` | devices + offline queue + sync strategy + conflict resolution + bandwidth |
| `commandCenter/CommandCenter.tsx` | `/command-center` | **NL command execution** + alerts + health score + dashboards |

Each manager embeds client-side mirrors of the pure helpers kept 1:1 with the backend services (verified by the test suite).

## 5. Tests

| File | Action | Why |
|---|---|---|
| `backend/tests/session20Expanded.test.ts` | **NEW** | 40 pure-helper tests across all ten Steps 181–190 against actual service exports (no DB): 200-agent roster (9 departments, languages, escalation), intent routing + confidence, agent health thresholds, memory recall, permission wildcards, task cost, supervisor review, cosine similarity + visual discovery match types; DID format/proof/trust-chain decay/revocation; asset lifecycle/maintenance/depreciation/utilization/audit; clause coverage/risk score/renewal window/obligation overdue; Jaccard dedupe/quality/merge/stewardship; policy effectiveness/enforcement/approval chains/evidence/compliance/AI assistant; content type/tag confidence/transcode/copyright/moderation; workspace permission matrix/message sanitize/presence/AI summary; sync strategy/conflict resolution/backoff/bandwidth/cache freshness; command parsing/routing/alert severity/widget layout/executive summary. |

## 6. Docs

| File | Action | Why |
|---|---|---|
| `SESSION_20_FOLDER_STRUCTURE.md` | **NEW** | This file — structure + rationale per Global Rules. |
| `SESSION_TRACKER.md` | EDIT | Header status → Session 20 complete; Future Sessions row 20 (533 models / 63 enums, 523 tests). |
| `ARCH_DECISION_LOG.md` | EDIT | Session 20 entry appended. |

## Verification (final)

- `cd backend && npm run build` — tsc ✅
- `cd backend && npm test` — **523 passing (48 files)**, +40 new
- `cd frontend && npm run build` — Next.js build ✅, 124 static pages incl. all 10 new routes
- `npm run typecheck` + `npm run lint` (root orchestrator) ✅ (0 errors)
