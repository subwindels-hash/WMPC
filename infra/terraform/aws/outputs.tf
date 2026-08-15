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
