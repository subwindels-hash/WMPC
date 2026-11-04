# ============================================================
# WMPC — Terraform variables (STEP 206/226 artifact)
# ============================================================

variable "environment" {
  description = "Deployment environment (dev/staging/production)"
  type        = string
  default     = "staging"

  validation {
    condition     = contains(["dev", "staging", "production"], var.environment)
    error_message = "environment must be one of: dev, staging, production."
  }
}

variable "region" {
  description = "AWS region"
  type        = string
  default     = "eu-west-1"
}

variable "project" {
  description = "Project prefix for resource naming"
  type        = string
  default     = "wmpc"
}

variable "vpc_cidr" {
  description = "VPC CIDR block"
  type        = string
  default     = "10.0.0.0/16"
}

variable "availability_zones" {
  description = "Availability zones for the VPC"
  type        = list(string)
  default     = ["eu-west-1a", "eu-west-1b", "eu-west-1c"]
}

variable "backend_image" {
  description = "Backend container image tag (ECR or any registry)"
  type        = string
}

variable "frontend_image" {
  description = "Frontend container image tag"
  type        = string
}

variable "backend_cpu" {
  type    = number
  default = 1024
}

variable "backend_memory" {
  type    = number
  default = 4096
}

variable "frontend_cpu" {
  type    = number
  default = 512
}

variable "frontend_memory" {
  type    = number
  default = 1024
}

variable "backend_min_capacity" {
  type    = number
  default = 1
}

variable "backend_max_capacity" {
  type    = number
  default = 4
}

variable "frontend_min_capacity" {
  type    = number
  default = 1
}

variable "frontend_max_capacity" {
  type    = number
  default = 3
}

variable "worker_cpu" {
  type    = number
  default = 512
}

variable "worker_memory" {
  type    = number
  default = 1024
}

variable "worker_desired_count" {
  description = "Minimum independent BullMQ worker tasks"
  type        = number
  default     = 1
}

variable "worker_max_capacity" {
  description = "Maximum worker tasks for ECS target tracking"
  type        = number
  default     = 4
}

variable "db_engine_version" {
  description = "PostgreSQL major/minor accepted by RDS (aligned with PostgreSQL 17 RLS certification)"
  type        = string
  default     = "17"
}

variable "db_instance_class" {
  description = "RDS instance class"
  type        = string
  default     = "db.t4g.small"
}

variable "db_multi_az" {
  description = "Multi-AZ for the primary database; availability takes precedence over staging cost minimization"
  type        = bool
  default     = true
}

variable "db_backup_retention_days" {
  description = "Automated point-in-time recovery retention"
  type        = number
  default     = 14

  validation {
    condition     = var.db_backup_retention_days >= 7 && var.db_backup_retention_days <= 35
    error_message = "db_backup_retention_days must be between 7 and 35 days."
  }
}

variable "dr_backup_enabled" {
  description = "Enable daily AWS Backup recovery points with cross-region copies"
  type        = bool
  default     = true
}

variable "dr_backup_region" {
  description = "AWS region for encrypted off-site database recovery points"
  type        = string
  default     = "eu-central-1"
}

variable "redis_node_type" {
  description = "ElastiCache Redis node type"
  type        = string
  default     = "cache.t4g.small"
}

variable "domain_name" {
  description = "Public staging/production domain for the ALB"
  type        = string
  validation {
    condition     = length(trimspace(var.domain_name)) > 3
    error_message = "domain_name is required; WMPC hosted environments are TLS-only."
  }
}

variable "acm_certificate_arn" {
  description = "ACM certificate ARN for the ALB HTTPS listener"
  type        = string
  validation {
    condition     = can(regex("^arn:aws:acm:", var.acm_certificate_arn))
    error_message = "A valid ACM certificate ARN is required."
  }
}

variable "route53_zone_id" {
  description = "Optional Route53 hosted-zone ID used to create the staging alias"
  type        = string
  default     = ""
}

variable "provider_secret_parameter_arns" {
  description = "Runtime env-name to SSM SecureString ARN map (provider credentials never enter Terraform state)"
  type        = map(string)
  default     = {}

  validation {
    condition = alltrue([
      for arn in values(var.provider_secret_parameter_arns) :
      can(regex("^arn:aws(-[a-z]+)?:ssm:[^:]+:[0-9]{12}:parameter/.+", arn))
    ])
    error_message = "Every provider_secret_parameter_arns value must be a valid AWS SSM parameter ARN."
  }
}

variable "db_password" {
  description = "Database password (prefer SSM; provided at apply time)"
  type        = string
  sensitive   = true
  default     = ""
}

variable "jwt_access_secret" {
  type      = string
  sensitive = true
  default   = ""
}

variable "jwt_refresh_secret" {
  type      = string
  sensitive = true
  default   = ""
}
