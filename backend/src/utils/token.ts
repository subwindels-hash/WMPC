import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export interface AccessTokenPayload {
  userId: number;
  email: string;
  roleId: number;
  roleName: string;
}

export interface RefreshTokenPayload {
  userId: number;
  tokenId: string; // unique identifier for rotation tracking
}

// ---- Access Token ----

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRY as any,
    issuer: 'wmpc',
    audience: 'wmpc-api',
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, {
    issuer: 'wmpc',
    audience: 'wmpc-api',
  }) as AccessTokenPayload;
}

// ---- Refresh Token ----

export function signRefreshToken(payload: RefreshTokenPayload): string {
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRY as any,
    issuer: 'wmpc',
    audience: 'wmpc-api',
  });
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  return jwt.verify(token, env.JWT_REFRESH_SECRET, {
    issuer: 'wmpc',
    audience: 'wmpc-api',
  }) as RefreshTokenPayload;
}
