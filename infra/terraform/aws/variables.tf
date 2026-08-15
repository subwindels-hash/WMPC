# ============================================================
# WMPC — Terraform variables (STEP 206/226 artifact)
# ============================================================

variable "environment" {
  description = "Deployment environment (dev/staging/production)"
  type        = string
  default     = "staging"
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
  default = 2048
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

variable "db_instance_class" {
  description = "RDS instance class"
  type        = string
  default     = "db.t4g.small"
}

variable "db_multi_az" {
  description = "Multi-AZ for the primary database"
  type        = bool
  default     = false
}

variable "db_backup_retention_days" {
  type    = number
  default = 14
}

variable "redis_node_type" {
  description = "ElastiCache Redis node type"
  type        = string
  default     = "cache.t4g.small"
}

variable "domain_name" {
  description = "Public domain for the ALB (empty = ALB DNS only)"
  type        = string
  default     = ""
}

variable "acm_certificate_arn" {
  description = "ACM certificate ARN for the ALB HTTPS listener"
  type        = string
  default     = ""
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
