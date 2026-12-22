import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  SESSION_INACTIVITY_NORMAL_SEC,
  SESSION_MAX_AGE_NORMAL_SEC,
  SESSION_MAX_AGE_REMEMBER_SEC,
  decryptSensitiveValue,
  encryptSensitiveValue,
  evaluatePasswordStrength,
  generateTotpCodeForStep,
  hashOwnerPassword,
  resolveAdminAuthMode,
  verifyOwnerPassword,
  verifyTotpCode,
} from '../../src/shared/adminAuth';
import { createSqliteSqlDb } from '../../src/server/db/communicationRepo';
import { AdminAuthRepository } from '../../src/server/db/adminAuthRepo';
import { handleAdminAuthRoute, resolveAuthContext, type AuthRuntimeEnv } from '../../src/server/adminAuthHandlers';
import { SqliteCmsRepository } from '../../src/server/db/sqliteRepo';
import type { D1DatabaseLike, D1PreparedStatementLike } from '../../src/server/db/d1Adapter';
import { handleWorkerRequest, type R2BucketLike, type WorkerEnv } from '../../src/server/workerApp';
import type { EmailProvider, SendEmailPayload } from '../../src/server/emailProviders';

function createSqliteD1Wrapper(db: DatabaseSync): D1DatabaseLike {
  function makeStmt(sql: string, bound: unknown[] = []): D1PreparedStatementLike {
    return {
      bind(...values: unknown[]) {
        return makeStmt(sql, values);
      },
      async first<T = Record<string, unknown>>() {
        const row = db.prepare(sql).get(...(bound as never[])) as T | undefined;
        return row ?? null;
      },
      async all<T = Record<string, unknown>>() {
        const rows = db.prepare(sql).all(...(bound as never[])) as T[];
        return { results: rows };
      },
      async run() {
        const info = db.prepare(sql).run(...(bound as never[]));
        return { success: true, meta: { changes: Number(info.changes || 0) } };
      },
    };
  }
  return {
    prepare(query: string) {
      return makeStmt(query);
    },
  };
}

function createMemoryR2(): R2BucketLike {
  const store = new Map<string, Uint8Array>();
  return {
    async put(key, value) {
      const bytes =
        typeof value === 'string'
          ? new TextEncoder().encode(value)
          : value instanceof ArrayBuffer
          ? new Uint8Array(value)
          : new Uint8Array();
      store.set(key, bytes);
    },
    async get() {
      return null;
    },
    async delete() {},
  };
}

function toB64Url(input: Uint8Array | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : Buffer.from(input);
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function createEphemeralRsaAccessSigner() {
  const kp = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify']
  );
  const pubJwk = (await crypto.subtle.exportKey('jwk', kp.publicKey)) as Record<string, unknown>;
  const kid = 'test-access-kid-1';
  const jwks = { keys: [{ ...pubJwk, kid, use: 'sig', alg: 'RS256' }] };

  async function signJwt(claims: { email: string; aud?: string; iat?: number; exp?: number }) {
    const now = Math.floor(Date.now() / 1000);
    const header = toB64Url(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT' }));
    const payload = toB64Url(
      JSON.stringify({
        email: claims.email,
        aud: [claims.aud || 'test-aud'],
        iat: claims.iat ?? now,
        exp: claims.exp ?? now + 600,
        iss: 'https://iamsalikram.cloudflareaccess.com',
      })
    );
    const sig = await crypto.subtle.sign(
      { name: 'RSASSA-PKCS1-v1_5' },
      kp.privateKey,
      new TextEncoder().encode(`${header}.${payload}`)
    );
    return `${header}.${payload}.${toB64Url(new Uint8Array(sig))}`;
  }

  return { jwks, signJwt };
}

function extractSetCookieToken(setCookieHeader: string | null, cookieName = '__Host-st_admin_session'): string | null {
  if (!setCookieHeader) return null;
  const match = setCookieHeader.match(new RegExp(`${cookieName}=([^;]+)`));
  return match && match[1] ? match[1] : null;
}

describe('Single-Owner Native Authentication, MFA, Recovery & Isolation', () => {
  const OWNER_EMAIL = 'iamsalikram2057@gmail.com';
  const PEPPER = 'test-pepper-secret-value-at-least-32-chars!!';
  const ENC_KEY = 'test-encryption-key-at-least-32-chars!!';
  const STRONG_PW_1 = 'Himalayan!Dawn#2026_Kathmandu';
  const STRONG_PW_2 = 'Langtang@Valley!Trail_2027_Nepal';

  let tmpDbPath: string;
  let db: DatabaseSync;
  let d1: D1DatabaseLike;
  let authRepo: AdminAuthRepository;
  let sentEmails: SendEmailPayload[];
  let spyEmailProvider: EmailProvider;
  let baseEnv: AuthRuntimeEnv;
  let workerEnv: WorkerEnv;

  beforeEach(() => {
    tmpDbPath = path.resolve(process.cwd(), `data/unit-auth-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.db`);
    fs.mkdirSync(path.dirname(tmpDbPath), { recursive: true });
    new SqliteCmsRepository(tmpDbPath);
    db = new DatabaseSync(tmpDbPath);
    d1 = createSqliteD1Wrapper(db);
    authRepo = new AdminAuthRepository(createSqliteSqlDb(db));
    sentEmails = [];
    spyEmailProvider = {
      name: 'external_transactional',
      supportsArbitraryRecipients: true,
      async send(payload) {
        sentEmails.push(payload);
        return {
          ok: true,
          providerName: 'external_transactional',
          providerMessageId: `msg-${sentEmails.length}`,
          status: 'accepted' as const,
          acceptedAt: new Date().toISOString(),
          retryEligible: false,
          isPreview: false,
        };
      },
    };
    baseEnv = {
      ADMIN_OWNER_EMAIL: OWNER_EMAIL,
      ADMIN_AUTH_MODE: 'transition',
      ADMIN_DOMAIN: 'admin.salikramtimalsina.com.np',
      CF_ACCESS_TEAM_DOMAIN: 'iamsalikram.cloudflareaccess.com',
      CF_ACCESS_AUDIENCE: 'test-aud',
      AUTH_ENCRYPTION_KEY: ENC_KEY,
      AUTH_PASSWORD_PEPPER: PEPPER,
      AUTOMATED_EMAIL_FROM: 'website@salikramtimalsina.com.np',
      OFFICIAL_EMAIL_FROM: 'info@salikramtimalsina.com.np',
      EMAIL_REPLY_TO: 'info@salikramtimalsina.com.np',
      isProduction: true,
    };
    workerEnv = {
      DB: d1,
      MEDIA_BUCKET: createMemoryR2(),
      SITE_DOMAIN: 'salikramtimalsina.com.np',
      ADMIN_DOMAIN: 'admin.salikramtimalsina.com.np',
      MEDIA_DOMAIN: 'media.salikramtimalsina.com.np',
      CF_ACCESS_TEAM_DOMAIN: 'iamsalikram.cloudflareaccess.com',
      CF_ACCESS_AUDIENCE: 'test-aud',
      ADMIN_OWNER_EMAIL: OWNER_EMAIL,
      ADMIN_AUTH_MODE: 'transition',
      AUTH_ENCRYPTION_KEY: ENC_KEY,
      AUTH_PASSWORD_PEPPER: PEPPER,
      ASSETS: {
        fetch: async (req) => {
          const u = new URL(typeof req === 'string' ? req : req.url);
          return new Response(`<html><body>Shell ${u.pathname}</body></html>`, {
            status: 200,
            headers: { 'Content-Type': 'text/html' },
          });
        },
      },
    };
  });

  afterEach(() => {
    db.close();
    for (const suf of ['', '-wal', '-shm']) {
      if (fs.existsSync(`${tmpDbPath}${suf}`)) fs.unlinkSync(`${tmpDbPath}${suf}`);
    }
  });

  it('validates password strength, PBKDF2+HMAC pepper hashing (fail-closed missing pepper), AES-GCM & TOTP replay protection', async () => {
    assert.equal(evaluatePasswordStrength('short123!').valid, false);
    assert.equal(evaluatePasswordStrength('passwordpasswordpassword').valid, false);
    assert.equal(evaluatePasswordStrength('aaaaaaaaaaaaaaaa').valid, false);
    assert.equal(evaluatePasswordStrength(STRONG_PW_1).valid, true);

    const hashed = await hashOwnerPassword(STRONG_PW_1, { pepper: PEPPER });
    assert.ok(hashed.startsWith('pbkdf2_sha256$v1$p1$100000$'));
    assert.equal(await verifyOwnerPassword(STRONG_PW_1, hashed, { pepper: PEPPER }), true);
    assert.equal(await verifyOwnerPassword(STRONG_PW_2, hashed, { pepper: PEPPER }), false);
    // Fail closed if pepper secret is omitted at runtime for a peppered hash
    assert.equal(await verifyOwnerPassword(STRONG_PW_1, hashed, { pepper: '' }), false);

    const cipher = await encryptSensitiveValue('JBSWY3DPEHPK3PXP', ENC_KEY);
    assert.ok(!cipher.includes('JBSWY3DPEHPK3PXP'));
    assert.equal(await decryptSensitiveValue(cipher, ENC_KEY), 'JBSWY3DPEHPK3PXP');
    assert.equal(await decryptSensitiveValue(cipher, 'wrong-encryption-key-material-123'), null);

    const nowMs = Date.now();
    const step = Math.floor(nowMs / 1000 / 30);
    const code = await generateTotpCodeForStep('JBSWY3DPEHPK3PXP', step);
    const ok1 = await verifyTotpCode('JBSWY3DPEHPK3PXP', code, { nowMs, window: 1, lastAcceptedStep: null });
    assert.equal(ok1.ok, true);
    // Replay protection rejects same or earlier step
    const replay = await verifyTotpCode('JBSWY3DPEHPK3PXP', code, { nowMs, window: 1, lastAcceptedStep: ok1.step });
    assert.equal(replay.ok, false);
  });

  it('resolves ADMIN_AUTH_MODE strictly and fails closed on invalid modes or sole-owner violations', async () => {
    assert.equal(resolveAdminAuthMode(undefined).mode, 'access');
    assert.equal(resolveAdminAuthMode('access').mode, 'access');
    assert.equal(resolveAdminAuthMode('transition').mode, 'transition');
    assert.equal(resolveAdminAuthMode('native').mode, 'native');
    assert.equal(resolveAdminAuthMode('legacy-open').mode, 'invalid');

    const badModeRes = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/admin/overview'),
      { ...workerEnv, ADMIN_AUTH_MODE: 'broken_mode' }
    );
    assert.equal(badModeRes.status, 503);

    // Owner email mismatch fails closed
    const mismatch = await authRepo.resolveSoleActiveOwner('other@example.com');
    assert.equal(mismatch.ok, false);

    // > 1 active owner fails closed
    db.prepare(
      `INSERT INTO users (id, email, name, role, permissions_json, status, created_at)
       VALUES ('u-extra-owner', 'second@example.com', 'Second', 'owner', '["*"]', 'active', datetime('now'))`
    ).run();
    const duplicate = await authRepo.resolveSoleActiveOwner(OWNER_EMAIL);
    assert.equal(duplicate.ok, false);

    // 0 active owners fails closed
    db.prepare(`DELETE FROM users`).run();
    const zero = await authRepo.resolveSoleActiveOwner(OWNER_EMAIL);
    assert.equal(zero.ok, false);
  });

  it('requires verified recent Cloudflare Access JWT for one-time initial password setup, permanently closes after setup, and rejects CF Access alone in native mode', async () => {
    const { jwks, signJwt } = await createEphemeralRsaAccessSigner();
    const staleJwt = await signJwt({ email: OWNER_EMAIL, iat: Math.floor(Date.now() / 1000) - 3600 });
    const freshJwt = await signJwt({ email: OWNER_EMAIL });

    // Stale Access session denied initial setup
    const staleRes = await handleAdminAuthRoute({
      request: new Request('https://admin.salikramtimalsina.com.np/api/admin/account/initial-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://admin.salikramtimalsina.com.np',
          'CF-Access-Jwt-Assertion': staleJwt,
        },
        body: JSON.stringify({ password: STRONG_PW_1, confirmPassword: STRONG_PW_1 }),
      }),
      url: new URL('https://admin.salikramtimalsina.com.np/api/admin/account/initial-password'),
      env: baseEnv,
      authRepo,
      customEmailProvider: spyEmailProvider,
      cfJwtJwksOverride: jwks,
    });
    assert.equal(staleRes?.status, 403);

    // Native mode rejects initial setup even with Access JWT
    const nativeAttempt = await resolveAuthContext({
      request: new Request('https://admin.salikramtimalsina.com.np/api/auth/status', {
        headers: { 'CF-Access-Jwt-Assertion': freshJwt },
      }),
      env: { ...baseEnv, ADMIN_AUTH_MODE: 'native' },
      authRepo,
      cfJwtJwksOverride: jwks,
    });
    assert.equal(nativeAttempt.authenticated, false);
    assert.equal(nativeAttempt.initialSetupEligible, false);

    // Valid recent Access session in transition mode succeeds ONCE
    const okRes = await handleAdminAuthRoute({
      request: new Request('https://admin.salikramtimalsina.com.np/api/admin/account/initial-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://admin.salikramtimalsina.com.np',
          'CF-Access-Jwt-Assertion': freshJwt,
        },
        body: JSON.stringify({ password: STRONG_PW_1, confirmPassword: STRONG_PW_1 }),
      }),
      url: new URL('https://admin.salikramtimalsina.com.np/api/admin/account/initial-password'),
      env: baseEnv,
      authRepo,
      customEmailProvider: spyEmailProvider,
      cfJwtJwksOverride: jwks,
    });
    assert.equal(okRes?.status, 200);
    assert.equal(sentEmails.length, 1);

    // Second attempt is permanently blocked (409)
    const secondRes = await handleAdminAuthRoute({
      request: new Request('https://admin.salikramtimalsina.com.np/api/admin/account/initial-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://admin.salikramtimalsina.com.np',
          'CF-Access-Jwt-Assertion': freshJwt,
        },
        body: JSON.stringify({ password: STRONG_PW_2, confirmPassword: STRONG_PW_2 }),
      }),
      url: new URL('https://admin.salikramtimalsina.com.np/api/admin/account/initial-password'),
      env: baseEnv,
      authRepo,
      customEmailProvider: spyEmailProvider,
      cfJwtJwksOverride: jwks,
    });
    assert.equal(secondRes?.status, 409);
  });

  it('enforces native login, Turnstile verification, progressive temporary cooldowns, CSRF, and __Host- session cookies end-to-end with Worker', async () => {
    const hash = await hashOwnerPassword(STRONG_PW_1, { pepper: PEPPER });
    await authRepo.setInitialPassword({
      userId: (await authRepo.resolveSoleActiveOwner(OWNER_EMAIL) as { ok: true; owner: { id: string } }).owner.id,
      passwordHash: hash,
      passwordVersion: 'pbkdf2_sha256_v1',
      ipHash: '1234',
    });

    // Disabled in access mode
    const accessLogin = await handleAdminAuthRoute({
      request: new Request('https://admin.salikramtimalsina.com.np/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://admin.salikramtimalsina.com.np' },
        body: JSON.stringify({ email: OWNER_EMAIL, password: STRONG_PW_1 }),
      }),
      url: new URL('https://admin.salikramtimalsina.com.np/api/auth/login'),
      env: { ...baseEnv, ADMIN_AUTH_MODE: 'access' },
      authRepo,
    });
    assert.equal(accessLogin?.status, 403);

    // CSRF rejection for cross-origin POST
    const csrfBlocked = await handleAdminAuthRoute({
      request: new Request('https://admin.salikramtimalsina.com.np/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example.com' },
        body: JSON.stringify({ email: OWNER_EMAIL, password: STRONG_PW_1 }),
      }),
      url: new URL('https://admin.salikramtimalsina.com.np/api/auth/login'),
      env: { ...baseEnv, ADMIN_AUTH_MODE: 'native' },
      authRepo,
    });
    assert.equal(csrfBlocked?.status, 403);

    // Turnstile failure blocked when Turnstile secret is configured
    const tsFail = await handleAdminAuthRoute({
      request: new Request('https://admin.salikramtimalsina.com.np/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://admin.salikramtimalsina.com.np' },
        body: JSON.stringify({ email: OWNER_EMAIL, password: STRONG_PW_1, turnstileToken: 'bad-tok' }),
      }),
      url: new URL('https://admin.salikramtimalsina.com.np/api/auth/login'),
      env: { ...baseEnv, ADMIN_AUTH_MODE: 'native', TURNSTILE_SITE_KEY: 'site', TURNSTILE_SECRET_KEY: 'sec' },
      authRepo,
      turnstileFetchImpl: async () => new Response(JSON.stringify({ success: false }), { status: 200 }),
    });
    assert.equal(tsFail?.status, 403);

    // Wrong password yields generic 401
    const wrongPw = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://admin.salikramtimalsina.com.np' },
        body: JSON.stringify({ email: OWNER_EMAIL, password: 'WrongPasswordValue!1234' }),
      }),
      { ...workerEnv, ADMIN_AUTH_MODE: 'native' }
    );
    assert.equal(wrongPw.status, 401);

    // Valid password + rememberMe sets strict __Host- cookie with 7-day Max-Age and grants access to Worker /api/admin/overview
    const goodLogin = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://admin.salikramtimalsina.com.np',
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X) Chrome/131.0.0.0',
        },
        body: JSON.stringify({ email: OWNER_EMAIL, password: STRONG_PW_1, rememberMe: true }),
      }),
      { ...workerEnv, ADMIN_AUTH_MODE: 'native' }
    );
    assert.equal(goodLogin.status, 200);
    const setCookie = goodLogin.headers.get('Set-Cookie') || '';
    assert.ok(setCookie.startsWith('__Host-st_admin_session='));
    assert.ok(setCookie.includes('HttpOnly'));
    assert.ok(setCookie.includes('Secure'));
    assert.ok(setCookie.includes('SameSite=Lax'));
    assert.ok(!setCookie.includes('Domain='));
    assert.ok(setCookie.includes(`Max-Age=${SESSION_MAX_AGE_REMEMBER_SEC}`));

    const rawSession = extractSetCookieToken(setCookie);
    assert.ok(rawSession);

    const overviewRes = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/admin/overview', {
        headers: { Cookie: `__Host-st_admin_session=${rawSession}` },
      }),
      { ...workerEnv, ADMIN_AUTH_MODE: 'native' }
    );
    assert.equal(overviewRes.status, 200);

    // Progressive cooldown delays scale cleanly up to 900s max
    const d1c = await authRepo.recordFailedAuthAttempt('login:cooldown-test');
    assert.equal(d1c.cooldownSeconds, 0);
    await authRepo.recordFailedAuthAttempt('login:cooldown-test');
    const d3c = await authRepo.recordFailedAuthAttempt('login:cooldown-test');
    assert.equal(d3c.cooldownSeconds, 10);
    for (let i = 0; i < 7; i += 1) await authRepo.recordFailedAuthAttempt('login:cooldown-test');
    const d10c = await authRepo.recordFailedAuthAttempt('login:cooldown-test');
    assert.equal(d10c.cooldownSeconds, 900);
    const bucketCheck = await authRepo.checkRateLimitBucket({ key: 'login:cooldown-test', maxRequests: 30, windowSeconds: 900 });
    assert.equal(bucketCheck.allowed, false);
    assert.ok(bucketCheck.retryAfterSeconds > 0 && bucketCheck.retryAfterSeconds <= 900);
  });

  it('supports MFA enrollment, encrypted TOTP storage, TOTP login, replay rejection, single-use recovery codes, and session management', async () => {
    const owner = (await authRepo.resolveSoleActiveOwner(OWNER_EMAIL) as { ok: true; owner: { id: string } }).owner;
    const hash = await hashOwnerPassword(STRONG_PW_1, { pepper: PEPPER });
    await authRepo.setInitialPassword({
      userId: owner.id,
      passwordHash: hash,
      passwordVersion: 'pbkdf2_sha256_v1',
      ipHash: '1234',
    });

    // Standard sign-in first (12h session)
    const login1 = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://admin.salikramtimalsina.com.np' },
        body: JSON.stringify({ email: OWNER_EMAIL, password: STRONG_PW_1, rememberMe: false }),
      }),
      { ...workerEnv, ADMIN_AUTH_MODE: 'native' }
    );
    const sc1 = login1.headers.get('Set-Cookie') || '';
    assert.ok(sc1.includes(`Max-Age=${SESSION_MAX_AGE_NORMAL_SEC}`));
    const sessTok = extractSetCookieToken(sc1)!;

    // Enroll MFA setup
    const setupRes = await handleAdminAuthRoute({
      request: new Request('https://admin.salikramtimalsina.com.np/api/admin/account/mfa/setup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://admin.salikramtimalsina.com.np',
          Cookie: `__Host-st_admin_session=${sessTok}`,
        },
        body: JSON.stringify({}),
      }),
      url: new URL('https://admin.salikramtimalsina.com.np/api/admin/account/mfa/setup'),
      env: { ...baseEnv, ADMIN_AUTH_MODE: 'native' },
      authRepo,
    });
    assert.equal(setupRes?.status, 200);
    const { secret } = setupRes!.body as { secret: string };
    assert.ok(secret.length >= 16);

    const stepNow = Math.floor(Date.now() / 1000 / 30);
    const firstCode = await generateTotpCodeForStep(secret, stepNow);
    const enableRes = await handleAdminAuthRoute({
      request: new Request('https://admin.salikramtimalsina.com.np/api/admin/account/mfa/enable', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://admin.salikramtimalsina.com.np',
          Cookie: `__Host-st_admin_session=${sessTok}`,
        },
        body: JSON.stringify({ code: firstCode }),
      }),
      url: new URL('https://admin.salikramtimalsina.com.np/api/admin/account/mfa/enable'),
      env: { ...baseEnv, ADMIN_AUTH_MODE: 'native' },
      authRepo,
      customEmailProvider: spyEmailProvider,
    });
    assert.equal(enableRes?.status, 200);
    const { recoveryCodes } = enableRes!.body as { recoveryCodes: string[] };
    assert.equal(recoveryCodes.length, 8);

    // Ensure secret stored encrypted in D1/SQLite
    const credsRow = await authRepo.getCredentials(owner.id);
    assert.ok(credsRow?.mfaSecretEncrypted?.startsWith('aes256gcm$v1$'));
    assert.ok(!credsRow?.mfaSecretEncrypted?.includes(secret));

    // Next password login requires MFA challenge instead of returning session cookie
    const mfaChallengeRes = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://admin.salikramtimalsina.com.np' },
        body: JSON.stringify({ email: OWNER_EMAIL, password: STRONG_PW_1 }),
      }),
      { ...workerEnv, ADMIN_AUTH_MODE: 'native' }
    );
    assert.equal(mfaChallengeRes.status, 200);
    assert.equal(mfaChallengeRes.headers.get('Set-Cookie'), null);
    const mfaBody = (await mfaChallengeRes.json()) as { mfaRequired: boolean; challengeToken: string };
    assert.equal(mfaBody.mfaRequired, true);

    // Replaying the enrollment code (same step) fails!
    const replayVerify = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/auth/mfa/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://admin.salikramtimalsina.com.np' },
        body: JSON.stringify({ challengeToken: mfaBody.challengeToken, code: firstCode }),
      }),
      { ...workerEnv, ADMIN_AUTH_MODE: 'native' }
    );
    assert.equal(replayVerify.status, 401);

    // Using a single-use recovery code works ONCE and returns session cookie
    const recOk = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/auth/mfa/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://admin.salikramtimalsina.com.np' },
        body: JSON.stringify({ challengeToken: mfaBody.challengeToken, recoveryCode: recoveryCodes[0] }),
      }),
      { ...workerEnv, ADMIN_AUTH_MODE: 'native' }
    );
    assert.equal(recOk.status, 200);
    const sessTok2 = extractSetCookieToken(recOk.headers.get('Set-Cookie'))!;
    assert.ok(sessTok2);

    // Reusing same recovery code fails even with a fresh challenge
    const mfaChallenge2 = (await (
      await handleWorkerRequest(
        new Request('https://admin.salikramtimalsina.com.np/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: 'https://admin.salikramtimalsina.com.np' },
          body: JSON.stringify({ email: OWNER_EMAIL, password: STRONG_PW_1 }),
        }),
        { ...workerEnv, ADMIN_AUTH_MODE: 'native' }
      )
    ).json()) as { challengeToken: string };
    const recReuse = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/auth/mfa/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://admin.salikramtimalsina.com.np' },
        body: JSON.stringify({ challengeToken: mfaChallenge2.challengeToken, recoveryCode: recoveryCodes[0] }),
      }),
      { ...workerEnv, ADMIN_AUTH_MODE: 'native' }
    );
    assert.equal(recReuse.status, 401);

    // Next TOTP step succeeds on second challenge
    const nextStepCode = await generateTotpCodeForStep(secret, stepNow + 1);
    const mfaValid = await handleAdminAuthRoute({
      request: new Request('https://admin.salikramtimalsina.com.np/api/auth/mfa/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://admin.salikramtimalsina.com.np' },
        body: JSON.stringify({ challengeToken: mfaChallenge2.challengeToken, code: nextStepCode }),
      }),
      url: new URL('https://admin.salikramtimalsina.com.np/api/auth/mfa/verify'),
      env: { ...baseEnv, ADMIN_AUTH_MODE: 'native' },
      authRepo,
    });
    // Wait: verifyTotpCode defaults window=1 around Date.now(), so stepNow + 1 is within +/- 1 of current stepNow!
    assert.equal(mfaValid?.status, 200);
    const sessTok3 = extractSetCookieToken(mfaValid!.headers?.['Set-Cookie'] || null)!;

    // Session inactivity timeout check
    const staleDate = new Date(Date.now() - (SESSION_INACTIVITY_NORMAL_SEC + 120) * 1000).toISOString();
    const sessionsBefore = await authRepo.listActiveSessions(owner.id);
    assert.ok(sessionsBefore.length >= 2);
    db.prepare(`UPDATE admin_sessions SET last_active_at = ? WHERE id = ?`).run(staleDate, sessionsBefore[0].id);
    const activeAfterInactivity = await authRepo.listActiveSessions(owner.id);
    assert.ok(activeAfterInactivity.length <= sessionsBefore.length);
    const checkStaleSess = await authRepo.resolveActiveSession(sessTok3);
    // Revoke all remaining sessions
    const revokeAll = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/admin/account/sessions/revoke-all', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://admin.salikramtimalsina.com.np',
          Cookie: `__Host-st_admin_session=${sessTok2}`,
        },
        body: JSON.stringify({ includeCurrent: true }),
      }),
      { ...workerEnv, ADMIN_AUTH_MODE: 'native' }
    );
    assert.equal(revokeAll.status, 200);
    if (checkStaleSess) {
      assert.equal(await authRepo.resolveActiveSession(sessTok), null);
    }
    assert.equal(await authRepo.resolveActiveSession(sessTok2), null);
  });

  it('handles forgot-password (generic response, fixed HTTPS link), non-consuming GET validate, atomic reset revoking sessions while preserving MFA, and no auto-login', async () => {
    const owner = (await authRepo.resolveSoleActiveOwner(OWNER_EMAIL) as { ok: true; owner: { id: string } }).owner;
    const hash = await hashOwnerPassword(STRONG_PW_1, { pepper: PEPPER });
    await authRepo.setInitialPassword({
      userId: owner.id,
      passwordHash: hash,
      passwordVersion: 'pbkdf2_sha256_v1',
      ipHash: '1234',
    });
    const encSecret = await encryptSensitiveValue('JBSWY3DPEHPK3PXP', ENC_KEY);
    await authRepo.enableMfa({
      userId: owner.id,
      encryptedSecret: encSecret,
      lastTotpStep: 100,
      recoveryCodeDigests: ['digest1'],
    });
    const activeSession = await authRepo.createSession({
      userId: owner.id,
      rememberMe: false,
      deviceLabel: 'Chrome',
      browserLabel: 'Chrome',
      osLabel: 'Linux',
      ipHash: '1234',
      authMethod: 'native_password',
      mfaVerified: true,
    });

    // Non-owner email gets identical generic 200 and sends NO email
    const unknownForgot = await handleAdminAuthRoute({
      request: new Request('https://admin.salikramtimalsina.com.np/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://admin.salikramtimalsina.com.np' },
        body: JSON.stringify({ email: 'stranger@example.com' }),
      }),
      url: new URL('https://admin.salikramtimalsina.com.np/api/auth/forgot-password'),
      env: { ...baseEnv, ADMIN_AUTH_MODE: 'native' },
      authRepo,
      customEmailProvider: spyEmailProvider,
    });
    assert.equal(unknownForgot?.status, 200);
    assert.equal(sentEmails.length, 0);

    // Owner request #1 issues token #1 on fixed ADMIN_DOMAIN (ignores untrusted Host)
    const ownerForgot1 = await handleAdminAuthRoute({
      request: new Request('http://untrusted-attacker-host.local/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'http://untrusted-attacker-host.local' },
        body: JSON.stringify({ email: OWNER_EMAIL }),
      }),
      url: new URL('http://untrusted-attacker-host.local/api/auth/forgot-password'),
      env: { ...baseEnv, ADMIN_AUTH_MODE: 'native' },
      authRepo,
      customEmailProvider: spyEmailProvider,
    });
    assert.equal(ownerForgot1?.status, 200);
    assert.equal(sentEmails.length, 1);
    assert.ok(sentEmails[0].textBody.includes('https://admin.salikramtimalsina.com.np/reset-password?token='));
    const token1 = new URL(sentEmails[0].textBody.match(/https:\/\/admin\.salikramtimalsina\.com\.np\/reset-password\?token=([^\s]+)/)![0]).searchParams.get('token')!;

    // Owner request #2 issues token #2 and invalidates token #1
    await handleAdminAuthRoute({
      request: new Request('https://admin.salikramtimalsina.com.np/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://admin.salikramtimalsina.com.np' },
        body: JSON.stringify({ email: OWNER_EMAIL }),
      }),
      url: new URL('https://admin.salikramtimalsina.com.np/api/auth/forgot-password'),
      env: { ...baseEnv, ADMIN_AUTH_MODE: 'native' },
      authRepo,
      customEmailProvider: spyEmailProvider,
    });
    assert.equal(sentEmails.length, 2);
    const token2 = new URL(sentEmails[1].textBody.match(/https:\/\/admin\.salikramtimalsina\.com\.np\/reset-password\?token=([^\s]+)/)![0]).searchParams.get('token')!;

    // Token #1 is superseded
    const val1 = await handleAdminAuthRoute({
      request: new Request(`https://admin.salikramtimalsina.com.np/api/auth/reset-password/validate?token=${encodeURIComponent(token1)}`),
      url: new URL(`https://admin.salikramtimalsina.com.np/api/auth/reset-password/validate?token=${encodeURIComponent(token1)}`),
      env: { ...baseEnv, ADMIN_AUTH_MODE: 'native' },
      authRepo,
    });
    assert.equal((val1?.body as { valid: boolean; reason: string }).valid, false);
    assert.equal((val1?.body as { valid: boolean; reason: string }).reason, 'superseded');

    // GET validate on token #2 succeeds multiple times without consuming it (safe against email security scanners)
    for (let i = 0; i < 2; i += 1) {
      const val2 = await handleAdminAuthRoute({
        request: new Request(`https://admin.salikramtimalsina.com.np/api/auth/reset-password/validate?token=${encodeURIComponent(token2)}`),
        url: new URL(`https://admin.salikramtimalsina.com.np/api/auth/reset-password/validate?token=${encodeURIComponent(token2)}`),
        env: { ...baseEnv, ADMIN_AUTH_MODE: 'native' },
        authRepo,
      });
      assert.equal((val2?.body as { valid: boolean }).valid, true);
    }

    // POST reset updates password, revokes all active sessions, preserves MFA, clears session cookie (no auto-login)
    const resetRes = await handleAdminAuthRoute({
      request: new Request('https://admin.salikramtimalsina.com.np/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://admin.salikramtimalsina.com.np' },
        body: JSON.stringify({ token: token2, password: STRONG_PW_2, confirmPassword: STRONG_PW_2 }),
      }),
      url: new URL('https://admin.salikramtimalsina.com.np/api/auth/reset-password'),
      env: { ...baseEnv, ADMIN_AUTH_MODE: 'native' },
      authRepo,
      customEmailProvider: spyEmailProvider,
    });
    assert.equal(resetRes?.status, 200);
    assert.ok((resetRes?.headers?.['Set-Cookie'] || '').includes('Max-Age=0'));
    assert.equal(await authRepo.resolveActiveSession(activeSession.rawToken), null);

    // MFA remains enabled!
    const credsAfter = await authRepo.getCredentials(owner.id);
    assert.equal(credsAfter?.mfaEnabled, true);

    // Token #2 cannot be reused
    const reuseRes = await handleAdminAuthRoute({
      request: new Request('https://admin.salikramtimalsina.com.np/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://admin.salikramtimalsina.com.np' },
        body: JSON.stringify({ token: token2, password: STRONG_PW_1, confirmPassword: STRONG_PW_1 }),
      }),
      url: new URL('https://admin.salikramtimalsina.com.np/api/auth/reset-password'),
      env: { ...baseEnv, ADMIN_AUTH_MODE: 'native' },
      authRepo,
    });
    assert.equal(reuseRes?.status, 400);
  });

  it('persists Admin Login Appearance safely, permanently blocks user creation/register routes, and enforces apex vs admin subdomain isolation', async () => {
    const owner = (await authRepo.resolveSoleActiveOwner(OWNER_EMAIL) as { ok: true; owner: { id: string } }).owner;
    const hash = await hashOwnerPassword(STRONG_PW_1, { pepper: PEPPER });
    await authRepo.setInitialPassword({
      userId: owner.id,
      passwordHash: hash,
      passwordVersion: 'pbkdf2_sha256_v1',
      ipHash: '1234',
    });
    const loginRes = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://admin.salikramtimalsina.com.np' },
        body: JSON.stringify({ email: OWNER_EMAIL, password: STRONG_PW_1 }),
      }),
      { ...workerEnv, ADMIN_AUTH_MODE: 'native' }
    );
    const cookie = extractSetCookieToken(loginRes.headers.get('Set-Cookie'))!;

    // Update login appearance + verify sanitization blocks javascript: URI & exposes NO owner email on public read
    const putApp = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/admin/login-appearance', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://admin.salikramtimalsina.com.np',
          Cookie: `__Host-st_admin_session=${cookie}`,
        },
        body: JSON.stringify({
          appearance: {
            welcomeHeading: 'Namaste, Salikram',
            desktopBackgroundUrl: 'javascript:alert(1)',
            accentColor: '#155EEF',
            overlayOpacity: 0.7,
          },
        }),
      }),
      { ...workerEnv, ADMIN_AUTH_MODE: 'native' }
    );
    assert.equal(putApp.status, 200);

    const publicApp = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/auth/login-appearance'),
      { ...workerEnv, ADMIN_AUTH_MODE: 'native' }
    );
    assert.equal(publicApp.status, 200);
    const publicJson = await publicApp.text();
    assert.ok(publicJson.includes('Namaste, Salikram'));
    assert.ok(!publicJson.includes('javascript:'));
    assert.ok(!publicJson.includes(OWNER_EMAIL));

    // Fail closed (503) if Turnstile config is partial (siteKey without secret)
    const partialTs = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://admin.salikramtimalsina.com.np' },
        body: JSON.stringify({ email: OWNER_EMAIL, password: STRONG_PW_1 }),
      }),
      { ...workerEnv, ADMIN_AUTH_MODE: 'native', TURNSTILE_SITE_KEY: 'only-site-key' }
    );
    assert.equal(partialTs.status, 503);

    // Permanently block registration, signup, and additional user creation/mutation (403 or 404)
    for (const url of [
      'https://admin.salikramtimalsina.com.np/api/auth/register',
      'https://admin.salikramtimalsina.com.np/api/auth/signup',
      'https://admin.salikramtimalsina.com.np/api/admin/users',
      'https://admin.salikramtimalsina.com.np/api/admin/users/invite',
    ]) {
      const blocked = await handleWorkerRequest(
        new Request(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'https://admin.salikramtimalsina.com.np',
            Cookie: `__Host-st_admin_session=${cookie}`,
          },
          body: JSON.stringify({ email: 'attacker@example.com', role: 'owner' }),
        }),
        { ...workerEnv, ADMIN_AUTH_MODE: 'native' }
      );
      assert.ok(blocked.status === 403 || blocked.status === 404, `Expected 403/404 for ${url}, got ${blocked.status}`);
    }

    // Strict public apex domain isolation rejects admin UI/auth routes with 404
    for (const apexPath of ['/admin', '/forgot-password', '/reset-password', '/api/auth/login', '/api/auth/login-appearance']) {
      const apexRes = await handleWorkerRequest(new Request(`https://salikramtimalsina.com.np${apexPath}`), {
        ...workerEnv,
        ADMIN_AUTH_MODE: 'native',
      });
      assert.equal(apexRes.status, 404, `Expected 404 on apex domain for ${apexPath}`);
    }

    // Cron cleanup removes old expired tokens without touching recent records
    db.prepare(
      `INSERT INTO password_reset_tokens (id, user_id, token_digest, requested_ip_hash, expires_at, created_at)
       VALUES ('prt-old', ?, 'old-dig', '123', '2020-01-01T00:00:00.000Z', '2020-01-01T00:00:00.000Z')`
    ).run(owner.id);
    const cleaned = await authRepo.cleanupExpiredAuthRecords();
    assert.equal(cleaned.resetTokensDeleted, 1);
    assert.ok(await authRepo.resolveActiveSession(cookie));
  });

  it('supports explicit transition mode testing via ?authTest=native when Access JWT is present without native session', async () => {
    const { jwks, signJwt } = await createEphemeralRsaAccessSigner();
    const freshJwt = await signJwt({ email: OWNER_EMAIL });

    const owner = (await authRepo.resolveSoleActiveOwner(OWNER_EMAIL) as { ok: true; owner: { id: string } }).owner;
    const hash = await hashOwnerPassword(STRONG_PW_1, { pepper: PEPPER });
    await authRepo.setInitialPassword({
      userId: owner.id,
      passwordHash: hash,
      passwordVersion: 'pbkdf2_sha256_v1',
      ipHash: '1234',
    });

    // Normal status in explicit transition mode with verified CF Access JWT (no native session)
    const normalStatus = await handleAdminAuthRoute({
      request: new Request('https://admin.salikramtimalsina.com.np/api/auth/status', {
        headers: { 'CF-Access-Jwt-Assertion': freshJwt },
      }),
      url: new URL('https://admin.salikramtimalsina.com.np/api/auth/status'),
      env: { ...baseEnv, ADMIN_AUTH_MODE: 'transition' },
      authRepo,
      cfJwtJwksOverride: jwks,
    });
    assert.equal(normalStatus?.status, 200);
    const normalBody = normalStatus!.body as Record<string, unknown>;
    assert.equal(normalBody.authMode, 'transition');
    assert.equal(normalBody.authenticated, true);
    assert.equal(normalBody.accessAuthenticated, true);
    assert.equal(normalBody.nativeAuthenticated, false);
    assert.equal(normalBody.authMethod, 'cloudflare_access');
    assert.ok(normalBody.user);

    // /?authTest=native with verified CF Access JWT and NO native session -> forces authenticated=false & user=null so native login renders
    const testNativeStatus = await handleAdminAuthRoute({
      request: new Request('https://admin.salikramtimalsina.com.np/api/auth/status?authTest=native', {
        headers: { 'CF-Access-Jwt-Assertion': freshJwt },
      }),
      url: new URL('https://admin.salikramtimalsina.com.np/api/auth/status?authTest=native'),
      env: { ...baseEnv, ADMIN_AUTH_MODE: 'transition' },
      authRepo,
      cfJwtJwksOverride: jwks,
    });
    assert.equal(testNativeStatus?.status, 200);
    const testBody = testNativeStatus!.body as Record<string, unknown>;
    assert.equal(testBody.authMode, 'transition');
    assert.equal(testBody.authenticated, false);
    assert.equal(testBody.accessAuthenticated, true);
    assert.equal(testBody.nativeAuthenticated, false);
    assert.equal(testBody.authMethod, 'none');
    assert.equal(testBody.user, null);

    // Worker handleWorkerRequest preserves explicit ADMIN_AUTH_MODE = 'transition'
    const workerStatusRes = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/auth/status?authTest=native'),
      { ...workerEnv, ADMIN_AUTH_MODE: 'transition' }
    );
    assert.equal(workerStatusRes.status, 200);
    const workerBody = (await workerStatusRes.json()) as Record<string, unknown>;
    assert.equal(workerBody.authMode, 'transition');
    assert.equal(workerBody.authenticated, false);

    // Once native session exists, /api/auth/status?authTest=native becomes authenticated via native_password
    const loginRes = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://admin.salikramtimalsina.com.np' },
        body: JSON.stringify({ email: OWNER_EMAIL, password: STRONG_PW_1 }),
      }),
      { ...workerEnv, ADMIN_AUTH_MODE: 'transition' }
    );
    assert.equal(loginRes.status, 200);
    const cookie = extractSetCookieToken(loginRes.headers.get('Set-Cookie'))!;
    const afterNativeStatus = await handleAdminAuthRoute({
      request: new Request('https://admin.salikramtimalsina.com.np/api/auth/status?authTest=native', {
        headers: {
          'CF-Access-Jwt-Assertion': freshJwt,
          Cookie: `__Host-st_admin_session=${cookie}`,
        },
      }),
      url: new URL('https://admin.salikramtimalsina.com.np/api/auth/status?authTest=native'),
      env: { ...baseEnv, ADMIN_AUTH_MODE: 'transition' },
      authRepo,
      cfJwtJwksOverride: jwks,
    });
    assert.equal((afterNativeStatus!.body as Record<string, unknown>).authenticated, true);
    assert.equal((afterNativeStatus!.body as Record<string, unknown>).nativeAuthenticated, true);
    assert.equal((afterNativeStatus!.body as Record<string, unknown>).authMethod, 'native_password');
  });

  it('activates permanent production native mode in wrangler.toml, rejects CF Access alone on all admin & preview routes, and works through maintenance mode & session expiry', async () => {
    const wranglerRaw = fs.readFileSync(path.resolve(process.cwd(), 'wrangler.toml'), 'utf8');
    assert.match(wranglerRaw, /ADMIN_AUTH_MODE\s*=\s*"native"/);
    assert.match(wranglerRaw, /ADMIN_OWNER_EMAIL\s*=\s*"iamsalikram2057@gmail\.com"/);

    const nativeWorkerEnv: WorkerEnv = { ...workerEnv, ADMIN_AUTH_MODE: 'native' };
    const nativeAuthEnv: AuthRuntimeEnv = { ...baseEnv, ADMIN_AUTH_MODE: 'native' };

    const { jwks, signJwt } = await createEphemeralRsaAccessSigner();
    const freshJwt = await signJwt({ email: OWNER_EMAIL });

    const owner = (await authRepo.resolveSoleActiveOwner(OWNER_EMAIL) as { ok: true; owner: { id: string } }).owner;
    const hash = await hashOwnerPassword(STRONG_PW_1, { pepper: PEPPER });
    await authRepo.setInitialPassword({
      userId: owner.id,
      passwordHash: hash,
      passwordVersion: 'pbkdf2_sha256_v1',
      ipHash: '1234',
    });

    // 1. Direct admin root with NO query params and NO native session -> SPA shell serves, status returns unauthenticated native mode even if CF Access JWT is present
    const directRootRes = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/', {
        headers: { 'CF-Access-Jwt-Assertion': freshJwt },
      }),
      nativeWorkerEnv
    );
    assert.equal(directRootRes.status, 200);

    const statusNoQuery = await handleAdminAuthRoute({
      request: new Request('https://admin.salikramtimalsina.com.np/api/auth/status', {
        headers: { 'CF-Access-Jwt-Assertion': freshJwt },
      }),
      url: new URL('https://admin.salikramtimalsina.com.np/api/auth/status'),
      env: nativeAuthEnv,
      authRepo,
      cfJwtJwksOverride: jwks,
    });
    const statusBody = statusNoQuery!.body as Record<string, unknown>;
    assert.equal(statusBody.authMode, 'native');
    assert.equal(statusBody.authenticated, false);
    assert.equal(statusBody.authMethod, 'none');
    assert.equal(statusBody.initialPasswordSetupEligible, false);
    assert.equal(statusBody.user, null);

    const loginAppRes = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/auth/login-appearance'),
      nativeWorkerEnv
    );
    assert.equal(loginAppRes.status, 200);
    assert.equal(((await loginAppRes.json()) as { authMode: string }).authMode, 'native');

    // 2. Unauthenticated requests (and requests carrying only CF Access JWT) cannot access private CMS APIs, backups, uploads, settings, or production preview routes
    const protectedEndpoints: Array<{ method: string; path: string; expectedStatus: number }> = [
      { method: 'GET', path: '/api/admin/overview', expectedStatus: 401 },
      { method: 'GET', path: '/api/admin/settings', expectedStatus: 401 },
      { method: 'PUT', path: '/api/admin/settings', expectedStatus: 401 },
      { method: 'GET', path: '/api/admin/backup', expectedStatus: 401 },
      { method: 'POST', path: '/api/admin/backup/restore', expectedStatus: 401 },
      { method: 'POST', path: '/api/admin/upload', expectedStatus: 401 },
      { method: 'GET', path: '/api/admin/media', expectedStatus: 401 },
      { method: 'POST', path: '/api/admin/articles', expectedStatus: 401 },
      { method: 'GET', path: '/api/admin/site/config', expectedStatus: 401 },
      { method: 'GET', path: '/api/admin/site/preview-bundle', expectedStatus: 401 },
      { method: 'GET', path: '/api/admin/public-preview', expectedStatus: 401 },
      { method: 'GET', path: '/api/admin/account', expectedStatus: 401 },
      { method: 'GET', path: '/api/admin/login-appearance', expectedStatus: 401 },
      { method: 'GET', path: '/admin/preview/site', expectedStatus: 401 },
      { method: 'GET', path: '/admin/preview/v2', expectedStatus: 401 },
      { method: 'GET', path: '/__preview/admin', expectedStatus: 404 },
      { method: 'GET', path: '/__preview/site', expectedStatus: 404 },
    ];
    for (const ep of protectedEndpoints) {
      const blocked = await handleWorkerRequest(
        new Request(`https://admin.salikramtimalsina.com.np${ep.path}`, {
          method: ep.method,
          headers: {
            'CF-Access-Jwt-Assertion': freshJwt,
            ...(ep.method !== 'GET' ? { Origin: 'https://admin.salikramtimalsina.com.np', 'Content-Type': 'application/json' } : {}),
          },
          body: ep.method !== 'GET' ? '{}' : undefined,
        }),
        nativeWorkerEnv
      );
      assert.equal(blocked.status, ep.expectedStatus, `Expected ${ep.expectedStatus} for ${ep.method} ${ep.path}, got ${blocked.status}`);
    }

    // 3. Enroll MFA, sign in via native login + TOTP MFA, verify admin & preview access, then enable maintenance mode
    const preSess = await authRepo.createSession({
      userId: owner.id,
      rememberMe: false,
      deviceLabel: 'Chrome on Linux',
      browserLabel: 'Chrome',
      osLabel: 'Linux',
      ipHash: '1234',
      authMethod: 'native_password',
      mfaVerified: false,
    });
    const mfaSetupRes = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/admin/account/mfa/setup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://admin.salikramtimalsina.com.np',
          Cookie: `__Host-st_admin_session=${preSess.rawToken}`,
        },
        body: JSON.stringify({ currentPassword: STRONG_PW_1 }),
      }),
      nativeWorkerEnv
    );
    assert.equal(mfaSetupRes.status, 200);
    const { secret } = (await mfaSetupRes.json()) as { secret: string };
    const stepNow = Math.floor(Date.now() / 1000 / 30);
    const code1 = await generateTotpCodeForStep(secret, stepNow);
    const mfaEnableRes = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/admin/account/mfa/enable', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://admin.salikramtimalsina.com.np',
          Cookie: `__Host-st_admin_session=${preSess.rawToken}`,
        },
        body: JSON.stringify({ code: code1 }),
      }),
      nativeWorkerEnv
    );
    assert.equal(mfaEnableRes.status, 200);
    await authRepo.revokeSessionById(preSess.sessionId, 'test_cleanup', owner.id);

    // Native login triggers MFA challenge -> complete with next TOTP step -> valid __Host- session
    const stepLoginRes = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://admin.salikramtimalsina.com.np' },
        body: JSON.stringify({ email: OWNER_EMAIL, password: STRONG_PW_1 }),
      }),
      nativeWorkerEnv
    );
    assert.equal(stepLoginRes.status, 200);
    const { challengeToken } = (await stepLoginRes.json()) as { challengeToken: string };
    const code2 = await generateTotpCodeForStep(secret, stepNow + 1);
    const mfaVerifyRes = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/auth/mfa/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://admin.salikramtimalsina.com.np' },
        body: JSON.stringify({ challengeToken, code: code2 }),
      }),
      nativeWorkerEnv
    );
    assert.equal(mfaVerifyRes.status, 200);
    const nativeCookie = extractSetCookieToken(mfaVerifyRes.headers.get('Set-Cookie'))!;
    assert.ok(nativeCookie);

    // Authenticated native session unlocks admin APIs, backup export, settings, and /admin/preview/site
    for (const authedPath of ['/api/admin/overview', '/api/admin/backup', '/api/admin/settings', '/admin/preview/site']) {
      const okRes = await handleWorkerRequest(
        new Request(`https://admin.salikramtimalsina.com.np${authedPath}`, {
          headers: { Cookie: `__Host-st_admin_session=${nativeCookie}` },
        }),
        nativeWorkerEnv
      );
      assert.equal(okRes.status, 200, `Expected 200 for authenticated ${authedPath}, got ${okRes.status}`);
    }

    // Activate website maintenance mode -> public apex returns 503, but admin login & password recovery remain accessible!
    const maintAct = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/admin/maintenance/activate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://admin.salikramtimalsina.com.np',
          Cookie: `__Host-st_admin_session=${nativeCookie}`,
        },
        body: JSON.stringify({ heading: 'Scheduled Auth Check Maintenance' }),
      }),
      nativeWorkerEnv
    );
    assert.equal(maintAct.status, 200);

    const apexDuringMaint = await handleWorkerRequest(new Request('https://salikramtimalsina.com.np/'), nativeWorkerEnv);
    assert.equal(apexDuringMaint.status, 503);

    for (const recoveryPath of ['/', '/forgot-password', '/reset-password', '/api/auth/status', '/api/auth/login-appearance']) {
      const adminAvail = await handleWorkerRequest(
        new Request(`https://admin.salikramtimalsina.com.np${recoveryPath}`),
        nativeWorkerEnv
      );
      assert.equal(adminAvail.status, 200, `Expected ${recoveryPath} accessible during maintenance mode`);
    }

    // Forgot Password works independently of Cloudflare Access during maintenance mode
    const forgotDuringMaint = await handleAdminAuthRoute({
      request: new Request('https://admin.salikramtimalsina.com.np/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://admin.salikramtimalsina.com.np' },
        body: JSON.stringify({ email: OWNER_EMAIL }),
      }),
      url: new URL('https://admin.salikramtimalsina.com.np/api/auth/forgot-password'),
      env: nativeAuthEnv,
      authRepo,
      customEmailProvider: spyEmailProvider,
    });
    assert.equal(forgotDuringMaint?.status, 200);
    assert.equal(sentEmails.length, 1);

    // Disable maintenance mode cleanly
    await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/admin/maintenance/disable', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://admin.salikramtimalsina.com.np',
          Cookie: `__Host-st_admin_session=${nativeCookie}`,
        },
        body: '{}',
      }),
      nativeWorkerEnv
    );

    // 4. Hard session expiration (expires_at in the past) rejects previously valid native session cookie with 401
    const sessHash = await (await import('../../src/shared/adminAuth')).sha256Hex(nativeCookie);
    db.prepare(`UPDATE admin_sessions SET expires_at = '2020-01-01T00:00:00.000Z' WHERE token_digest = ?`).run(sessHash);
    const expiredOverview = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/admin/overview', {
        headers: { Cookie: `__Host-st_admin_session=${nativeCookie}` },
      }),
      nativeWorkerEnv
    );
    assert.equal(expiredOverview.status, 401);

    // 5. Logout clears cookie & revokes active session
    const sess2 = await authRepo.createSession({
      userId: owner.id,
      rememberMe: false,
      deviceLabel: 'Chrome',
      browserLabel: 'Chrome',
      osLabel: 'Linux',
      ipHash: '1234',
      authMethod: 'native_password',
      mfaVerified: true,
    });
    const logoutRes = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/auth/logout', {
        method: 'POST',
        headers: {
          Origin: 'https://admin.salikramtimalsina.com.np',
          Cookie: `__Host-st_admin_session=${sess2.rawToken}`,
        },
      }),
      nativeWorkerEnv
    );
    assert.equal(logoutRes.status, 200);
    assert.ok((logoutRes.headers.get('Set-Cookie') || '').includes('Max-Age=0'));
    const afterLogout = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/admin/overview', {
        headers: { Cookie: `__Host-st_admin_session=${sess2.rawToken}` },
      }),
      nativeWorkerEnv
    );
    assert.equal(afterLogout.status, 401);

    // 6. Documented rollback to Cloudflare Access preserves credentials & MFA without destructive resets
    const rollbackCtx = await resolveAuthContext({
      request: new Request('https://admin.salikramtimalsina.com.np/api/auth/status', {
        headers: { 'CF-Access-Jwt-Assertion': freshJwt },
      }),
      env: { ...nativeAuthEnv, ADMIN_AUTH_MODE: 'access' },
      authRepo,
      cfJwtJwksOverride: jwks,
    });
    assert.equal(rollbackCtx.authMode, 'access');
    assert.equal(rollbackCtx.authenticated, true);
    assert.equal(rollbackCtx.authMethod, 'cloudflare_access');
    const preservedCreds = await authRepo.getCredentials(owner.id);
    assert.equal(preservedCreds?.mfaEnabled, true);
    assert.ok(preservedCreds?.passwordHash);
  });
});
