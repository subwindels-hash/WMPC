# ============================================================
# WMPC — Terraform outputs
# ============================================================

output "alb_dns_name" {
  description = "Load balancer DNS name (point the domain CNAME here)"
  value       = aws_lb.main.dns_name
}

output "database_endpoint" {
  description = "RDS endpoint (admin access only; the app reads it via SSM)"
  value       = aws_db_instance.main.address
  sensitive   = true
}

output "redis_endpoint" {
  description = "ElastiCache Redis endpoint"
  value       = aws_elasticache_cluster.main.cache_nodes[0].address
  sensitive   = true
}

output "ecs_cluster_name" {
  description = "ECS cluster name"
  value       = aws_ecs_cluster.main.name
}

output "migration_task_definition_arn" {
  value = aws_ecs_task_definition.migration.arn
}

output "private_subnet_ids" {
  value = aws_subnet.private[*].id
}

output "app_security_group_id" {
  value = aws_security_group.app.id
}

output "uploads_bucket" {
  value = aws_s3_bucket.uploads.bucket
}

output "runtime_secrets_kms_key_arn" {
  description = "KMS key for staging runtime SSM SecureString parameters"
  value       = aws_kms_key.runtime_secrets.arn
}

output "backend_repository_url" {
  value = aws_ecr_repository.backend.repository_url
}

output "frontend_repository_url" {
  value = aws_ecr_repository.frontend.repository_url
}

output "staging_url" {
  value = "https://${var.domain_name}"
}
