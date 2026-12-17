import crypto from 'node:crypto';
import path from 'node:path';
import {
  escapeHtml,
  escapeXml,
  hasPermission,
  isSafePublicMediaKey,
  sanitizeHtml,
  sanitizeUrl,
  verifyCloudflareAccessJwt as verifyCfJwtPortable,
  verifyTurnstileToken,
} from '../shared/securityHelpers';

export {
  escapeHtml,
  escapeXml,
  hasPermission,
  isSafePublicMediaKey,
  sanitizeHtml,
  sanitizeUrl,
  verifyTurnstileToken,
};

let ephemeralSessionKey: Buffer | null = null;

function getSessionSecret(): Buffer {
  const envSecret = process.env.ADMIN_SESSION_SECRET;
  if (envSecret && envSecret.length >= 16) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  if (!ephemeralSessionKey) {
    ephemeralSessionKey = crypto.randomBytes(32);
  }
  return ephemeralSessionKey;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const expected = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (expected.length !== derived.length) return false;
  return crypto.timingSafeEqual(expected, derived);
}

export interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  role: 'owner' | 'administrator' | 'editor' | 'custom';
  exp: number;
}

export function signSessionToken(payload: Omit<SessionPayload, 'exp'>, ttlSeconds = 60 * 60 * 8): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function confinePath(baseDir: string, targetFile: string): string | null {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, targetFile);
  if (resolvedTarget === resolvedBase || resolvedTarget.startsWith(resolvedBase + path.sep)) {
    return resolvedTarget;
  }
  return null;
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(key: string, maxRequests = 15, windowMs = 60_000): boolean {
  const now = Date.now();
  const current = rateBuckets.get(key);
  if (!current || current.resetAt < now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= maxRequests) {
    return false;
  }
  current.count += 1;
  return true;
}

export async function verifyCloudflareAccessJwt(jwt: string): Promise<{ email: string } | null> {
  const teamDomain = process.env.CF_ACCESS_TEAM_DOMAIN?.trim() || 'iamsalikram.cloudflareaccess.com';
  const audience = process.env.CF_ACCESS_AUDIENCE?.trim() || '';
  const result = await verifyCfJwtPortable(jwt, { teamDomain, audience });
  return result ? { email: result.email } : null;
}
