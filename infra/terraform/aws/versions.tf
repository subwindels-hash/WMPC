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

  # State is remote and locked. Configure the backend per environment:
  #   backend "s3" {
  #     bucket         = "wmpc-tfstate"
  #     key            = "wmpc/production/terraform.tfstate"
  #     region         = "eu-west-1"
  #     dynamodb_table = "wmpc-tfstate-lock"
  #   }
}
