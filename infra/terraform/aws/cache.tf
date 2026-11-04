# ============================================================
# WMPC — ElastiCache Redis (BullMQ queues, sessions, cache)
# ============================================================

resource "random_password" "redis" {
  length  = 24
  special = false
}

resource "aws_elasticache_subnet_group" "main" {
  name       = "${local.name_prefix}-redis"
  subnet_ids = aws_subnet.private[*].id
}

resource "aws_elasticache_cluster" "main" {
  cluster_id                 = "${local.name_prefix}-redis"
  engine                     = "redis"
  engine_version             = "7.1"
  node_type                  = var.redis_node_type
  num_cache_nodes            = 1
  parameter_group_name       = "default.redis7"
  port                       = 6379
  subnet_group_name          = aws_elasticache_subnet_group.main.name
  security_group_ids         = [aws_security_group.cache.id]
  auth_token                 = random_password.redis.result
  transit_encryption_enabled = true
  at_rest_encryption_enabled = true
  snapshot_retention_limit   = 7
  snapshot_window            = "02:00-03:00"

  tags = {
    Name = "${local.name_prefix}-redis"
  }
}

resource "aws_ssm_parameter" "redis_url" {
  name   = "/${local.name_prefix}/REDIS_URL"
  type   = "SecureString"
  key_id = aws_kms_key.runtime_secrets.arn
  value  = "rediss://:${random_password.redis.result}@${aws_elasticache_cluster.main.cache_nodes[0].address}:6379"
}
