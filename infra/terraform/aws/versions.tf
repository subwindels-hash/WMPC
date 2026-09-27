# ============================================================
# WMPC — Terraform version constraints (STEP 206/226 artifact)
# ============================================================
terraform {
  required_version = ">= 1.6.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }

  # Values are supplied by CI with -backend-config so credentials and account-
  # specific names never enter source control.
  backend "s3" {}
}
