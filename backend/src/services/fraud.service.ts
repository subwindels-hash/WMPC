import { PrismaClient } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

// ---- Real-time Fraud Scoring ----

interface FraudScoreInput {
  userId: number;
  ipAddress?: string;
  deviceFingerprint?: string;
  amount?: number;
}

export async function calculateFraudScore(input: FraudScoreInput) {
  let score = 0;
  const riskFactors: string[] = [];

  // 1. Multi-account detection (same device/IP)
  if (input.deviceFingerprint) {
    const sameDeviceUsers = await prisma.deviceFingerprint.findMany({
      where: {
        fingerprint: input.deviceFingerprint,
        user_id: { not: input.userId },
      },
      take: 10,
    });
    if (sameDeviceUsers.length > 0) {
      score += Math.min(sameDeviceUsers.length * 15, 40);
      riskFactors.push(`Same device used by ${sameDeviceUsers.length} other account(s)`);
    }
  }

  if (input.ipAddress) {
    const sameIpUsers = await prisma.deviceFingerprint.findMany({
      where: {
        ip_address: input.ipAddress,
        user_id: { not: input.userId },
      },
      take: 10,
    });
    if (sameIpUsers.length > 2) {
      score += Math.min(sameIpUsers.length * 10, 30);
      riskFactors.push(`IP ${input.ipAddress} used by ${sameIpUsers.length} other account(s)`);
    }
  }

  // 2. Velocity check (multiple transactions in short time)
  if (input.amount) {
    const recentAlerts = await prisma.fraudAlert.count({
      where: {
        target_user_id: input.userId,
        created_at: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      },
    });
    if (recentAlerts > 3) {
      score += 20;
      riskFactors.push(`${recentAlerts} fraud alerts in last 24 hours`);
    }

    // High-value transaction check
    if (input.amount > 500000) {
      score += 15;
      riskFactors.push('High-value transaction (₦>500,000)');
    }
  }

  // 3. Account age check
  const user = await prisma.user.findUnique({ where: { id: input.userId } });
  if (user) {
    const accountAgeDays = (Date.now() - user.created_at.getTime()) / (1000 * 60 * 60 * 24);
    if (accountAgeDays < 1) {
      score += 20;
      riskFactors.push('Account less than 1 day old');
    } else if (accountAgeDays < 7) {
      score += 10;
      riskFactors.push('Account less than 7 days old');
    }
  }

  // 4. Previous fraud history
  const previousAlerts = await prisma.fraudAlert.count({
    where: {
      target_user_id: input.userId,
      status: { in: ['APPROVED', 'INVESTIGATING'] },
    },
  });
  if (previousAlerts > 0) {
    score += Math.min(previousAlerts * 10, 30);
    riskFactors.push(`${previousAlerts} previous confirmed fraud alert(s)`);
  }

  // Cap at 100
  score = Math.min(score, 100);

  return { score, riskFactors };
}

// ---- Auto-create Fraud Alert if Score Exceeds Threshold ----

export async function evaluateAndAlert(input: FraudScoreInput) {
  const { score, riskFactors } = await calculateFraudScore(input);

  const threshold = 50; // Default threshold

  if (score >= threshold) {
    // Determine alert type
    let alertType = 'UNUSUAL_PATTERN';
    if (riskFactors.some((f) => f.includes('Same device'))) {
      alertType = 'MULTI_ACCOUNT';
    } else if (riskFactors.some((f) => f.includes('IP'))) {
      alertType = 'HIGH_RISK_IP';
    } else if (riskFactors.some((f) => f.includes('High-value'))) {
      alertType = 'SUSPICIOUS_TRANSACTION';
    }

    const alert = await prisma.fraudAlert.create({
      data: {
        alert_type: alertType as any,
        severity: score,
        target_user_id: input.userId,
        title: `Auto-detected: ${alertType.replace(/_/g, ' ')} (score: ${score})`,
        description: `Fraud score ${score} exceeded threshold ${threshold}`,
        evidence: {
          ipAddress: input.ipAddress,
          deviceFingerprint: input.deviceFingerprint,
          amount: input.amount,
        },
        risk_factors: riskFactors,
      },
    });

    return { alert, score, riskFactors };
  }

  return { alert: null, score, riskFactors };
}

// ---- Record Device Fingerprint ----

export async function recordDeviceFingerprint(
  userId: number,
  fingerprint: string,
  ipAddress?: string,
  userAgent?: string
) {
  const existing = await prisma.deviceFingerprint.findFirst({
    where: { user_id: userId, fingerprint },
  });

  if (existing) {
    await prisma.deviceFingerprint.update({
      where: { id: existing.id },
      data: { last_seen: new Date(), ip_address: ipAddress || existing.ip_address },
    });
    return existing;
  }

  return prisma.deviceFingerprint.create({
    data: {
      user_id: userId,
      fingerprint,
      ip_address: ipAddress,
      user_agent: userAgent,
    },
  });
}

// ---- List Fraud Alerts (admin) ----

export async function listFraudAlerts(
  page = 1,
  limit = 20,
  status?: string,
  alertType?: string
) {
  const skip = (page - 1) * limit;
  const where: any = {};
  if (status) where.status = status;
  if (alertType) where.alert_type = alertType;

  const [alerts, total] = await Promise.all([
    prisma.fraudAlert.findMany({
      where,
      skip,
      take: limit,
      orderBy: { created_at: 'desc' },
      include: {
        target_user: {
          select: { id: true, first_name: true, last_name: true, email: true, account_status: true },
        },
      },
    }),
    prisma.fraudAlert.count({ where }),
  ]);

  return {
    alerts,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

// ---- Resolve Fraud Alert ----

export async function resolveFraudAlert(
  alertId: number,
  resolvedBy: number,
  status: 'APPROVED' | 'REJECTED' | 'ESCALATED' | 'RESOLVED',
  note?: string
) {
  const alert = await prisma.fraudAlert.findUnique({ where: { id: alertId } });
  if (!alert) {
    throw createError(404, 'FRAUD_ALERT_NOT_FOUND', 'Fraud alert not found');
  }

  const updated = await prisma.fraudAlert.update({
    where: { id: alertId },
    data: {
      status: status as any,
      resolved_by: resolvedBy,
      resolution_note: note,
      resolved_at: new Date(),
    },
  });

  // If approved (fraud confirmed), suspend the user
  if (status === 'APPROVED') {
    await prisma.user.update({
      where: { id: alert.target_user_id },
      data: { account_status: 'SUSPENDED' },
    });

    // Freeze their wallet
    const wallet = await prisma.wallet.findUnique({
      where: { user_id: alert.target_user_id },
    });
    if (wallet && !wallet.is_frozen) {
      await prisma.wallet.update({
        where: { id: wallet.id },
        data: {
          is_frozen: true,
          frozen_reason: `Fraud confirmed: alert #${alertId}`,
          frozen_by: resolvedBy,
          frozen_at: new Date(),
        },
      });
    }
  }

  // Audit log
  await prisma.auditLog.create({
    data: {
      user_id: resolvedBy,
      action_type: 'resolve_fraud_alert',
      entity_type: 'fraud_alert',
      entity_id: alertId,
      metadata: { status, targetUserId: alert.target_user_id, note },
    },
  });

  return updated;
}

// ---- Get Fraud Stats ----

export async function getFraudStats() {
  const [pendingCount, investigatingCount, resolvedToday, totalAlerts] = await Promise.all([
    prisma.fraudAlert.count({ where: { status: 'PENDING_REVIEW' } }),
    prisma.fraudAlert.count({ where: { status: 'INVESTIGATING' } }),
    prisma.fraudAlert.count({
      where: {
        status: { in: ['APPROVED', 'REJECTED', 'RESOLVED'] },
        resolved_at: { gte: new Date(new Date().setHours(0, 0, 0, 0)) },
      },
    }),
    prisma.fraudAlert.count(),
  ]);

  return {
    pendingCount,
    investigatingCount,
    resolvedToday,
    totalAlerts,
  };
}
