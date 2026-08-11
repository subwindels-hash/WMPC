#!/bin/bash

# Script to add tenant_id to all unfinished models (models without tenant_id)
# This script identifies models without tenant_id and adds it with proper indexing

SCHEMA_FILE="/home/user/SHOP/backend/prisma/schema.prisma"
TMP_FILE="/tmp/schema-with-tenant.tmp"

# Models that already have tenant_id (from GAP_ANALYSIS.md - 125 models)
# We'll skip these
FINISHED_MODELS=(
  "User" "VendorProfile" "Order" "OrderItem" "Wallet" "WalletLedger" "EscrowLedger" "DigitalAsset" "ProductMedia"
  "Conversation" "ConversationParticipant" "ChatMessage" "ChatAttachment" "Notification" "NotificationInbox"
  "AnalyticsEvent" "BiReport" "ApiAnalytics" "ProductAnalytics"
  "AffiliateProgram" "AffiliateLink" "AffiliateReferral" "AffiliatePayout" "CommissionRule" "CommissionRecord"
  "SubscriptionPlan" "UserSubscription" "SubscriptionInvoice" "PaymentTransaction"
  "GiftCardTemplate" "GiftCardBatch" "GiftCard" "GiftCardLifecycleEvent" "GiftCardListing" "GiftCardDistribution"
  "GiftCardRedemption" "CorporateGiftCardProgram" "GiftCardSecurityCheck" "AiGiftCardRecommendation" "GiftCardAnalytics"
  "GiftCardProvider" "ExternalGiftCardOrder" "GiftCardMerchantOnboarding"
  "AiAgent" "AiAgentTask" "AiAgentSession" "AiAgentMemory" "AiAgentDepartment" "AiAgentTool" "AiAgentPromptVersion"
  "AiAgentPermission" "AiAgentMetric" "AiAgentProfile" "SupportTicket" "ConversationReport" "InvestigationCase"
  "CustomerCareConversation" "EscalationCase" "CustomerCareAnalytics" "AgentSupervisionEvent"
  "DataCatalog" "DataClassification" "DataLineage" "KnowledgeGraphNode" "KnowledgeGraphEdge" "KnowledgeGraphInsight"
  "DigitalTwinAsset" "DigitalTwinEvent" "DigitalTwinMetric" "DigitalTwinSimulation" "DigitalTwinNetwork"
  "DataProduct" "DataContract" "EnterpriseReport" "RevenueForecast" "ContentAsset" "ContentTag" "ContentClassification"
  "Workflow" "WorkflowRun" "WorkflowVersion" "WorkflowAuditLog" "SearchHistory" "SearchIndex" "SearchSynonym"
  "SearchSuggestion" "SearchAnalytics" "GovernancePolicy" "ComplianceChecklist" "PolicyVersion" "PolicyApproval"
  "PolicyEnforcement" "GovernanceBody" "ComplianceDashboard" "AuditLog"
  "Tenant" "TenantBilling" "TenantSubscription" "TenantUsage"
)

# Convert to regex pattern
FINISHED_PATTERN=$(IFS="|"; echo "${FINISHED_MODELS[*]}")
FINISHED_REGEX="^model (${FINISHED_PATTERN}) "

echo "Starting to add tenant_id to unfinished models..."
echo "Finished models pattern: $FINISHED_REGEX"

# Use Python to process the schema file more reliably
python3 << 'PYTHON_EOF'
import re

schema_file = '/home/user/SHOP/backend/prisma/schema.prisma'

with open(schema_file, 'r') as f:
    content = f.read()

# Find all model definitions
model_pattern = r'^model\s+(\w+)\s*\{(.*?)^}\s*$'
model_matches = re.findall(model_pattern, content, re.MULTILINE | re.DOTALL)

# Models that already have tenant_id
finished_models = {
    "User", "VendorProfile", "Order", "OrderItem", "Wallet", "WalletLedger", "EscrowLedger", "DigitalAsset", "ProductMedia",
    "Conversation", "ConversationParticipant", "ChatMessage", "ChatAttachment", "Notification", "NotificationInbox",
    "AnalyticsEvent", "BiReport", "ApiAnalytics", "ProductAnalytics",
    "AffiliateProgram", "AffiliateLink", "AffiliateReferral", "AffiliatePayout", "CommissionRule", "CommissionRecord",
    "SubscriptionPlan", "UserSubscription", "SubscriptionInvoice", "PaymentTransaction",
    "GiftCardTemplate", "GiftCardBatch", "GiftCard", "GiftCardLifecycleEvent", "GiftCardListing", "GiftCardDistribution",
    "GiftCardRedemption", "CorporateGiftCardProgram", "GiftCardSecurityCheck", "AiGiftCardRecommendation", "GiftCardAnalytics",
    "GiftCardProvider", "ExternalGiftCardOrder", "GiftCardMerchantOnboarding",
    "AiAgent", "AiAgentTask", "AiAgentSession", "AiAgentMemory", "AiAgentDepartment", "AiAgentTool", "AiAgentPromptVersion",
    "AiAgentPermission", "AiAgentMetric", "AiAgentProfile", "SupportTicket", "ConversationReport", "InvestigationCase",
    "CustomerCareConversation", "EscalationCase", "CustomerCareAnalytics", "AgentSupervisionEvent",
    "DataCatalog", "DataClassification", "DataLineage", "KnowledgeGraphNode", "KnowledgeGraphEdge", "KnowledgeGraphInsight",
    "DigitalTwinAsset", "DigitalTwinEvent", "DigitalTwinMetric", "DigitalTwinSimulation", "DigitalTwinNetwork",
    "DataProduct", "DataContract", "EnterpriseReport", "RevenueForecast", "ContentAsset", "ContentTag", "ContentClassification",
    "Workflow", "WorkflowRun", "WorkflowVersion", "WorkflowAuditLog", "SearchHistory", "SearchIndex", "SearchSynonym",
    "SearchSuggestion", "SearchAnalytics", "GovernancePolicy", "ComplianceChecklist", "PolicyVersion", "PolicyApproval",
    "PolicyEnforcement", "GovernanceBody", "ComplianceDashboard", "AuditLog",
    "Tenant", "TenantBilling", "TenantSubscription", "TenantUsage"
}

modified = False
for model_name, model_content in model_matches:
    # Skip if already has tenant_id
    if 'tenant_id' in model_content:
        continue
    
    # Skip if it's in the finished list
    if model_name in finished_models:
        continue
    
    # Add tenant_id field after the id field
    # Find the first line after model declaration
    new_content = model_content
    
    # Check if there's already an id field
    if '@id' in model_content:
        # Insert tenant_id after the id line
        new_content = re.sub(
            r'(@id\s+@default\(autoincrement\(\)\))',
            r'\1\n  tenant_id      Int?     @map("tenant_id")',
            model_content,
            count=1
        )
    else:
        # If no id field, add tenant_id at the beginning
        new_content = f"  tenant_id      Int?     @map(\"tenant_id\")\n{model_content}"
    
    # Add index if not already present
    if '@@index([tenant_id])' not in new_content:
        # Find the last @@index or add before @@map
        new_content = re.sub(
            r'(@@map\(")',
            r'@@index([tenant_id])\n  \1',
            new_content
        )
    
    if new_content != model_content:
        # Replace in the full content
        old_model = f"model {model_name} {{\n{model_content}\n}}"
        new_model = f"model {model_name} {{\n{new_content}\n}}"
        content = content.replace(old_model, new_model)
        print(f"Added tenant_id to {model_name}")
        modified = True

if modified:
    with open(schema_file, 'w') as f:
        f.write(content)
    print("\nSchema file updated successfully!")
else:
    print("No changes needed.")

PYTHON_EOF

echo ""
echo "Schema update complete. Now you need to:"
echo "1. Regenerate the Prisma baseline"
echo "2. Create RLS migrations for the new tenant_id fields"
echo "3. Update services to use withTenantId"
