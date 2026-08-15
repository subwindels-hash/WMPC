# ============================================================
# WMPC — Terraform root (STEP 206/226 artifact)
# Single-region AWS topology: VPC + RDS PostgreSQL + ElastiCache
# Redis + ECS Fargate (backend API + frontend) behind an ALB.
# ============================================================
provider "aws" {
  region = var.region

  default_tags {
    tags = {
      Project     = var.project
      Environment = var.environment
      ManagedBy   = "terraform"
    }
  }
}

provider "random" {}

locals {
  name_prefix = "${var.project}-${var.environment}"
}
