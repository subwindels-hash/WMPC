# ============================================================
# WMPC — RDS PostgreSQL (primary datastore)
# ============================================================

resource "random_password" "db" {
  length  = 24
  special = false
}

resource "aws_db_subnet_group" "main" {
  name       = "${local.name_prefix}-db"
  subnet_ids = aws_subnet.private[*].id
}

resource "aws_db_parameter_group" "main" {
  name   = "${local.name_prefix}-pg${split(".", var.db_engine_version)[0]}"
  family = "postgres${split(".", var.db_engine_version)[0]}"

  parameter {
    name  = "log_statement"
    value = "ddl"
  }
}

resource "aws_db_instance" "main" {
  identifier     = "${local.name_prefix}-db"
  engine         = "postgres"
  engine_version = var.db_engine_version
  instance_class = var.db_instance_class

  db_name              = "wmpc"
  username             = "wmpc"
  password             = coalesce(var.db_password, random_password.db.result)
  db_subnet_group_name = aws_db_subnet_group.main.name

  vpc_security_group_ids = [aws_security_group.database.id]
  parameter_group_name   = aws_db_parameter_group.main.name

  multi_az               = var.db_multi_az
  storage_encrypted      = true
  storage_type           = "gp3"
  allocated_storage      = 30
  max_allocated_storage  = 100
  publicly_accessible    = false
  auto_minor_version_upgrade = true
  backup_retention_period = var.db_backup_retention_days
  backup_window             = "03:00-04:00"
  maintenance_window        = "sun:04:30-sun:05:30"
  copy_tags_to_snapshot     = true
  delete_automated_backups  = false
  deletion_protection       = var.environment == "production"

  skip_final_snapshot     = var.environment != "production"
  final_snapshot_identifier = var.environment == "production" ? "${local.name_prefix}-final" : null

  tags = {
    Name = "${local.name_prefix}-db"
  }
}

# ---- secrets the app tier reads at runtime ----

resource "aws_ssm_parameter" "database_url" {
  name  = "/${local.name_prefix}/DATABASE_URL"
  type  = "SecureString"
  value = "postgresql://wmpc:${urlencode(coalesce(var.db_password, random_password.db.result))}@${aws_db_instance.main.address}:5432/wmpc?schema=public&sslmode=require"
}
