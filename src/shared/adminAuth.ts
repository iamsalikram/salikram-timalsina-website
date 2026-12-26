// Portable single-owner authentication utilities for Cloudflare Workers & Node.js.
// Uses standard WebCrypto APIs exclusively (zero Node-only runtime dependencies).

import { sanitizeUrl } from './securityHelpers';
import { SALIKRAM_ASSET_URLS } from './salikramTemplateAssets';

export type AdminAuthMode = 'access' | 'transition' | 'native';

export interface AdminAuthModeResolution {
  mode: AdminAuthMode | 'invalid';
  raw: string;
  error: string | null;
}

export const HOST_SESSION_COOKIE_NAME = '__Host-st_admin_session';
export const DEV_SESSION_COOKIE_NAME = 'st_admin_session';

export const SESSION_MAX_AGE_NORMAL_SEC = 12 * 60 * 60; // 12 hours
export const SESSION_MAX_AGE_REMEMBER_SEC = 7 * 24 * 60 * 60; // 7 days
export const SESSION_INACTIVITY_NORMAL_SEC = 4 * 60 * 60; // 4 hours
export const SESSION_INACTIVITY_REMEMBER_SEC = 48 * 60 * 60; // 48 hours
export const RESET_TOKEN_TTL_SEC = 15 * 60; // 15 minutes
export const MFA_CHALLENGE_TTL_SEC = 5 * 60; // 5 minutes
export const REAUTH_FRESHNESS_SEC = 10 * 60; // 10 minutes
export const INITIAL_SETUP_RECENT_ACCESS_SEC = 15 * 60; // 15 minutes
export const MIN_PASSWORD_LENGTH = 15;
export const MAX_PASSWORD_LENGTH = 256;

// Cloudflare Workers SubtleCrypto caps PBKDF2 iterations at 100,000.
// We combine 100,000 iterations with a 16-byte random salt, versioned hash format,
// optional server-side HMAC-SHA-256 pepper (AUTH_PASSWORD_PEPPER), 15+ char passphrase policy,
// rate limits, progressive delays, Turnstile verification, and optional TOTP MFA.
export const PBKDF2_ITERATIONS = 100_000;
export const PASSWORD_HASH_VERSION = 'pbkdf2_sha256_v1';

export interface AdminLoginAppearance {
  logoUrl: string;
  desktopBackgroundUrl: string;
  mobileBackgroundUrl: string;
  backgroundFocalPoint: string;
  overlayOpacity: number;
  displayName: string;
  displayNameNe: string;
  welcomeHeading: string;
  welcomeHeadingNe: string;
  subtitle: string;
  subtitleNe: string;
  quote: string;
  quoteNe: string;
  signatureUrl: string;
  accentColor: string;
  showLanguageSelector: boolean;
  showClockDate: boolean;
  showBackground: boolean;
  showReturnLink: boolean;
}

export const DEFAULT_ADMIN_LOGIN_APPEARANCE: AdminLoginAppearance = {
  logoUrl: SALIKRAM_ASSET_URLS.branding.logoAdmin,
  desktopBackgroundUrl: SALIKRAM_ASSET_URLS.admin.loginDesktop,
  mobileBackgroundUrl: SALIKRAM_ASSET_URLS.admin.loginMobile,
  backgroundFocalPoint: '50% 42%',
  overlayOpacity: 0.56,
  displayName: 'Salikram Timalsina',
  displayNameNe: 'सालिकराम तिमल्सिना',
  welcomeHeading: 'Welcome back, Salikram',
  welcomeHeadingNe: 'पुनः स्वागत छ, सालिकराम',
  subtitle: 'Sign in to manage your digital space.',
  subtitleNe: 'आफ्नो डिजिटल स्थान व्यवस्थापन गर्न साइन इन गर्नुहोस्।',
  quote: 'Words I write. Places I explore. Moments I capture.',
  quoteNe: 'म लेख्ने शब्दहरू। म घुम्ने ठाउँहरू। म कैद गर्ने क्षणहरू।',
  signatureUrl: '',
  accentColor: '#FF7000',
  showLanguageSelector: true,
  showClockDate: true,
  showBackground: true,
  showReturnLink: true,
};

const SAFE_HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const SAFE_FOCAL_POINT = /^\d{1,3}%\s+\d{1,3}%$/;

function sanitizeSafeAssetUrl(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const cleaned = sanitizeUrl(trimmed);
  if (cleaned === '#' || cleaned.startsWith('mailto:')) return fallback;
  return cleaned.slice(0, 500);
}

function sanitizeText(raw: unknown, fallback: string, maxLen: number): string {
  if (typeof raw !== 'string') return fallback;
  return raw.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

export function sanitizeAdminLoginAppearance(input: unknown): AdminLoginAppearance {
  const src = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const d = DEFAULT_ADMIN_LOGIN_APPEARANCE;
  const focalRaw = typeof src.backgroundFocalPoint === 'string' ? src.backgroundFocalPoint.trim() : d.backgroundFocalPoint;
  const opacityNum = typeof src.overlayOpacity === 'number' ? src.overlayOpacity : Number(src.overlayOpacity);
  const clampedOpacity = Number.isFinite(opacityNum) ? Math.min(0.92, Math.max(0.15, opacityNum)) : d.overlayOpacity;
  const accentRaw = typeof src.accentColor === 'string' ? src.accentColor.trim() : d.accentColor;

  return {
    logoUrl: sanitizeSafeAssetUrl(src.logoUrl, d.logoUrl),
    desktopBackgroundUrl: sanitizeSafeAssetUrl(src.desktopBackgroundUrl, d.desktopBackgroundUrl),
    mobileBackgroundUrl: sanitizeSafeAssetUrl(src.mobileBackgroundUrl, d.mobileBackgroundUrl),
    backgroundFocalPoint: SAFE_FOCAL_POINT.test(focalRaw) ? focalRaw : d.backgroundFocalPoint,
    overlayOpacity: Number(clampedOpacity.toFixed(2)),
    displayName: sanitizeText(src.displayName, d.displayName, 80) || d.displayName,
    displayNameNe: sanitizeText(src.displayNameNe, d.displayNameNe, 80) || d.displayNameNe,
    welcomeHeading: sanitizeText(src.welcomeHeading, d.welcomeHeading, 90) || d.welcomeHeading,
    welcomeHeadingNe: sanitizeText(src.welcomeHeadingNe, d.welcomeHeadingNe, 90) || d.welcomeHeadingNe,
    subtitle: sanitizeText(src.subtitle, d.subtitle, 140) || d.subtitle,
    subtitleNe: sanitizeText(src.subtitleNe, d.subtitleNe, 140) || d.subtitleNe,
    quote: sanitizeText(src.quote, d.quote, 200),
    quoteNe: sanitizeText(src.quoteNe, d.quoteNe, 200),
    signatureUrl: sanitizeSafeAssetUrl(src.signatureUrl, d.signatureUrl),
    accentColor: SAFE_HEX_COLOR.test(accentRaw) ? accentRaw.toUpperCase() : d.accentColor,
    showLanguageSelector: src.showLanguageSelector !== false,
    showClockDate: src.showClockDate !== false,
    showBackground: src.showBackground !== false,
    showReturnLink: src.showReturnLink !== false,
  };
}

export function resolveAdminAuthMode(rawValue: string | undefined | null): AdminAuthModeResolution {
  const raw = (rawValue || '').trim().toLowerCase();
  if (!raw) {
    return { mode: 'access', raw: '', error: null };
  }
  if (raw === 'access' || raw === 'transition' || raw === 'native') {
    return { mode: raw, raw, error: null };
  }
  return {
    mode: 'invalid',
    raw,
    error: `Invalid ADMIN_AUTH_MODE "${raw}". Expected access, transition, or native.`,
  };
}

export function resolveApprovedOwnerEmail(rawValue: string | undefined | null): string | null {
  const normalized = (rawValue || '').trim().toLowerCase();
  if (!normalized || normalized.length > 254) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) return null;
  return normalized;
}

export interface PasswordStrengthResult {
  valid: boolean;
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Too short' | 'Weak' | 'Fair' | 'Strong' | 'Very strong';
  errors: string[];
  checks: Array<{ id: string; label: string; passed: boolean }>;
}

const COMMON_WEAK_SUBSTRINGS = ['password', '123456', 'qwerty', 'admin123', 'salikram123', 'letmein', 'iloveyou'];

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const pw = typeof password === 'string' ? password : '';
  const hasMinLen = pw.length >= MIN_PASSWORD_LENGTH;
  const withinMaxLen = pw.length <= MAX_PASSWORD_LENGTH;
  const hasUpper = /[A-Z]/.test(pw);
  const hasLower = /[a-z]/.test(pw);
  const hasDigit = /\d/.test(pw);
  const hasSymbol = /[^A-Za-z0-9\s]/.test(pw);
  const hasSpace = /\s/.test(pw.trim());
  const isLongPassphrase = pw.length >= 22;
  const lower = pw.toLowerCase();
  const hasRepeatedRun = /(.)\1{4,}/.test(pw);
  const containsCommon = COMMON_WEAK_SUBSTRINGS.some((s) => lower.includes(s));

  const classCount = [hasUpper, hasLower, hasDigit, hasSymbol].filter(Boolean).length;
  const notTrivial = !hasRepeatedRun && !containsCommon;

  const errors: string[] = [];
  if (!hasMinLen) errors.push(`Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`);
  if (!withinMaxLen) errors.push(`Password must be at most ${MAX_PASSWORD_LENGTH} characters long.`);
  if (hasRepeatedRun) errors.push('Avoid repeating the same character 5 or more times.');
  if (containsCommon) errors.push('Avoid common dictionary passwords like "password" or "123456".');
  if (!isLongPassphrase && classCount < 2) {
    errors.push('Use a mix of letters, numbers, symbols, or a longer passphrase (22+ characters).');
  }

  let rawScore = 0;
  if (pw.length >= MIN_PASSWORD_LENGTH) rawScore += 1;
  if (pw.length >= 20 || hasSpace) rawScore += 1;
  if (classCount >= 3 || (isLongPassphrase && classCount >= 2)) rawScore += 1;
  if (pw.length >= 24 && (classCount >= 3 || hasSpace) && notTrivial) rawScore += 1;
  if (!hasMinLen || !notTrivial) rawScore = Math.min(rawScore, 1);

  const score = Math.max(0, Math.min(4, rawScore)) as 0 | 1 | 2 | 3 | 4;
  const labels: Record<number, PasswordStrengthResult['label']> = {
    0: 'Too short',
    1: 'Weak',
    2: 'Fair',
    3: 'Strong',
    4: 'Very strong',
  };

  return {
    valid: errors.length === 0,
    score,
    label: labels[score],
    errors,
    checks: [
      { id: 'length', label: `At least ${MIN_PASSWORD_LENGTH} characters`, passed: hasMinLen && withinMaxLen },
      { id: 'variety', label: 'Mixed character types or 22+ char passphrase', passed: classCount >= 2 || isLongPassphrase },
      { id: 'common', label: 'No common or heavily repeated patterns', passed: notTrivial && pw.length > 0 },
    ],
  };
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  const b64 = typeof btoa === 'function' ? btoa(bin) : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  const bin = typeof atob === 'function' ? atob(padded) : Buffer.from(padded, 'base64').toString('binary');
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  const len = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < len; i += 1) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

export function generateOpaqueToken(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

export async function hashIpAddress(ip: string, salt = 'st-auth-ip-v1'): Promise<string> {
  const clean = (ip || 'unknown').trim().slice(0, 64);
  const full = await sha256Hex(`${salt}|${clean}`);
  return full.slice(0, 20);
}

async function applyPasswordPepper(password: string, pepper?: string): Promise<Uint8Array> {
  const normalized = password.normalize('NFKC');
  const pwBytes = new TextEncoder().encode(normalized);
  const cleanPepper = (pepper || '').trim();
  if (!cleanPepper) return pwBytes;
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(cleanPepper) as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await globalThis.crypto.subtle.sign('HMAC', key, pwBytes as BufferSource);
  return new Uint8Array(sig);
}

export async function hashOwnerPassword(
  password: string,
  options?: { iterations?: number; pepper?: string }
): Promise<string> {
  const iterations = Math.min(PBKDF2_ITERATIONS, Math.max(10_000, options?.iterations ?? PBKDF2_ITERATIONS));
  const salt = new Uint8Array(16);
  globalThis.crypto.getRandomValues(salt);
  const secretBytes = await applyPasswordPepper(password, options?.pepper);
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    secretBytes as BufferSource,
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derivedBits = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  const pepFlag = (options?.pepper || '').trim() ? 'p1' : 'p0';
  return `pbkdf2_sha256$v1$${pepFlag}$${iterations}$${bytesToBase64Url(salt)}$${bytesToBase64Url(new Uint8Array(derivedBits))}`;
}

export async function verifyOwnerPassword(
  password: string,
  storedHash: string | null | undefined,
  options?: { pepper?: string }
): Promise<boolean> {
  if (!storedHash || typeof password !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'pbkdf2_sha256' || parts[1] !== 'v1') return false;
  const pepFlag = parts[2];
  const iterations = Number(parts[3]);
  if (!Number.isInteger(iterations) || iterations < 10_000 || iterations > PBKDF2_ITERATIONS) return false;
  const pepperToUse = pepFlag === 'p1' ? options?.pepper : '';
  if (pepFlag === 'p1' && !(pepperToUse || '').trim()) {
    // Fail closed if a peppered hash exists but the AUTH_PASSWORD_PEPPER secret is missing
    return false;
  }

  try {
    const salt = base64UrlToBytes(parts[4]);
    const expectedB64 = parts[5];
    const secretBytes = await applyPasswordPepper(password, pepperToUse);
    const keyMaterial = await globalThis.crypto.subtle.importKey(
      'raw',
      secretBytes as BufferSource,
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );
    const derivedBits = await globalThis.crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: salt as BufferSource,
        iterations,
        hash: 'SHA-256',
      },
      keyMaterial,
      256
    );
    const actualB64 = bytesToBase64Url(new Uint8Array(derivedBits));
    return constantTimeEqual(actualB64, expectedB64);
  } catch {
    return false;
  }
}

// ===== AES-256-GCM Secret Encryption (for TOTP MFA secrets at rest in D1) =====

async function deriveAesKey(rawSecret: string): Promise<CryptoKey> {
  const hash = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(rawSecret));
  return globalThis.crypto.subtle.importKey('raw', hash, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function encryptSensitiveValue(plaintext: string, encryptionKeySecret: string): Promise<string> {
  if (!encryptionKeySecret || encryptionKeySecret.trim().length < 16) {
    throw new Error('AUTH_ENCRYPTION_KEY secret is required (minimum 16 characters).');
  }
  const key = await deriveAesKey(encryptionKeySecret.trim());
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(iv);
  const cipher = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    new TextEncoder().encode(plaintext) as BufferSource
  );
  return `aes256gcm$v1$${bytesToBase64Url(iv)}$${bytesToBase64Url(new Uint8Array(cipher))}`;
}

export async function decryptSensitiveValue(ciphertext: string, encryptionKeySecret: string): Promise<string | null> {
  if (!ciphertext || !encryptionKeySecret || encryptionKeySecret.trim().length < 16) return null;
  const parts = ciphertext.split('$');
  if (parts.length !== 4 || parts[0] !== 'aes256gcm' || parts[1] !== 'v1') return null;
  try {
    const key = await deriveAesKey(encryptionKeySecret.trim());
    const iv = base64UrlToBytes(parts[2]);
    const cipherBytes = base64UrlToBytes(parts[3]);
    const plain = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      cipherBytes as BufferSource
    );
    return new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}

// ===== RFC 6238 TOTP (Authenticator App MFA) — Pure WebCrypto =====

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return out;
}

export function base32Decode(input: string): Uint8Array {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < clean.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export function generateTotpSecret(byteLength = 20): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return base32Encode(bytes);
}

export function buildOtpAuthUri(params: { secret: string; accountEmail: string; issuer?: string }): string {
  const issuer = params.issuer || 'Salikram Timalsina CMS';
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(params.accountEmail)}`;
  return `otpauth://totp/${label}?secret=${encodeURIComponent(params.secret)}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}

export async function generateTotpCodeForStep(secretBase32: string, step: number): Promise<string> {
  const keyBytes = base32Decode(secretBase32);
  const counter = new Uint8Array(8);
  let remaining = step;
  for (let i = 7; i >= 0; i -= 1) {
    counter[i] = remaining & 0xff;
    remaining = Math.floor(remaining / 256);
  }
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    keyBytes as BufferSource,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  );
  const hmac = new Uint8Array(await globalThis.crypto.subtle.sign('HMAC', key, counter as BufferSource));
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binCode =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binCode % 1_000_000).padStart(6, '0');
}

export async function verifyTotpCode(
  secretBase32: string,
  submittedCode: string,
  options?: { nowMs?: number; window?: number; lastAcceptedStep?: number | null }
): Promise<{ ok: boolean; step: number | null }> {
  const cleanCode = (submittedCode || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleanCode)) return { ok: false, step: null };
  const nowMs = options?.nowMs ?? Date.now();
  const window = options?.window ?? 1;
  const currentStep = Math.floor(nowMs / 1000 / 30);

  for (let offset = -window; offset <= window; offset += 1) {
    const candidateStep = currentStep + offset;
    if (options?.lastAcceptedStep !== undefined && options.lastAcceptedStep !== null && candidateStep <= options.lastAcceptedStep) {
      continue; // Replay protection
    }
    const expected = await generateTotpCodeForStep(secretBase32, candidateStep);
    if (constantTimeEqual(expected, cleanCode)) {
      return { ok: true, step: candidateStep };
    }
  }
  return { ok: false, step: null };
}

const RECOVERY_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRecoveryCodes(count = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const rand = new Uint8Array(12);
    globalThis.crypto.getRandomValues(rand);
    let raw = '';
    for (let j = 0; j < 12; j += 1) {
      raw += RECOVERY_CHARS[rand[j] % RECOVERY_CHARS.length];
    }
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`);
  }
  return codes;
}

export function normalizeRecoveryCode(raw: string): string {
  return (raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

// ===== Cookie & Device Parsing Helpers =====

export function getSessionCookieName(isHttps: boolean): string {
  return isHttps ? HOST_SESSION_COOKIE_NAME : DEV_SESSION_COOKIE_NAME;
}

export function buildSessionCookieHeader(params: {
  token: string;
  maxAgeSeconds: number;
  isHttps: boolean;
}): string {
  const name = getSessionCookieName(params.isHttps);
  const maxAge = Math.max(0, Math.floor(params.maxAgeSeconds));
  if (params.isHttps) {
    // Strictly host-only __Host- cookie (no Domain attribute, Path=/, Secure, HttpOnly, SameSite=Lax)
    return `${name}=${params.token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
  }
  return `${name}=${params.token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
}

export function buildClearSessionCookieHeader(isHttps: boolean): string {
  const name = getSessionCookieName(isHttps);
  if (isHttps) {
    return `${name}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
  }
  return `${name}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export function parseCookieHeader(cookieHeader: string | null | undefined, cookieName: string): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const part of pairs) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === cookieName) {
      return part.slice(idx + 1).trim() || null;
    }
  }
  return null;
}

export function parseSessionDeviceInfo(userAgent: string | null | undefined): {
  browserLabel: string;
  osLabel: string;
  deviceLabel: string;
} {
  const ua = userAgent || '';
  let browserLabel = 'Browser';
  if (/Edg\//i.test(ua)) browserLabel = 'Microsoft Edge';
  else if (/OPR\//i.test(ua) || /Opera/i.test(ua)) browserLabel = 'Opera';
  else if (/Firefox\//i.test(ua)) browserLabel = 'Firefox';
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browserLabel = 'Chrome';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browserLabel = 'Safari';

  let osLabel = 'Unknown OS';
  if (/iPhone/i.test(ua)) osLabel = 'iPhone';
  else if (/iPad/i.test(ua)) osLabel = 'iPad';
  else if (/Android/i.test(ua)) osLabel = 'Android';
  else if (/Windows NT/i.test(ua)) osLabel = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) osLabel = 'macOS';
  else if (/Linux/i.test(ua)) osLabel = 'Linux';

  return {
    browserLabel,
    osLabel,
    deviceLabel: `${browserLabel} on ${osLabel}`,
  };
}
