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

import re
import sys

SCHEMA_FILE = '/home/user/SHOP/backend/prisma/schema.prisma'
BACKUP_FILE = '/tmp/schema_backup.prisma'

# Models that should NOT have tenant_id (system/global models)
SYSTEM_MODELS = {
    'Tenant', 'TenantBilling', 'TenantSubscription', 'TenantUsage',
    'Role', 'Permission', 'Country', 'State', 'City',
    'Currency', 'CurrencyRule', 'FxRate',
    'PlatformSetting', 'PlatformFeature', 'PlatformFeatureState', 'PlatformFeatureAudit',
    'FeatureFlag', 'FeatureRollout',
    'SecretEntry', 'EncryptionKey', 'CertificateEntry', 'RotationPolicy',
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

def update_schema():
    """Main function to update the schema."""
    print("Starting schema update...")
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
            # Replace the model in the content
            old_model = f"model {model_name} {{\n{model_content}\n}}"
            new_model = f"model {model_name} {{\n{new_content}\n}}"
            content = content[:model_start] + new_model + content[model_end:]
            modifications += 1
            print(f"Added tenant_id to {model_name}")
    
    # Write updated content
    with open(SCHEMA_FILE, 'w') as f:
        f.write(content)
    
    print(f"\nUpdated {modifications} models")
    
    # Verify
    with open(SCHEMA_FILE, 'r') as f:
        content = f.read()
    
    model_matches = re.findall(model_pattern, content, re.MULTILINE | re.DOTALL)
    models_with_tenant = sum(1 for _, mc in model_matches if model_has_tenant_id(mc))
    print(f"Total models: {len(model_matches)}")
    print(f"Models with tenant_id: {models_with_tenant}")
    print(f"Models without tenant_id: {len(model_matches) - models_with_tenant}")

if __name__ == '__main__':
    update_schema()
