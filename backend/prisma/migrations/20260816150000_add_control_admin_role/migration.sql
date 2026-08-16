-- Add CONTROL_ADMIN to the RoleName enum
ALTER TYPE "RoleName" ADD VALUE IF NOT EXISTS 'CONTROL_ADMIN';

-- Insert the new role
INSERT INTO roles (name, description, created_at, updated_at)
VALUES ('CONTROL_ADMIN', 'Permission-limited administrative access', NOW(), NOW())
ON CONFLICT (name) DO NOTHING;