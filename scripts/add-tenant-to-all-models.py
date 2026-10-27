#!/usr/bin/env python3
"""
Script to add tenant_id to all Prisma models that don't have it.
This script:
1. Reads the schema file
2. Identifies all models
3. For each model without tenant_id, adds:
   - tenant_id field (Int? with @map("tenant_id"))
   - @@index([tenant_id]) before @@map
4. Writes the updated schema
"""

import os
import re
import sys
from pathlib import Path

# Resolve the repository relative to this file (backend/prisma/schema.prisma).
# The original hardcoded /home/user/SHOP, a path from the pre-rename checkout,
# so the script could not be re-run in this repository at all.
REPO_ROOT = Path(__file__).resolve().parent.parent
SCHEMA_FILE = os.environ.get('WMPC_SCHEMA_FILE', str(REPO_ROOT / 'backend' / 'prisma' / 'schema.prisma'))
BACKUP_FILE = '/tmp/schema_backup.prisma'

# Models that should NOT have tenant_id (system/global models)
SYSTEM_MODELS = {
    'Tenant', 'TenantBilling', 'TenantSubscription', 'TenantUsage',
    'Role', 'Permission', 'Country', 'State', 'City',
    'Currency', 'CurrencyRule', 'FxRate',
    'PlatformSetting', 'PlatformFeature', 'PlatformFeatureState', 'PlatformFeatureAudit',
    'FeatureFlag', 'FeatureRollout',
    'SecretEntry', 'EncryptionKey', 'CertificateEntry', 'RotationPolicy',
    # Platform-global by design. Without this list the script kept reporting
    # these six as "unfinished" and would add tenant_id to them, which would
    # break the lookups they exist for:
    #   IdentitySequence          — one global counter keyed by a string.
    #   BotChallengeUse           — one-time challenge tokens verified by hash
    #                               before any tenant is known.
    #   OauthLoginCode            — authorization codes resolved by hash on the
    #                               provider callback, no tenant context yet.
    #   OauthAuthorizationRequest — same, keyed by state_hash.
    #   AuthProviderConfig        — one row per provider (`provider @unique`);
    #                               per-tenant rows would break the uniqueness
    #                               that makes the config unambiguous.
    #   FxRateSync                — sync bookkeeping for the global FxRate table.
    'IdentitySequence', 'BotChallengeUse', 'OauthLoginCode', 'OauthAuthorizationRequest',
    'AuthProviderConfig', 'FxRateSync',
}

def backup_schema():
    """Create a backup of the schema file."""
    import shutil
    shutil.copy2(SCHEMA_FILE, BACKUP_FILE)
    print(f"Backup created at {BACKUP_FILE}")

def parse_schema(filepath):
    """Parse the schema file and return list of (model_name, model_content) tuples."""
    with open(filepath, 'r') as f:
        content = f.read()
    
    # Split into model blocks
    # This regex matches model definitions and their content
    pattern = r'^model\s+(\w+)\s*\{(.*?)^}\s*$'
    matches = re.findall(pattern, content, re.MULTILINE | re.DOTALL)
    
    return matches

def model_has_tenant_id(model_content):
    """Check if a model already has tenant_id field."""
    # Look for tenant_id field definition
    return 'tenant_id' in model_content and '@map("tenant_id")' in model_content

def model_has_tenant_index(model_content):
    """Check if a model already has tenant_id index."""
    return '@@index([tenant_id])' in model_content

def add_tenant_id_to_model(model_name, model_content):
    """Add tenant_id field and index to a model."""
    if model_has_tenant_id(model_content):
        return model_content  # Already has tenant_id
    
    lines = model_content.split('\n')
    new_lines = []
    added_field = False
    added_index = False
    
    for i, line in enumerate(lines):
        # Add tenant_id field after the id field
        if not added_field and '@id' in line:
            new_lines.append(line)
            # Add tenant_id on the next line
            new_lines.append('  tenant_id      Int?     @map("tenant_id")')
            added_field = True
            continue
        
        # Add index before @@map
        if not added_index and '@@map(' in line and added_field:
            new_lines.append('  @@index([tenant_id])')
            new_lines.append(line)
            added_index = True
            continue
        
        new_lines.append(line)
    
    # If we added the field but not the index (no @@map found), add it at the end
    if added_field and not added_index:
        new_lines.append('  @@index([tenant_id])')
    
    return '\n'.join(new_lines)

def update_schema(write: bool = False):
    """Main function: report (and, with --write, apply) missing tenant_id fields."""
    print("Starting schema scan...")
    if write:
        backup_schema()
    
    with open(SCHEMA_FILE, 'r') as f:
        content = f.read()
    
    # Find all model definitions
    model_pattern = r'^model\s+(\w+)\s*\{(.*?)^}\s*$'
    model_matches = list(re.finditer(model_pattern, content, re.MULTILINE | re.DOTALL))
    
    print(f"Found {len(model_matches)} models")
    
    modifications = 0
    
    # Process models in reverse order to avoid offset issues
    for match in reversed(model_matches):
        model_name = match.group(1)
        model_start = match.start()
        model_end = match.end()
        model_content = match.group(2)
        
        # Skip system models
        if model_name in SYSTEM_MODELS:
            print(f"Skipping system model: {model_name}")
            continue
        
        # Skip if already has tenant_id
        if model_has_tenant_id(model_content):
            continue
        
        # Add tenant_id
        new_content = add_tenant_id_to_model(model_name, model_content)
        
        if new_content != model_content:
            # Replace the model in the content using the match offsets. Building
            # the needle as f"model {name} {{\n{body}\n}}" and string-replacing
            # it silently matched nothing (the parsed body already ends with a
            # newline), so the script reported edits it never made.
            content = content[:model_start] + f"model {model_name} {{{new_content}}}" + content[model_end:]
            modifications += 1
            print(f"{'Added' if write else 'Would add'} tenant_id to {model_name}")

    if write:
        with open(SCHEMA_FILE, 'w') as f:
            f.write(content)
        print(f"\nUpdated {modifications} models")
    else:
        print(f"\n{modifications} models would be updated (dry run — pass --write to apply)")
    
    # Verify
    with open(SCHEMA_FILE, 'r') as f:
        content = f.read()
    
    model_matches = re.findall(model_pattern, content, re.MULTILINE | re.DOTALL)
    models_with_tenant = sum(1 for _, mc in model_matches if model_has_tenant_id(mc))
    print(f"Total models: {len(model_matches)}")
    print(f"Models with tenant_id: {models_with_tenant}")
    print(f"Models without tenant_id: {len(model_matches) - models_with_tenant}")

if __name__ == '__main__':
    update_schema(write='--write' in sys.argv[1:])
