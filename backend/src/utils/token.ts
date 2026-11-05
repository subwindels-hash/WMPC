import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

// Both token families are HMAC-signed. Pinning the algorithm on verify stops a
// token from choosing how it is checked: without it, verification accepts any
// algorithm the library supports for the given key type, which is the entry
// point for algorithm-confusion attacks. Signing pins it too so the two sides
// can never drift apart.
const JWT_ALGORITHM = 'HS256' as const;

export interface AccessTokenPayload {
  userId: number;
  email: string;
  roleId: number;
  roleName: string;
  /** F-02: must equal users.auth_token_version; bumped on credential/role/status revocation. */
  tokenVersion?: number;
}

export interface RefreshTokenPayload {
  userId: number;
  tokenId: string; // unique identifier for rotation tracking
}

// ---- Access Token ----

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    algorithm: JWT_ALGORITHM,
    expiresIn: env.JWT_ACCESS_EXPIRY as any,
    issuer: 'wmpc',
    audience: 'wmpc-api',
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: [JWT_ALGORITHM],
    issuer: 'wmpc',
    audience: 'wmpc-api',
  }) as AccessTokenPayload;
}

// ---- Refresh Token ----

export function signRefreshToken(payload: RefreshTokenPayload): string {
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, {
    algorithm: JWT_ALGORITHM,
    expiresIn: env.JWT_REFRESH_EXPIRY as any,
    issuer: 'wmpc',
    audience: 'wmpc-api',
  });
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  return jwt.verify(token, env.JWT_REFRESH_SECRET, {
    algorithms: [JWT_ALGORITHM],
    issuer: 'wmpc',
    audience: 'wmpc-api',
  }) as RefreshTokenPayload;
}
