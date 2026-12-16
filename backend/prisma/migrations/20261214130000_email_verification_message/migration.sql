-- Seed the mandatory-verification email for fresh installs. Upgrade only the
-- exact former built-in copy; preserve administrator-customized templates.
INSERT INTO "email_templates" ("tenant_id", "name", "subject", "body", "description", "created_at", "updated_at")
VALUES (
  NULL,
  'email_verification',
  'Verify your WMPC email address',
  E'Hi {{first_name}},\n\nPlease verify your email address to unlock your WMPC dashboard: {{verify_link}}\n\nThis secure link expires in 24 hours. Your account is scheduled for deletion if your email remains unverified five days after registration. If the link expires, sign in and request a new one. If you did not create this account, ignore this email.',
  'Mandatory address verification for newly registered accounts; access to dashboards requires verification.',
  NOW(), NOW()
)
ON CONFLICT ("name") DO UPDATE SET
  "subject" = EXCLUDED."subject",
  "body" = EXCLUDED."body",
  "description" = EXCLUDED."description",
  "updated_at" = NOW()
WHERE "email_templates"."subject" = 'Confirm your WMPC email address'
  AND "email_templates"."body" = E'Hi {{first_name}},\n\nConfirm this address to finish setting up your account: {{verify_link}}\n\nThis link expires in 24 hours. If you did not create a WMPC account, ignore this email and nothing further will happen.';
