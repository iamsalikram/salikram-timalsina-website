import type { UserRecord } from './types';

function decodeBase64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function decodeBase64UrlToJson<T>(input: string): T {
  const bytes = decodeBase64UrlToBytes(input);
  const text = new TextDecoder().decode(bytes);
  return JSON.parse(text) as T;
}

export function sanitizeUrl(url: string | undefined | null): string {
  if (!url) return '#';
  const trimmed = url.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  if (trimmed.startsWith('#')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
      return trimmed;
    }
    return '#';
  } catch {
    return '#';
  }
}

export function sanitizeHtml(input: string): string {
  if (!input) return '';
  return input
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/<(iframe|object|embed|form|meta|link|base|svg|math)[\s\S]*?>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(iframe|object|embed|form|meta|link|base|svg|math)[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(['"])[\s\S]*?\1/gi, '')
    .replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, '')
    .replace(/(href|src|action|formaction)\s*=\s*(['"])\s*(javascript|vbscript|data:text\/html):[^'"]*\2/gi, '$1="#"');
}

export function escapeHtml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeXml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function isSafePublicMediaKey(key: string): boolean {
  const clean = key.replace(/^\/+/, '');
  if (!clean || clean.length > 512) return false;
  if (clean.includes('..') || clean.includes('\\') || clean.includes('\0')) return false;
  const lowered = clean.toLowerCase();
  if (
    lowered.startsWith('backups/') ||
    lowered.startsWith('private/') ||
    lowered.startsWith('secrets/') ||
    lowered.startsWith('.env') ||
    lowered.startsWith('aistudio/') ||
    lowered.startsWith('assets/aistudio/')
  ) {
    return false;
  }
  return /^[a-zA-Z0-9._\-\/]+$/.test(clean);
}

export const ROLE_DEFAULT_PERMISSIONS: Record<UserRecord['role'], string[]> = {
  owner: ['*'],
  administrator: [
    'dashboard.read',
    'home.write',
    'articles.write',
    'pages.write',
    'videos.write',
    'gallery.write',
    'documents.write',
    'media.write',
    'categories.write',
    'navigation.write',
    'appearance.write',
    'ads.write',
    'comments.moderate',
    'messages.write',
    'newsletter.write',
    'announcements.write',
    'analytics.read',
    'seo.write',
    'integrations.write',
    'settings.write',
    'maintenance.write',
    'backup.read',
  ],
  editor: [
    'dashboard.read',
    'articles.write',
    'pages.write',
    'videos.write',
    'gallery.write',
    'documents.write',
    'media.write',
    'categories.write',
    'comments.moderate',
    'announcements.write',
    'analytics.read',
  ],
  custom: ['dashboard.read'],
};

export function hasPermission(
  user: Pick<UserRecord, 'role' | 'permissions' | 'status'> | null | undefined,
  requiredPermission: string
): boolean {
  if (!user || user.status !== 'active') return false;
  if (user.role === 'owner') return true;
  const explicit = Array.isArray(user.permissions) ? user.permissions : [];
  if (explicit.includes('*')) return true;
  const roleDefaults = ROLE_DEFAULT_PERMISSIONS[user.role] || [];
  const merged = new Set([...roleDefaults, ...explicit]);
  if (merged.has(requiredPermission)) return true;
  const prefix = requiredPermission.split('.')[0];
  return merged.has(`${prefix}.*`);
}

interface JwksCacheEntry {
  fetchedAt: number;
  keys: Record<string, unknown>[];
}

const jwksCache = new Map<string, JwksCacheEntry>();

export interface CfAccessVerifyOptions {
  teamDomain: string;
  audience: string;
  nowSec?: number;
  jwksOverride?: { keys: Record<string, unknown>[] };
  fetchImpl?: typeof fetch;
}

export async function verifyCloudflareAccessJwt(
  jwt: string,
  options: CfAccessVerifyOptions
): Promise<{ email: string; sub?: string } | null> {
  const teamDomain = options.teamDomain?.trim().replace(/^https?:\/\//, '').replace(/\/$/, '');
  const audience = options.audience?.trim();
  if (!teamDomain || !audience || !jwt) return null;

  try {
    const parts = jwt.split('.');
    if (parts.length !== 3) return null;
    const header = decodeBase64UrlToJson<{ kid?: string; alg?: string }>(parts[0]);
    const payload = decodeBase64UrlToJson<{
      aud?: string | string[];
      iss?: string;
      exp?: number;
      nbf?: number;
      iat?: number;
      email?: string;
      sub?: string;
    }>(parts[1]);

    if (header.alg !== 'RS256') return null;

    const nowSec = options.nowSec ?? Math.floor(Date.now() / 1000);
    const skew = 60;
    if (!payload.exp || payload.exp + skew < nowSec) return null;
    if (payload.nbf && payload.nbf - skew > nowSec) return null;
    if (payload.iat && payload.iat - skew > nowSec) return null;

    const expectedIss = `https://${teamDomain}`;
    if (payload.iss !== expectedIss) return null;

    const audList = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!audList.includes(audience)) return null;

    const normalizedEmail = (payload.email || '').trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes('@')) return null;

    let keys: Record<string, unknown>[] | undefined = options.jwksOverride?.keys;
    if (!keys) {
      const cached = jwksCache.get(expectedIss);
      if (cached && Date.now() - cached.fetchedAt < 5 * 60_000) {
        keys = cached.keys;
      } else {
        const doFetch = options.fetchImpl || fetch;
        const jwksRes = await doFetch(`${expectedIss}/cdn-cgi/access/certs`);
        if (!jwksRes.ok) return null;
        const jwks = (await jwksRes.json()) as { keys?: Record<string, unknown>[] };
        keys = jwks.keys || [];
        jwksCache.set(expectedIss, { fetchedAt: Date.now(), keys });
      }
    }

    const jwk = keys.find((k) => !header.kid || k.kid === header.kid);
    if (!jwk) return null;

    const cryptoKey = await globalThis.crypto.subtle.importKey(
      'jwk',
      jwk as JsonWebKey,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const data = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const signature = decodeBase64UrlToBytes(parts[2]);
    const valid = await globalThis.crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      cryptoKey,
      signature as BufferSource,
      data as BufferSource
    );
    return valid ? { email: normalizedEmail, sub: payload.sub } : null;
  } catch {
    return null;
  }
}

export interface TurnstileVerifyOptions {
  siteKey?: string;
  secretKey?: string;
  token?: string;
  remoteIp?: string;
  expectedAction?: string;
  expectedHostname?: string;
  allowUnconfiguredDevSkip?: boolean;
  fetchImpl?: typeof fetch;
}

export async function verifyTurnstileToken(
  options: TurnstileVerifyOptions
): Promise<{ ok: boolean; skipped?: boolean; status?: number; error?: string }> {
  const siteKey = (options.siteKey || '').trim();
  const secret = (options.secretKey || '').trim();
  const token = (options.token || '').trim();

  if (!secret || (options.siteKey !== undefined && !siteKey)) {
    if (options.allowUnconfiguredDevSkip && !secret && !siteKey) {
      return { ok: true, skipped: true };
    }
    return {
      ok: false,
      status: 503,
      error: 'Human verification service is temporarily unavailable. Please try again later.',
    };
  }

  if (!token) {
    return {
      ok: false,
      status: 403,
      error: 'Verification challenge is required. Please complete Turnstile check.',
    };
  }

  try {
    const form = new URLSearchParams();
    form.set('secret', secret);
    form.set('response', token);
    if (options.remoteIp) form.set('remoteip', options.remoteIp);

    const doFetch = options.fetchImpl || fetch;
    const res = await doFetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
    if (!res.ok) {
      return { ok: false, status: 503, error: 'Verification service temporarily unavailable.' };
    }
    const body = (await res.json()) as {
      success?: boolean;
      action?: string;
      hostname?: string;
      'error-codes'?: string[];
    };
    if (!body.success) {
      return {
        ok: false,
        status: 403,
        error: `Human verification failed (${(body['error-codes'] || ['invalid-input-response']).join(', ')}).`,
      };
    }
    if (options.expectedAction && body.action !== options.expectedAction) {
      return { ok: false, status: 403, error: 'Verification action mismatch.' };
    }
    if (options.expectedHostname && body.hostname !== options.expectedHostname) {
      return { ok: false, status: 403, error: 'Verification hostname mismatch.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, status: 503, error: 'Could not verify Turnstile challenge.' };
  }
}
