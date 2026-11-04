# Cross-region RDS recovery points. Application failover remains single-region;
# this protects the database off-site and supplies recovery points for a rebuilt
# stack in the DR region.
provider "aws" {
  alias  = "dr"
  region = var.dr_backup_region

  default_tags {
    tags = {
      Project     = var.project
      Environment = var.environment
      ManagedBy   = "terraform"
    }
  }
}

resource "aws_kms_key" "backup_primary" {
  count                   = var.dr_backup_enabled ? 1 : 0
  description             = "${local.name_prefix} AWS Backup primary vault"
  enable_key_rotation     = true
  deletion_window_in_days = 30
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid       = "EnableAccountAdministration"
        Effect    = "Allow"
        Principal = { AWS = "arn:aws:iam::${data.aws_caller_identity.current.account_id}:root" }
        Action    = "kms:*"
        Resource  = "*"
      },
      {
        Sid       = "AllowAWSBackupService"
        Effect    = "Allow"
        Principal = { Service = "backup.amazonaws.com" }
        Action = [
          "kms:CreateGrant",
          "kms:Decrypt",
          "kms:DescribeKey",
          "kms:Encrypt",
          "kms:GenerateDataKey*",
          "kms:ReEncrypt*",
        ]
        Resource = "*"
      },
    ]
  })
}

resource "aws_kms_alias" "backup_primary" {
  count         = var.dr_backup_enabled ? 1 : 0
  name          = "alias/${local.name_prefix}-backup-primary"
  target_key_id = aws_kms_key.backup_primary[0].key_id
}

resource "aws_kms_key" "backup_offsite" {
  provider                = aws.dr
  count                   = var.dr_backup_enabled ? 1 : 0
  description             = "${local.name_prefix} AWS Backup offsite vault"
  enable_key_rotation     = true
  deletion_window_in_days = 30
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid       = "EnableAccountAdministration"
        Effect    = "Allow"
        Principal = { AWS = "arn:aws:iam::${data.aws_caller_identity.current.account_id}:root" }
        Action    = "kms:*"
        Resource  = "*"
      },
      {
        Sid       = "AllowAWSBackupService"
        Effect    = "Allow"
        Principal = { Service = "backup.amazonaws.com" }
        Action = [
          "kms:CreateGrant",
          "kms:Decrypt",
          "kms:DescribeKey",
          "kms:Encrypt",
          "kms:GenerateDataKey*",
          "kms:ReEncrypt*",
        ]
        Resource = "*"
      },
    ]
  })
}

resource "aws_kms_alias" "backup_offsite" {
  provider      = aws.dr
  count         = var.dr_backup_enabled ? 1 : 0
  name          = "alias/${local.name_prefix}-backup-offsite"
  target_key_id = aws_kms_key.backup_offsite[0].key_id
}

resource "aws_backup_vault" "primary" {
  count       = var.dr_backup_enabled ? 1 : 0
  name        = "${local.name_prefix}-primary-backups"
  kms_key_arn = aws_kms_key.backup_primary[0].arn
}

resource "aws_backup_vault" "offsite" {
  provider    = aws.dr
  count       = var.dr_backup_enabled ? 1 : 0
  name        = "${local.name_prefix}-offsite-backups"
  kms_key_arn = aws_kms_key.backup_offsite[0].arn
}

resource "aws_iam_role" "backup" {
  count = var.dr_backup_enabled ? 1 : 0
  name  = "${local.name_prefix}-backup"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "backup.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy_attachment" "backup" {
  count      = var.dr_backup_enabled ? 1 : 0
  role       = aws_iam_role.backup[0].name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSBackupServiceRolePolicyForBackup"
}

resource "aws_iam_role_policy_attachment" "restore" {
  count      = var.dr_backup_enabled ? 1 : 0
  role       = aws_iam_role.backup[0].name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSBackupServiceRolePolicyForRestores"
}

resource "aws_backup_plan" "database" {
  count = var.dr_backup_enabled ? 1 : 0
  name  = "${local.name_prefix}-database"

  rule {
    rule_name         = "daily-cross-region"
    target_vault_name = aws_backup_vault.primary[0].name
    schedule          = "cron(0 2 * * ? *)"
    start_window      = 60
    completion_window = 360

    lifecycle {
      delete_after = 35
    }

    copy_action {
      destination_vault_arn = aws_backup_vault.offsite[0].arn
      lifecycle {
        delete_after = 90
      }
    }
  }
}

resource "aws_backup_selection" "database" {
  count        = var.dr_backup_enabled ? 1 : 0
  name         = "${local.name_prefix}-database"
  iam_role_arn = aws_iam_role.backup[0].arn
  plan_id      = aws_backup_plan.database[0].id
  resources    = [aws_db_instance.main.arn]
}
