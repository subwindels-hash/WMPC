# ============================================================
# WMPC — Runtime secrets + the app-tier IAM policy to read them
# ============================================================

resource "random_password" "jwt_access" {
  length  = 48
  special = false
}

resource "random_password" "jwt_refresh" {
  length  = 48
  special = false
}

resource "aws_ssm_parameter" "jwt_access_secret" {
  name  = "/${local.name_prefix}/JWT_ACCESS_SECRET"
  type  = "SecureString"
  value = coalesce(var.jwt_access_secret, random_password.jwt_access.result)
}

resource "aws_ssm_parameter" "jwt_refresh_secret" {
  name  = "/${local.name_prefix}/JWT_REFRESH_SECRET"
  type  = "SecureString"
  value = coalesce(var.jwt_refresh_secret, random_password.jwt_refresh.result)
}

# Provider credentials are NOT generated here — they are provisioned by an
# operator into SSM after live accounts exist:
#   /${local.name_prefix}/PAYSTACK_SECRET_KEY
#   /${local.name_prefix}/FLUTTERWAVE_SECRET_KEY
#   /${local.name_prefix}/SMTP_PASS
# The policy below covers any /wmpc-*/ path the app needs.

data "aws_iam_policy_document" "ssm_read" {
  statement {
    effect = "Allow"
    actions = [
      "ssm:GetParameters",
      "ssm:GetParameter",
    ]
    resources = concat(
      ["arn:aws:ssm:${var.region}:*:parameter/${local.name_prefix}/*"],
      values(var.provider_secret_parameter_arns),
    )
  }
}

resource "aws_iam_policy" "app_secrets" {
  name   = "${local.name_prefix}-app-secrets"
  policy = data.aws_iam_policy_document.ssm_read.json
}

# ECS resolves task-definition `secrets` before the container starts, so the
# execution role (not only the application task role) must read SSM values.
resource "aws_iam_role_policy_attachment" "ecs_execution_secrets" {
  role       = aws_iam_role.ecs_execution.name
  policy_arn = aws_iam_policy.app_secrets.arn
}
