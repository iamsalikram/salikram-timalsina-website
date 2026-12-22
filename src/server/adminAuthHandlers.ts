// Portable Single-Owner Authentication & Account HTTP Handlers.
// Works identically on Cloudflare Workers (production) and Express dev server (local preview).

import {
  DEFAULT_ADMIN_LOGIN_APPEARANCE,
  INITIAL_SETUP_RECENT_ACCESS_SEC,
  PASSWORD_HASH_VERSION,
  REAUTH_FRESHNESS_SEC,
  buildClearSessionCookieHeader,
  buildOtpAuthUri,
  buildSessionCookieHeader,
  decryptSensitiveValue,
  evaluatePasswordStrength,
  generateRecoveryCodes,
  generateTotpSecret,
  getSessionCookieName,
  hashIpAddress,
  hashOwnerPassword,
  normalizeRecoveryCode,
  parseCookieHeader,
  parseSessionDeviceInfo,
  resolveAdminAuthMode,
  resolveApprovedOwnerEmail,
  sha256Hex,
  verifyOwnerPassword,
  verifyTotpCode,
  type AdminAuthMode,
} from '../shared/adminAuth';
import { verifyCloudflareAccessJwt, verifyTurnstileToken } from '../shared/securityHelpers';
import {
  buildMfaChangedEmail,
  buildPasswordChangedEmail,
  buildPasswordResetEmail,
  sendSecurityEmail,
} from './authEmails';
import type { EmailProvider, EmailRuntimeEnv } from './emailProviders';
import type { ActiveOwnerRecord, ActiveSessionLookup, AdminAuthRepository } from './db/adminAuthRepo';

export interface AuthRuntimeEnv extends EmailRuntimeEnv {
  ADMIN_OWNER_EMAIL?: string;
  ADMIN_AUTH_MODE?: string;
  ADMIN_DOMAIN?: string;
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_AUDIENCE?: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  AUTH_ENCRYPTION_KEY?: string;
  AUTH_PASSWORD_PEPPER?: string;
  isProduction?: boolean;
}

export interface AuthHttpResponse {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
}

export interface ResolvedAuthContext {
  authMode: AdminAuthMode | 'invalid';
  authModeError: string | null;
  approvedOwnerEmail: string | null;
  owner: ActiveOwnerRecord | null;
  ownerError: string | null;
  accessVerified: boolean;
  accessIatSec: number | null;
  accessUserEmail: string | null;
  nativeSession: ActiveSessionLookup | null;
  nativeAuthenticated: boolean;
  authenticated: boolean;
  authMethod: 'cloudflare_access' | 'native_password' | 'none';
  initialSetupEligible: boolean;
  recentAuthFresh: boolean;
}

const NO_STORE_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store, private',
  'X-Robots-Tag': 'noindex, nofollow',
};

// Dev-only ephemeral fallback key when AUTH_ENCRYPTION_KEY is absent locally (never used in production)
let devFallbackEncryptionKey: string | null = null;
function getMfaEncryptionKey(env: AuthRuntimeEnv): string | null {
  const configured = (env.AUTH_ENCRYPTION_KEY || '').trim();
  if (configured.length >= 16) return configured;
  if (env.isProduction === false) {
    if (!devFallbackEncryptionKey) {
      devFallbackEncryptionKey = 'dev-only-local-mfa-key-never-for-production-2026';
    }
    return devFallbackEncryptionKey;
  }
  return null;
}

function getClientIp(request: Request): string {
  return (
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

function isHttpsRequest(request: Request): boolean {
  const proto = request.headers.get('X-Forwarded-Proto');
  if (proto) return proto.toLowerCase().startsWith('https');
  try {
    return new URL(request.url).protocol === 'https:';
  } catch {
    return false;
  }
}

export function extractSessionTokenFromRequest(request: Request): string | null {
  const isHttps = isHttpsRequest(request);
  const cookieHeader = request.headers.get('Cookie');
  const preferred = parseCookieHeader(cookieHeader, getSessionCookieName(isHttps));
  if (preferred) return preferred;
  // In local dev HTTP allow fallback cookie name only when not HTTPS
  if (!isHttps) {
    return parseCookieHeader(cookieHeader, 'st_admin_session');
  }
  return null;
}

export function validateCsrfForRequest(request: Request, url: URL): { ok: boolean; error?: string } {
  if (request.method === 'GET' || request.method === 'HEAD' || request.method === 'OPTIONS') {
    return { ok: true };
  }
  const secFetchSite = request.headers.get('Sec-Fetch-Site');
  if (secFetchSite && secFetchSite !== 'same-origin') {
    return { ok: false, error: 'Cross-site request rejected.' };
  }
  const originHeader = request.headers.get('Origin');
  const refererHeader = request.headers.get('Referer');
  const xrw = request.headers.get('X-Requested-With');
  if (originHeader) {
    try {
      if (new URL(originHeader).origin !== url.origin) {
        return { ok: false, error: 'Origin mismatch on administrative request.' };
      }
    } catch {
      return { ok: false, error: 'Invalid Origin header.' };
    }
  }
  if (refererHeader) {
    try {
      if (new URL(refererHeader).origin !== url.origin) {
        return { ok: false, error: 'Referer mismatch on administrative request.' };
      }
    } catch {
      return { ok: false, error: 'Invalid Referer header.' };
    }
  }
  if (!originHeader && xrw !== 'XMLHttpRequest') {
    return { ok: false, error: 'Missing required CSRF verification header.' };
  }
  return { ok: true };
}

function decodeJwtIat(jwt: string): number | null {
  try {
    const parts = jwt.split('.');
    if (parts.length !== 3) return null;
    const padded = parts[1].replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((parts[1].length + 3) % 4);
    const json = JSON.parse(atob(padded)) as { iat?: number; auth_time?: number };
    const ts = typeof json.auth_time === 'number' ? json.auth_time : json.iat;
    return typeof ts === 'number' && Number.isFinite(ts) ? ts : null;
  } catch {
    return null;
  }
}

export async function resolveAuthContext(params: {
  request: Request;
  env: AuthRuntimeEnv;
  authRepo: AdminAuthRepository;
  cfJwtJwksOverride?: { keys: Record<string, unknown>[] };
}): Promise<ResolvedAuthContext> {
  const { request, env, authRepo } = params;
  const modeRes = resolveAdminAuthMode(env.ADMIN_AUTH_MODE);
  const approvedOwnerEmail = resolveApprovedOwnerEmail(env.ADMIN_OWNER_EMAIL);
  const ownerCheck = approvedOwnerEmail
    ? await authRepo.resolveSoleActiveOwner(approvedOwnerEmail)
    : { ok: false as const, reason: 'ADMIN_OWNER_EMAIL is not configured.' };

  const owner = ownerCheck.ok ? ownerCheck.owner : null;
  const ownerError = ownerCheck.ok ? null : ownerCheck.reason;

  // Verify Cloudflare Access JWT if present (never trusts client headers other than cryptographically verified assertion)
  let accessVerified = false;
  let accessIatSec: number | null = null;
  let accessUserEmail: string | null = null;
  const jwt = request.headers.get('CF-Access-Jwt-Assertion');
  const teamDomain = (env.CF_ACCESS_TEAM_DOMAIN || 'iamsalikram.cloudflareaccess.com').trim();
  const audience = (env.CF_ACCESS_AUDIENCE || '').trim();
  if (jwt && audience && modeRes.mode !== 'invalid') {
    const verified = await verifyCloudflareAccessJwt(jwt, {
      teamDomain,
      audience,
      jwksOverride: params.cfJwtJwksOverride,
    });
    if (verified && approvedOwnerEmail && verified.email.toLowerCase() === approvedOwnerEmail) {
      accessVerified = true;
      accessUserEmail = verified.email;
      accessIatSec = decodeJwtIat(jwt);
    }
  }

  // Resolve native server-side session from __Host- cookie
  const rawSessionToken = extractSessionTokenFromRequest(request);
  const nativeSession = rawSessionToken ? await authRepo.resolveActiveSession(rawSessionToken) : null;
  const nativeAuthenticated = Boolean(nativeSession && owner && nativeSession.userId === owner.id);

  let authenticated = false;
  let authMethod: ResolvedAuthContext['authMethod'] = 'none';

  if (modeRes.mode === 'access') {
    if (accessVerified && owner) {
      authenticated = true;
      authMethod = 'cloudflare_access';
    }
  } else if (modeRes.mode === 'transition') {
    if (nativeAuthenticated) {
      authenticated = true;
      authMethod = 'native_password';
    } else if (accessVerified && owner) {
      authenticated = true;
      authMethod = 'cloudflare_access';
    }
  } else if (modeRes.mode === 'native') {
    // CRITICAL: In native mode, Cloudflare Access identity NEVER grants CMS access by itself!
    if (nativeAuthenticated) {
      authenticated = true;
      authMethod = 'native_password';
    }
  }

  // Check initial password setup eligibility (STRICTLY verified CF Access + matching owner + not completed + recent auth)
  let initialSetupEligible = false;
  if (accessVerified && owner && (modeRes.mode === 'access' || modeRes.mode === 'transition')) {
    const creds = await authRepo.getCredentials(owner.id);
    const hasPassword = Boolean(creds && (creds.initialSetupCompleted || creds.passwordHash));
    const recentAccess =
      accessIatSec !== null && Math.floor(Date.now() / 1000) - accessIatSec <= INITIAL_SETUP_RECENT_ACCESS_SEC;
    if (!hasPassword && recentAccess) {
      initialSetupEligible = true;
    }
  }

  let recentAuthFresh = false;
  if (nativeAuthenticated && nativeSession?.lastReauthAt) {
    recentAuthFresh = Date.now() - Date.parse(nativeSession.lastReauthAt) <= REAUTH_FRESHNESS_SEC * 1000;
  } else if (authMethod === 'cloudflare_access' && accessIatSec !== null) {
    recentAuthFresh = Math.floor(Date.now() / 1000) - accessIatSec <= REAUTH_FRESHNESS_SEC;
  }

  return {
    authMode: modeRes.mode,
    authModeError: modeRes.error,
    approvedOwnerEmail,
    owner,
    ownerError,
    accessVerified,
    accessIatSec,
    accessUserEmail,
    nativeSession: nativeAuthenticated ? nativeSession : null,
    nativeAuthenticated,
    authenticated,
    authMethod,
    initialSetupEligible,
    recentAuthFresh,
  };
}

function getFixedAdminBaseUrl(env: AuthRuntimeEnv, requestUrl: URL): string {
  const configuredDomain = (env.ADMIN_DOMAIN || '').trim().toLowerCase();
  if (configuredDomain && configuredDomain !== 'localhost' && !configuredDomain.startsWith('127.')) {
    // Always construct reset links using fixed configured HTTPS admin domain — never an untrusted request Host!
    return `https://${configuredDomain.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
  }
  return requestUrl.origin;
}

async function readJsonSafe<T>(request: Request): Promise<T> {
  return (await request.json().catch(() => ({}))) as T;
}

export async function handleAdminAuthRoute(params: {
  request: Request;
  url: URL;
  env: AuthRuntimeEnv;
  authRepo: AdminAuthRepository;
  customEmailProvider?: EmailProvider;
  turnstileFetchImpl?: typeof fetch;
  cfJwtJwksOverride?: { keys: Record<string, unknown>[] };
  readOwnerProfileMeta?: () => Promise<{
    professionalTitle?: string;
    avatarUrl?: string;
    preferredLanguage?: 'en' | 'ne';
  }>;
  saveOwnerProfileMeta?: (patch: {
    professionalTitle?: string;
    avatarUrl?: string;
    preferredLanguage?: 'en' | 'ne';
    displayName?: string;
  }) => Promise<void>;
}): Promise<AuthHttpResponse | null> {
  const { request, url, env, authRepo } = params;
  const pathname = url.pathname;
  const method = request.method;

  // Explicitly block registration, sign-up, user invite, and unauthenticated bootstrap endpoints!
  if (
    pathname === '/api/auth/register' ||
    pathname === '/api/auth/signup' ||
    pathname === '/api/auth/bootstrap' ||
    pathname === '/api/auth/claim' ||
    pathname === '/api/admin/users/invite'
  ) {
    return {
      status: 403,
      body: { error: 'Public registration and additional user creation are permanently disabled.' },
      headers: NO_STORE_HEADERS,
    };
  }

  const isAuthRoute = pathname.startsWith('/api/auth/') || pathname === '/api/admin/auth/status';
  const isAccountRoute = pathname.startsWith('/api/admin/account');
  const isAppearanceRoute = pathname === '/api/admin/login-appearance' || pathname === '/api/admin/login-appearance/reset';

  if (!isAuthRoute && !isAccountRoute && !isAppearanceRoute) {
    return null;
  }

  // CSRF validation on all state-changing routes
  const csrf = validateCsrfForRequest(request, url);
  if (!csrf.ok) {
    return {
      status: 403,
      body: { error: csrf.error || 'Cross-site request rejected.' },
      headers: NO_STORE_HEADERS,
    };
  }

  const isHttps = isHttpsRequest(request);
  const clientIp = getClientIp(request);
  const ipHash = await hashIpAddress(clientIp);
  const device = parseSessionDeviceInfo(request.headers.get('User-Agent'));
  const hasSiteKey = Boolean(env.TURNSTILE_SITE_KEY?.trim());
  const hasSecretKey = Boolean(env.TURNSTILE_SECRET_KEY?.trim());
  const turnstileConfigured = hasSiteKey && hasSecretKey;
  const turnstilePartial = hasSiteKey !== hasSecretKey;
  // When neither Turnstile key is configured, /api/auth/status reports turnstileRequired: false so no widget is shown.
  // When both keys are configured, strict verification runs; when only one is configured, fail closed (503).
  const allowUnconfiguredTurnstileSkip = !turnstileConfigured && !turnstilePartial;

  // ===== PUBLIC (unauthenticated, admin-host-only) ALLOWLISTED LOGIN APPEARANCE =====
  if (pathname === '/api/auth/login-appearance' && method === 'GET') {
    const modeRes = resolveAdminAuthMode(env.ADMIN_AUTH_MODE);
    const { appearance } = await authRepo.getLoginAppearance();
    // Strictly allowlisted public branding fields ONLY — never expose owner email, secrets, or config!
    return {
      status: 200,
      headers: NO_STORE_HEADERS,
      body: {
        appearance,
        authMode: modeRes.mode,
        configError: modeRes.error,
        turnstileSiteKey: turnstileConfigured ? env.TURNSTILE_SITE_KEY!.trim() : '',
        turnstileRequired: turnstileConfigured,
      },
    };
  }

  const ctx = await resolveAuthContext({
    request,
    env,
    authRepo,
    cfJwtJwksOverride: params.cfJwtJwksOverride,
  });

  // ===== AUTH STATUS =====
  if ((pathname === '/api/auth/status' || pathname === '/api/admin/auth/status') && method === 'GET') {
    const creds = ctx.owner ? await authRepo.getCredentials(ctx.owner.id) : null;
    const isTestNativeRequested = url.searchParams.get('authTest') === 'native';
    const effectiveAuthenticated =
      ctx.authenticated && !(ctx.authMode === 'transition' && isTestNativeRequested && !ctx.nativeAuthenticated);
    return {
      status: 200,
      headers: NO_STORE_HEADERS,
      body: {
        authenticated: effectiveAuthenticated,
        authMode: ctx.authMode,
        configError: ctx.authModeError,
        authMethod: effectiveAuthenticated ? ctx.authMethod : 'none',
        accessAuthenticated: ctx.accessVerified,
        nativeAuthenticated: ctx.nativeAuthenticated,
        initialPasswordSetupEligible: ctx.initialSetupEligible,
        passwordConfigured: Boolean(creds?.passwordHash),
        mfaEnabled: Boolean(creds?.mfaEnabled),
        needsBootstrap: false,
        previewAllowed: false,
        turnstileSiteKey: turnstileConfigured ? env.TURNSTILE_SITE_KEY!.trim() : '',
        turnstileRequired: turnstileConfigured,
        // Never expose owner email when effectiveAuthenticated is false
        user:
          effectiveAuthenticated && ctx.owner
            ? {
                id: ctx.owner.id,
                email: ctx.owner.email,
                name: ctx.owner.name,
                role: ctx.owner.role,
              }
            : null,
      },
    };
  }

  // Reject all login/reset mutations when ADMIN_AUTH_MODE is invalid
  if (ctx.authMode === 'invalid') {
    return {
      status: 503,
      headers: NO_STORE_HEADERS,
      body: { error: 'Authentication mode configuration error. Access is paused safely.' },
    };
  }

  // ===== LOGIN (email + password, single-owner, Turnstile, rate limit, MFA step) =====
  if (pathname === '/api/auth/login' && method === 'POST') {
    if (ctx.authMode === 'access') {
      return {
        status: 403,
        headers: NO_STORE_HEADERS,
        body: { error: 'Native password sign-in is disabled while ADMIN_AUTH_MODE is set to access.' },
      };
    }

    const body = await readJsonSafe<{
      email?: string;
      password?: string;
      rememberMe?: boolean;
      turnstileToken?: string;
    }>(request);

    // Per-IP rate limit (20 login attempts / 15 min)
    const ipLimit = await authRepo.checkRateLimitBucket({
      key: `login:ip:${ipHash}`,
      maxRequests: 20,
      windowSeconds: 900,
    });
    if (!ipLimit.allowed) {
      await authRepo.recordSecurityEvent({
        eventType: 'login.rate_limited',
        outcome: 'blocked',
        deviceLabel: device.deviceLabel,
        ipHash,
        detail: `IP rate limit triggered (${ipLimit.retryAfterSeconds}s cooldown)`,
      });
      return {
        status: 429,
        headers: { ...NO_STORE_HEADERS, 'Retry-After': String(ipLimit.retryAfterSeconds) },
        body: { error: `Too many sign-in attempts. Please wait ${ipLimit.retryAfterSeconds} seconds and try again.` },
      };
    }

    // Account-level progressive cooldown check
    const acctLimit = await authRepo.checkRateLimitBucket({
      key: 'login:owner',
      maxRequests: 30,
      windowSeconds: 900,
    });
    if (!acctLimit.allowed) {
      return {
        status: 429,
        headers: { ...NO_STORE_HEADERS, 'Retry-After': String(acctLimit.retryAfterSeconds) },
        body: { error: `Too many sign-in attempts. Please wait ${acctLimit.retryAfterSeconds} seconds and try again.` },
      };
    }

    // Turnstile verification (server-side hostname & action validated!)
    const tsCheck = await verifyTurnstileToken({
      siteKey: env.TURNSTILE_SITE_KEY,
      secretKey: env.TURNSTILE_SECRET_KEY,
      token: body.turnstileToken,
      remoteIp: clientIp !== 'unknown' ? clientIp : undefined,
      expectedAction: 'admin_login',
      expectedHostname: env.isProduction === false ? undefined : url.hostname,
      allowUnconfiguredDevSkip: allowUnconfiguredTurnstileSkip,
      fetchImpl: params.turnstileFetchImpl,
    });
    if (!tsCheck.ok) {
      return {
        status: tsCheck.status || 403,
        headers: NO_STORE_HEADERS,
        body: { error: tsCheck.error || 'Verification check failed.' },
      };
    }

    const enteredEmail = (body.email || '').trim().toLowerCase();
    const enteredPassword = typeof body.password === 'string' ? body.password : '';
    const rememberMe = body.rememberMe === true;
    const genericError = 'Invalid email address or password.';

    if (!ctx.owner || !enteredEmail || !enteredPassword) {
      await authRepo.recordFailedAuthAttempt('login:owner');
      await authRepo.recordSecurityEvent({
        eventType: 'login.failed',
        outcome: 'failure',
        deviceLabel: device.deviceLabel,
        ipHash,
        detail: !ctx.owner ? 'Owner configuration missing or ambiguous' : 'Missing credentials',
      });
      return { status: 401, headers: NO_STORE_HEADERS, body: { error: genericError } };
    }

    const creds = await authRepo.getCredentials(ctx.owner.id);
    const emailMatches = enteredEmail === ctx.owner.email.toLowerCase();
    const passwordOk =
      emailMatches && creds?.passwordHash
        ? await verifyOwnerPassword(enteredPassword, creds.passwordHash, { pepper: env.AUTH_PASSWORD_PEPPER })
        : false;

    if (!emailMatches || !passwordOk) {
      const failState = await authRepo.recordFailedAuthAttempt('login:owner');
      await authRepo.recordSecurityEvent({
        userId: ctx.owner.id,
        eventType: 'login.failed',
        outcome: 'failure',
        actorEmail: emailMatches ? ctx.owner.email : 'unrecognized',
        deviceLabel: device.deviceLabel,
        ipHash,
        detail: `Failed sign-in attempt (#${failState.failedAttempts})`,
      });
      return { status: 401, headers: NO_STORE_HEADERS, body: { error: genericError } };
    }

    // Password verified — check if MFA is enabled
    if (creds?.mfaEnabled && creds.mfaSecretEncrypted) {
      const challenge = await authRepo.createMfaChallenge({
        userId: ctx.owner.id,
        rememberMe,
        deviceLabel: device.deviceLabel,
        browserLabel: device.browserLabel,
        osLabel: device.osLabel,
        ipHash,
      });
      return {
        status: 200,
        headers: NO_STORE_HEADERS,
        body: {
          ok: true,
          mfaRequired: true,
          challengeToken: challenge.rawToken,
          expiresAt: challenge.expiresAt,
        },
      };
    }

    // Create full server-controlled session
    await authRepo.clearFailedAuthAttempts('login:owner');
    const created = await authRepo.createSession({
      userId: ctx.owner.id,
      rememberMe,
      deviceLabel: device.deviceLabel,
      browserLabel: device.browserLabel,
      osLabel: device.osLabel,
      ipHash,
      authMethod: 'native_password',
      mfaVerified: false,
    });
    await authRepo.updateOwnerLastLogin(ctx.owner.id);
    await authRepo.recordSecurityEvent({
      userId: ctx.owner.id,
      eventType: 'login.success',
      outcome: 'success',
      actorEmail: ctx.owner.email,
      deviceLabel: device.deviceLabel,
      ipHash,
      detail: rememberMe ? 'Signed in (Remember me: 7 days)' : 'Signed in (standard session: 12 hours)',
    });

    return {
      status: 200,
      headers: {
        ...NO_STORE_HEADERS,
        'Set-Cookie': buildSessionCookieHeader({
          token: created.rawToken,
          maxAgeSeconds: created.maxAgeSeconds,
          isHttps,
        }),
      },
      body: {
        ok: true,
        mfaRequired: false,
        user: { id: ctx.owner.id, email: ctx.owner.email, name: ctx.owner.name, role: ctx.owner.role },
      },
    };
  }

  // ===== MFA VERIFY STEP (TOTP code or single-use recovery code) =====
  if (pathname === '/api/auth/mfa/verify' && method === 'POST') {
    const body = await readJsonSafe<{
      challengeToken?: string;
      code?: string;
      recoveryCode?: string;
    }>(request);

    if (!ctx.owner || !body.challengeToken) {
      return { status: 401, headers: NO_STORE_HEADERS, body: { error: 'Verification challenge is invalid or expired.' } };
    }

    const challenge = await authRepo.getMfaChallenge(body.challengeToken);
    if (
      !challenge ||
      challenge.userId !== ctx.owner.id ||
      challenge.consumedAt ||
      Date.parse(challenge.expiresAt) <= Date.now() ||
      challenge.attempts >= 5
    ) {
      return { status: 401, headers: NO_STORE_HEADERS, body: { error: 'Verification challenge has expired. Please sign in again.' } };
    }

    const creds = await authRepo.getCredentials(ctx.owner.id);
    const encKey = getMfaEncryptionKey(env);
    if (!creds?.mfaEnabled || !creds.mfaSecretEncrypted || !encKey) {
      return { status: 503, headers: NO_STORE_HEADERS, body: { error: 'Two-factor authentication is temporarily unavailable.' } };
    }

    let verified = false;
    let usedMethod = 'totp';

    if (body.recoveryCode && body.recoveryCode.trim()) {
      const normalized = normalizeRecoveryCode(body.recoveryCode);
      const digest = await sha256Hex(normalized);
      verified = await authRepo.consumeRecoveryCode(ctx.owner.id, digest);
      usedMethod = 'recovery_code';
    } else if (body.code && body.code.trim()) {
      const secretBase32 = await decryptSensitiveValue(creds.mfaSecretEncrypted, encKey);
      if (secretBase32) {
        const check = await verifyTotpCode(secretBase32, body.code, {
          window: 1,
          lastAcceptedStep: creds.mfaLastTotpStep,
        });
        if (check.ok && check.step !== null) {
          await authRepo.updateTotpLastStep(ctx.owner.id, check.step);
          verified = true;
        }
      }
    }

    if (!verified) {
      await authRepo.incrementMfaChallengeAttempts(challenge.id);
      await authRepo.recordSecurityEvent({
        userId: ctx.owner.id,
        eventType: 'mfa.failed',
        outcome: 'failure',
        actorEmail: ctx.owner.email,
        deviceLabel: challenge.deviceLabel,
        ipHash,
        detail: 'Invalid MFA verification code submitted',
      });
      return { status: 401, headers: NO_STORE_HEADERS, body: { error: 'Invalid verification code. Please try again.' } };
    }

    const consumed = await authRepo.consumeMfaChallenge(challenge.id);
    if (!consumed) {
      return { status: 401, headers: NO_STORE_HEADERS, body: { error: 'Verification challenge already used.' } };
    }

    await authRepo.clearFailedAuthAttempts('login:owner');
    const created = await authRepo.createSession({
      userId: ctx.owner.id,
      rememberMe: challenge.rememberMe,
      deviceLabel: challenge.deviceLabel,
      browserLabel: challenge.browserLabel,
      osLabel: challenge.osLabel,
      ipHash,
      authMethod: usedMethod === 'recovery_code' ? 'native_password_recovery' : 'native_password_mfa',
      mfaVerified: true,
    });
    await authRepo.updateOwnerLastLogin(ctx.owner.id);
    await authRepo.recordSecurityEvent({
      userId: ctx.owner.id,
      eventType: usedMethod === 'recovery_code' ? 'login.mfa_recovery_used' : 'login.success',
      outcome: 'success',
      actorEmail: ctx.owner.email,
      deviceLabel: challenge.deviceLabel,
      ipHash,
      detail:
        usedMethod === 'recovery_code'
          ? 'Signed in using a single-use MFA recovery code'
          : 'Signed in with password and authenticator MFA',
    });

    return {
      status: 200,
      headers: {
        ...NO_STORE_HEADERS,
        'Set-Cookie': buildSessionCookieHeader({
          token: created.rawToken,
          maxAgeSeconds: created.maxAgeSeconds,
          isHttps,
        }),
      },
      body: {
        ok: true,
        usedRecoveryCode: usedMethod === 'recovery_code',
        user: { id: ctx.owner.id, email: ctx.owner.email, name: ctx.owner.name, role: ctx.owner.role },
      },
    };
  }

  // ===== LOGOUT =====
  if (pathname === '/api/auth/logout' && method === 'POST') {
    if (ctx.nativeSession) {
      await authRepo.revokeSessionById(ctx.nativeSession.sessionId, 'logout', ctx.owner?.id);
      await authRepo.recordSecurityEvent({
        userId: ctx.owner?.id,
        eventType: 'logout',
        outcome: 'info',
        actorEmail: ctx.owner?.email || '',
        deviceLabel: device.deviceLabel,
        ipHash,
        detail: 'Signed out current session',
      });
    }
    return {
      status: 200,
      headers: {
        ...NO_STORE_HEADERS,
        'Set-Cookie': buildClearSessionCookieHeader(isHttps),
      },
      body: { ok: true },
    };
  }

  // ===== FORGOT PASSWORD (generic response, rate-limited, Turnstile, cooldown, fixed HTTPS domain) =====
  if (pathname === '/api/auth/forgot-password' && method === 'POST') {
    const body = await readJsonSafe<{ email?: string; turnstileToken?: string }>(request);
    const genericMessage =
      'If that email matches our registered administrator account, a password reset link has been sent.';

    const ipRate = await authRepo.checkRateLimitBucket({
      key: `forgot:ip:${ipHash}`,
      maxRequests: 5,
      windowSeconds: 900,
    });
    if (!ipRate.allowed) {
      return {
        status: 429,
        headers: { ...NO_STORE_HEADERS, 'Retry-After': String(ipRate.retryAfterSeconds) },
        body: { error: `Please wait ${ipRate.retryAfterSeconds} seconds before requesting another reset link.` },
      };
    }

    const tsCheck = await verifyTurnstileToken({
      siteKey: env.TURNSTILE_SITE_KEY,
      secretKey: env.TURNSTILE_SECRET_KEY,
      token: body.turnstileToken,
      remoteIp: clientIp !== 'unknown' ? clientIp : undefined,
      expectedAction: 'admin_forgot_password',
      expectedHostname: env.isProduction === false ? undefined : url.hostname,
      allowUnconfiguredDevSkip: allowUnconfiguredTurnstileSkip,
      fetchImpl: params.turnstileFetchImpl,
    });
    if (!tsCheck.ok) {
      return {
        status: tsCheck.status || 403,
        headers: NO_STORE_HEADERS,
        body: { error: tsCheck.error || 'Verification check failed.' },
      };
    }

    const enteredEmail = (body.email || '').trim().toLowerCase();
    const matchesOwner = Boolean(ctx.owner && enteredEmail === ctx.owner.email.toLowerCase());

    if (matchesOwner && ctx.owner) {
      // Recovery cooldown: max 3 emails per 15 min per owner account
      const acctRate = await authRepo.checkRateLimitBucket({
        key: 'forgot:owner',
        maxRequests: 3,
        windowSeconds: 900,
      });
      if (acctRate.allowed) {
        const { rawToken } = await authRepo.issuePasswordResetToken(ctx.owner.id, ipHash);
        const fixedBase = getFixedAdminBaseUrl(env, url);
        const resetUrl = `${fixedBase}/reset-password?token=${encodeURIComponent(rawToken)}`;
        const { appearance } = await authRepo.getLoginAppearance();
        const emailLogoUrl = appearance.logoUrl.startsWith('/') ? `${fixedBase}${appearance.logoUrl}` : appearance.logoUrl;
        const mail = buildPasswordResetEmail({
          resetUrl,
          logoUrl: emailLogoUrl,
          expiresMinutes: 15,
        });
        const sendResult = await sendSecurityEmail({
          env,
          customProvider: params.customEmailProvider,
          payload: {
            id: `reset-${Date.now()}`,
            toEmail: ctx.owner.email,
            subject: mail.subject,
            htmlBody: mail.htmlBody,
            textBody: mail.textBody,
            headers: mail.headers,
          },
        });
        await authRepo.recordSecurityEvent({
          userId: ctx.owner.id,
          eventType: 'password.reset_requested',
          outcome: sendResult.ok ? 'success' : 'failure',
          actorEmail: ctx.owner.email,
          deviceLabel: device.deviceLabel,
          ipHash,
          detail: sendResult.ok
            ? 'Password reset email dispatched via transactional provider'
            : `Reset email could not be sent (${sendResult.failureCode || 'error'})`,
        });
      }
    } else {
      await authRepo.recordSecurityEvent({
        eventType: 'password.reset_requested',
        outcome: 'info',
        deviceLabel: device.deviceLabel,
        ipHash,
        detail: 'Reset requested for non-matching email (generic response returned)',
      });
    }

    return {
      status: 200,
      headers: NO_STORE_HEADERS,
      body: { ok: true, message: genericMessage },
    };
  }

  // ===== NON-CONSUMING RESET TOKEN VALIDATION (safe for email security scanners!) =====
  if (pathname === '/api/auth/reset-password/validate' && method === 'GET') {
    const token = url.searchParams.get('token') || '';
    const check = await authRepo.inspectResetToken(token);
    return {
      status: 200,
      headers: NO_STORE_HEADERS,
      body: {
        valid: check.valid,
        reason: check.reason || null,
      },
    };
  }

  // ===== RESET PASSWORD SUBMISSION (atomic consume, revokes all sessions, preserves MFA, no auto-login!) =====
  if (pathname === '/api/auth/reset-password' && method === 'POST') {
    const body = await readJsonSafe<{ token?: string; password?: string; confirmPassword?: string }>(request);
    if (!body.token || typeof body.password !== 'string') {
      return { status: 400, headers: NO_STORE_HEADERS, body: { error: 'Reset token and new password are required.' } };
    }
    if (body.password !== body.confirmPassword) {
      return { status: 400, headers: NO_STORE_HEADERS, body: { error: 'Passwords do not match.' } };
    }
    const strength = evaluatePasswordStrength(body.password);
    if (!strength.valid) {
      return { status: 400, headers: NO_STORE_HEADERS, body: { error: strength.errors[0], errors: strength.errors } };
    }
    if (!ctx.owner) {
      return { status: 503, headers: NO_STORE_HEADERS, body: { error: 'Owner account is not configured.' } };
    }

    const consumed = await authRepo.consumeResetTokenAtomically(body.token);
    if (!consumed.ok || consumed.userId !== ctx.owner.id) {
      return {
        status: 400,
        headers: NO_STORE_HEADERS,
        body: { error: 'This reset link is invalid, expired, or has already been used. Please request a new link.' },
      };
    }

    const hash = await hashOwnerPassword(body.password, { pepper: env.AUTH_PASSWORD_PEPPER });
    await authRepo.updatePassword({
      userId: ctx.owner.id,
      passwordHash: hash,
      passwordVersion: PASSWORD_HASH_VERSION,
    });
    // Revoke ALL existing native sessions immediately (MFA settings are intentionally preserved!)
    const revokedCount = await authRepo.revokeAllSessionsForUser(ctx.owner.id, 'password_reset');
    await authRepo.clearFailedAuthAttempts('login:owner');
    await authRepo.recordSecurityEvent({
      userId: ctx.owner.id,
      eventType: 'password.reset_completed',
      outcome: 'success',
      actorEmail: ctx.owner.email,
      deviceLabel: device.deviceLabel,
      ipHash,
      detail: `Password reset completed; ${revokedCount} session(s) revoked. Enabled MFA preserved.`,
    });

    const fixedBase = getFixedAdminBaseUrl(env, url);
    const { appearance } = await authRepo.getLoginAppearance();
    const emailLogoUrl = appearance.logoUrl.startsWith('/') ? `${fixedBase}${appearance.logoUrl}` : appearance.logoUrl;
    const mail = buildPasswordChangedEmail({
      occurredAt: new Date().toISOString(),
      deviceSummary: device.deviceLabel,
      logoUrl: emailLogoUrl,
    });
    await sendSecurityEmail({
      env,
      customProvider: params.customEmailProvider,
      payload: {
        id: `pwchg-${Date.now()}`,
        toEmail: ctx.owner.email,
        subject: mail.subject,
        htmlBody: mail.htmlBody,
        textBody: mail.textBody,
        headers: mail.headers,
      },
    }).catch(() => {});

    return {
      status: 200,
      headers: {
        ...NO_STORE_HEADERS,
        'Set-Cookie': buildClearSessionCookieHeader(isHttps),
      },
      body: {
        ok: true,
        message: 'Your password has been updated. Please sign in with your new password.',
      },
    };
  }

  // ===== ALL ROUTES BELOW REQUIRE AUTHENTICATION =====
  if (!ctx.authenticated || !ctx.owner) {
    return {
      status: 401,
      headers: NO_STORE_HEADERS,
      body: { error: 'Authentication required.' },
    };
  }

  // ===== ADMIN LOGIN APPEARANCE (CMS Editor) =====
  if (pathname === '/api/admin/login-appearance' && method === 'GET') {
    const data = await authRepo.getLoginAppearance();
    return {
      status: 200,
      headers: NO_STORE_HEADERS,
      body: {
        appearance: data.appearance,
        defaults: DEFAULT_ADMIN_LOGIN_APPEARANCE,
        updatedAt: data.updatedAt,
        updatedBy: data.updatedBy,
      },
    };
  }
  if (pathname === '/api/admin/login-appearance' && method === 'PUT') {
    const body = await readJsonSafe<Record<string, unknown>>(request);
    const saved = await authRepo.saveLoginAppearance(body.appearance || body, ctx.owner.email);
    await authRepo.recordSecurityEvent({
      userId: ctx.owner.id,
      eventType: 'login_appearance.updated',
      outcome: 'info',
      actorEmail: ctx.owner.email,
      deviceLabel: device.deviceLabel,
      ipHash,
      detail: 'Updated Admin Login Appearance customization',
    });
    return { status: 200, headers: NO_STORE_HEADERS, body: { ok: true, appearance: saved } };
  }
  if (pathname === '/api/admin/login-appearance/reset' && method === 'POST') {
    const reset = await authRepo.resetLoginAppearance(ctx.owner.email);
    return { status: 200, headers: NO_STORE_HEADERS, body: { ok: true, appearance: reset } };
  }

  // ===== MY ACCOUNT OVERVIEW =====
  if (pathname === '/api/admin/account' && method === 'GET') {
    const [creds, sessions, events, recoveryRemaining, profileMeta] = await Promise.all([
      authRepo.getCredentials(ctx.owner.id),
      authRepo.listActiveSessions(ctx.owner.id, ctx.nativeSession?.sessionId),
      authRepo.listSecurityEvents(50),
      authRepo.countRemainingRecoveryCodes(ctx.owner.id),
      params.readOwnerProfileMeta
        ? params.readOwnerProfileMeta()
        : Promise.resolve<{ professionalTitle?: string; avatarUrl?: string; preferredLanguage?: 'en' | 'ne' }>({}),
    ]);

    return {
      status: 200,
      headers: NO_STORE_HEADERS,
      body: {
        profile: {
          id: ctx.owner.id,
          name: ctx.owner.name,
          email: ctx.owner.email,
          role: 'Owner',
          professionalTitle: profileMeta.professionalTitle || '',
          avatarUrl: profileMeta.avatarUrl || '',
          preferredLanguage: profileMeta.preferredLanguage || 'en',
        },
        security: {
          authMode: ctx.authMode,
          authMethod: ctx.authMethod,
          passwordSet: Boolean(creds?.passwordHash),
          passwordChangedAt: creds?.passwordChangedAt || null,
          initialSetupCompleted: Boolean(creds?.initialSetupCompleted),
          initialSetupEligible: ctx.initialSetupEligible,
          mfaEnabled: Boolean(creds?.mfaEnabled),
          mfaEnrolledAt: creds?.mfaEnrolledAt || null,
          recoveryCodesRemaining: recoveryRemaining,
          recentAuthFresh: ctx.recentAuthFresh,
          mfaEncryptionConfigured: Boolean(getMfaEncryptionKey(env)),
        },
        sessions,
        events,
      },
    };
  }

  // ===== UPDATE PROFILE (email strictly read-only) =====
  if (pathname === '/api/admin/account/profile' && method === 'PUT') {
    const body = await readJsonSafe<{
      name?: string;
      professionalTitle?: string;
      avatarUrl?: string;
      preferredLanguage?: 'en' | 'ne';
    }>(request);
    if (body.name && body.name.trim()) {
      await authRepo.updateOwnerProfileName(ctx.owner.id, body.name.trim());
    }
    if (params.saveOwnerProfileMeta) {
      await params.saveOwnerProfileMeta({
        displayName: body.name?.trim() || undefined,
        professionalTitle: typeof body.professionalTitle === 'string' ? body.professionalTitle.trim().slice(0, 120) : undefined,
        avatarUrl: typeof body.avatarUrl === 'string' ? body.avatarUrl.trim().slice(0, 400) : undefined,
        preferredLanguage: body.preferredLanguage === 'ne' ? 'ne' : body.preferredLanguage === 'en' ? 'en' : undefined,
      });
    }
    return { status: 200, headers: NO_STORE_HEADERS, body: { ok: true } };
  }

  // ===== REAUTHENTICATE (for sensitive changes) =====
  if (pathname === '/api/admin/account/reauthenticate' && method === 'POST') {
    const body = await readJsonSafe<{ password?: string }>(request);
    if (ctx.authMethod === 'cloudflare_access' && !ctx.nativeSession) {
      return { status: 200, headers: NO_STORE_HEADERS, body: { ok: ctx.recentAuthFresh } };
    }
    const creds = await authRepo.getCredentials(ctx.owner.id);
    if (!creds?.passwordHash || !body.password) {
      return { status: 400, headers: NO_STORE_HEADERS, body: { error: 'Current password is required.' } };
    }
    const ok = await verifyOwnerPassword(body.password, creds.passwordHash, { pepper: env.AUTH_PASSWORD_PEPPER });
    if (!ok) {
      await authRepo.recordSecurityEvent({
        userId: ctx.owner.id,
        eventType: 'reauth.failed',
        outcome: 'failure',
        actorEmail: ctx.owner.email,
        deviceLabel: device.deviceLabel,
        ipHash,
        detail: 'Failed re-authentication check before sensitive action',
      });
      return { status: 401, headers: NO_STORE_HEADERS, body: { error: 'Current password is incorrect.' } };
    }
    if (ctx.nativeSession) {
      await authRepo.markSessionReauthenticated(ctx.nativeSession.sessionId);
    }
    return { status: 200, headers: NO_STORE_HEADERS, body: { ok: true } };
  }

  // ===== INITIAL PASSWORD SETUP (strictly verified Cloudflare Access + matching owner + recent auth + one-time) =====
  if (pathname === '/api/admin/account/initial-password' && method === 'POST') {
    if (!ctx.accessVerified || (ctx.authMode !== 'access' && ctx.authMode !== 'transition')) {
      return {
        status: 403,
        headers: NO_STORE_HEADERS,
        body: { error: 'Initial password setup is only allowed from a verified Cloudflare Access session.' },
      };
    }
    if (
      ctx.accessIatSec === null ||
      Math.floor(Date.now() / 1000) - ctx.accessIatSec > INITIAL_SETUP_RECENT_ACCESS_SEC
    ) {
      return {
        status: 403,
        headers: NO_STORE_HEADERS,
        body: { error: 'Recent Cloudflare Access sign-in is required. Please sign out and sign back in to set your initial password.' },
      };
    }

    const body = await readJsonSafe<{ password?: string; confirmPassword?: string }>(request);
    if (!body.password || body.password !== body.confirmPassword) {
      return { status: 400, headers: NO_STORE_HEADERS, body: { error: 'Passwords do not match.' } };
    }
    const strength = evaluatePasswordStrength(body.password);
    if (!strength.valid) {
      return { status: 400, headers: NO_STORE_HEADERS, body: { error: strength.errors[0], errors: strength.errors } };
    }

    const hash = await hashOwnerPassword(body.password, { pepper: env.AUTH_PASSWORD_PEPPER });
    const res = await authRepo.setInitialPassword({
      userId: ctx.owner.id,
      passwordHash: hash,
      passwordVersion: PASSWORD_HASH_VERSION,
      ipHash,
    });
    if (!res.ok) {
      return { status: 409, headers: NO_STORE_HEADERS, body: { error: res.reason } };
    }

    await authRepo.recordSecurityEvent({
      userId: ctx.owner.id,
      eventType: 'password.initial_setup',
      outcome: 'success',
      actorEmail: ctx.owner.email,
      deviceLabel: device.deviceLabel,
      ipHash,
      detail: 'Initial owner password established via verified Cloudflare Access session; setup permanently closed.',
    });

    const fixedBase = getFixedAdminBaseUrl(env, url);
    const { appearance } = await authRepo.getLoginAppearance();
    const emailLogoUrl = appearance.logoUrl.startsWith('/') ? `${fixedBase}${appearance.logoUrl}` : appearance.logoUrl;
    const mail = buildPasswordChangedEmail({
      occurredAt: new Date().toISOString(),
      deviceSummary: device.deviceLabel,
      logoUrl: emailLogoUrl,
      isInitialSetup: true,
    });
    await sendSecurityEmail({
      env,
      customProvider: params.customEmailProvider,
      payload: {
        id: `initpw-${Date.now()}`,
        toEmail: ctx.owner.email,
        subject: mail.subject,
        htmlBody: mail.htmlBody,
        textBody: mail.textBody,
        headers: mail.headers,
      },
    }).catch(() => {});

    return {
      status: 200,
      headers: NO_STORE_HEADERS,
      body: {
        ok: true,
        message: 'Initial password set successfully. One-time initial setup is now permanently closed.',
      },
    };
  }

  // ===== CHANGE PASSWORD =====
  if (pathname === '/api/admin/account/change-password' && method === 'POST') {
    const body = await readJsonSafe<{ currentPassword?: string; newPassword?: string; confirmPassword?: string }>(request);
    const creds = await authRepo.getCredentials(ctx.owner.id);
    if (!creds?.passwordHash) {
      return { status: 400, headers: NO_STORE_HEADERS, body: { error: 'No native password has been set yet. Use Initial Password Setup first.' } };
    }
    if (!body.currentPassword) {
      return { status: 400, headers: NO_STORE_HEADERS, body: { error: 'Current password is required.' } };
    }
    const currentOk = await verifyOwnerPassword(body.currentPassword, creds.passwordHash, {
      pepper: env.AUTH_PASSWORD_PEPPER,
    });
    if (!currentOk) {
      await authRepo.recordSecurityEvent({
        userId: ctx.owner.id,
        eventType: 'password.change_failed',
        outcome: 'failure',
        actorEmail: ctx.owner.email,
        deviceLabel: device.deviceLabel,
        ipHash,
        detail: 'Current password verification failed during password change',
      });
      return { status: 401, headers: NO_STORE_HEADERS, body: { error: 'Current password is incorrect.' } };
    }
    if (!body.newPassword || body.newPassword !== body.confirmPassword) {
      return { status: 400, headers: NO_STORE_HEADERS, body: { error: 'New passwords do not match.' } };
    }
    const strength = evaluatePasswordStrength(body.newPassword);
    if (!strength.valid) {
      return { status: 400, headers: NO_STORE_HEADERS, body: { error: strength.errors[0], errors: strength.errors } };
    }

    const newHash = await hashOwnerPassword(body.newPassword, { pepper: env.AUTH_PASSWORD_PEPPER });
    await authRepo.updatePassword({
      userId: ctx.owner.id,
      passwordHash: newHash,
      passwordVersion: PASSWORD_HASH_VERSION,
    });
    // Revoke all other sessions and refresh reauth on current session
    const revokedOthers = await authRepo.revokeAllSessionsForUser(
      ctx.owner.id,
      'password_changed',
      ctx.nativeSession?.sessionId || null
    );
    if (ctx.nativeSession) {
      await authRepo.markSessionReauthenticated(ctx.nativeSession.sessionId);
    }

    await authRepo.recordSecurityEvent({
      userId: ctx.owner.id,
      eventType: 'password.changed',
      outcome: 'success',
      actorEmail: ctx.owner.email,
      deviceLabel: device.deviceLabel,
      ipHash,
      detail: `Password changed; ${revokedOthers} other session(s) revoked`,
    });

    const fixedBase = getFixedAdminBaseUrl(env, url);
    const { appearance } = await authRepo.getLoginAppearance();
    const emailLogoUrl = appearance.logoUrl.startsWith('/') ? `${fixedBase}${appearance.logoUrl}` : appearance.logoUrl;
    const mail = buildPasswordChangedEmail({
      occurredAt: new Date().toISOString(),
      deviceSummary: device.deviceLabel,
      logoUrl: emailLogoUrl,
    });
    await sendSecurityEmail({
      env,
      customProvider: params.customEmailProvider,
      payload: {
        id: `pwchg-${Date.now()}`,
        toEmail: ctx.owner.email,
        subject: mail.subject,
        htmlBody: mail.htmlBody,
        textBody: mail.textBody,
        headers: mail.headers,
      },
    }).catch(() => {});

    return {
      status: 200,
      headers: NO_STORE_HEADERS,
      body: { ok: true, message: 'Password updated successfully. Other signed-in sessions have been revoked.' },
    };
  }

  // ===== SESSION MANAGEMENT =====
  if (pathname.startsWith('/api/admin/account/sessions/') && pathname.endsWith('/revoke') && method === 'POST') {
    const sessionId = pathname.slice('/api/admin/account/sessions/'.length, -'/revoke'.length);
    const revoked = await authRepo.revokeSessionById(sessionId, 'manual_revoke', ctx.owner.id);
    if (revoked) {
      await authRepo.recordSecurityEvent({
        userId: ctx.owner.id,
        eventType: 'session.revoked',
        outcome: 'info',
        actorEmail: ctx.owner.email,
        deviceLabel: device.deviceLabel,
        ipHash,
        detail: `Revoked session ${sessionId.slice(0, 12)}`,
      });
    }
    const isCurrent = ctx.nativeSession?.sessionId === sessionId;
    return {
      status: 200,
      headers: isCurrent
        ? { ...NO_STORE_HEADERS, 'Set-Cookie': buildClearSessionCookieHeader(isHttps) }
        : NO_STORE_HEADERS,
      body: { ok: revoked, signedOutCurrent: isCurrent },
    };
  }

  if (pathname === '/api/admin/account/sessions/revoke-all' && method === 'POST') {
    const body = await readJsonSafe<{ includeCurrent?: boolean }>(request);
    const count = await authRepo.revokeAllSessionsForUser(
      ctx.owner.id,
      'logout_everywhere',
      body.includeCurrent ? null : ctx.nativeSession?.sessionId || null
    );
    await authRepo.recordSecurityEvent({
      userId: ctx.owner.id,
      eventType: 'session.logout_everywhere',
      outcome: 'info',
      actorEmail: ctx.owner.email,
      deviceLabel: device.deviceLabel,
      ipHash,
      detail: `Revoked ${count} active session(s)`,
    });
    return {
      status: 200,
      headers: body.includeCurrent
        ? { ...NO_STORE_HEADERS, 'Set-Cookie': buildClearSessionCookieHeader(isHttps) }
        : NO_STORE_HEADERS,
      body: { ok: true, revokedCount: count },
    };
  }

  // ===== TWO-FACTOR AUTHENTICATION (TOTP Enrollment, Enable, Disable, Recovery Codes) =====
  if (pathname === '/api/admin/account/mfa/setup' && method === 'POST') {
    const encKey = getMfaEncryptionKey(env);
    if (!encKey) {
      return {
        status: 503,
        headers: NO_STORE_HEADERS,
        body: { error: 'AUTH_ENCRYPTION_KEY Worker secret is required to enroll two-factor authentication.' },
      };
    }
    const body = await readJsonSafe<{ currentPassword?: string }>(request);
    const creds = await authRepo.getCredentials(ctx.owner.id);
    if (creds?.passwordHash && !ctx.recentAuthFresh) {
      if (!body.currentPassword) {
        return { status: 403, headers: NO_STORE_HEADERS, body: { error: 'Please confirm your current password first.' } };
      }
      const ok = await verifyOwnerPassword(body.currentPassword, creds.passwordHash, {
        pepper: env.AUTH_PASSWORD_PEPPER,
      });
      if (!ok) return { status: 401, headers: NO_STORE_HEADERS, body: { error: 'Current password is incorrect.' } };
      if (ctx.nativeSession) await authRepo.markSessionReauthenticated(ctx.nativeSession.sessionId);
    }

    const secret = generateTotpSecret(20);
    const { encryptSensitiveValue } = await import('../shared/adminAuth');
    const encrypted = await encryptSensitiveValue(secret, encKey);
    await authRepo.savePendingMfaSecret(ctx.owner.id, encrypted);
    const otpauthUri = buildOtpAuthUri({
      secret,
      accountEmail: ctx.owner.email,
      issuer: 'Salikram Timalsina CMS',
    });

    return {
      status: 200,
      headers: NO_STORE_HEADERS,
      body: { ok: true, secret, otpauthUri },
    };
  }

  if (pathname === '/api/admin/account/mfa/enable' && method === 'POST') {
    const encKey = getMfaEncryptionKey(env);
    if (!encKey) {
      return { status: 503, headers: NO_STORE_HEADERS, body: { error: 'AUTH_ENCRYPTION_KEY is required.' } };
    }
    const body = await readJsonSafe<{ code?: string }>(request);
    const creds = await authRepo.getCredentials(ctx.owner.id);
    if (!creds?.mfaPendingSecretEncrypted) {
      return { status: 400, headers: NO_STORE_HEADERS, body: { error: 'Start MFA setup before verifying a code.' } };
    }
    const secretBase32 = await decryptSensitiveValue(creds.mfaPendingSecretEncrypted, encKey);
    if (!secretBase32) {
      return { status: 500, headers: NO_STORE_HEADERS, body: { error: 'Unable to read pending MFA secret.' } };
    }
    const check = await verifyTotpCode(secretBase32, body.code || '', { window: 1 });
    if (!check.ok || check.step === null) {
      return { status: 400, headers: NO_STORE_HEADERS, body: { error: 'Invalid 6-digit verification code.' } };
    }

    const recoveryCodes = generateRecoveryCodes(8);
    const recoveryDigests = await Promise.all(recoveryCodes.map((c) => sha256Hex(normalizeRecoveryCode(c))));
    await authRepo.enableMfa({
      userId: ctx.owner.id,
      encryptedSecret: creds.mfaPendingSecretEncrypted,
      lastTotpStep: check.step,
      recoveryCodeDigests: recoveryDigests,
    });
    await authRepo.recordSecurityEvent({
      userId: ctx.owner.id,
      eventType: 'mfa.enabled',
      outcome: 'success',
      actorEmail: ctx.owner.email,
      deviceLabel: device.deviceLabel,
      ipHash,
      detail: 'Authenticator-app two-factor authentication enabled',
    });

    const fixedBase = getFixedAdminBaseUrl(env, url);
    const { appearance } = await authRepo.getLoginAppearance();
    const emailLogoUrl = appearance.logoUrl.startsWith('/') ? `${fixedBase}${appearance.logoUrl}` : appearance.logoUrl;
    const mail = buildMfaChangedEmail({
      action: 'enabled',
      occurredAt: new Date().toISOString(),
      deviceSummary: device.deviceLabel,
      logoUrl: emailLogoUrl,
    });
    await sendSecurityEmail({
      env,
      customProvider: params.customEmailProvider,
      payload: { id: `mfaon-${Date.now()}`, toEmail: ctx.owner.email, subject: mail.subject, htmlBody: mail.htmlBody, textBody: mail.textBody, headers: mail.headers },
    }).catch(() => {});

    return {
      status: 200,
      headers: NO_STORE_HEADERS,
      body: {
        ok: true,
        recoveryCodes, // Shown ONCE — never stored plaintext or logged!
      },
    };
  }

  if (pathname === '/api/admin/account/mfa/disable' && method === 'POST') {
    const encKey = getMfaEncryptionKey(env);
    const body = await readJsonSafe<{ currentPassword?: string; code?: string; recoveryCode?: string }>(request);
    const creds = await authRepo.getCredentials(ctx.owner.id);
    if (!creds?.mfaEnabled || !creds.mfaSecretEncrypted) {
      return { status: 400, headers: NO_STORE_HEADERS, body: { error: 'Two-factor authentication is not enabled.' } };
    }
    if (creds.passwordHash) {
      const pwOk =
        Boolean(body.currentPassword) &&
        (await verifyOwnerPassword(body.currentPassword!, creds.passwordHash, { pepper: env.AUTH_PASSWORD_PEPPER }));
      if (!pwOk) {
        return { status: 401, headers: NO_STORE_HEADERS, body: { error: 'Current password is required and must be valid.' } };
      }
    }
    let secondFactorOk = false;
    if (body.recoveryCode) {
      const digest = await sha256Hex(normalizeRecoveryCode(body.recoveryCode));
      secondFactorOk = await authRepo.consumeRecoveryCode(ctx.owner.id, digest);
    } else if (body.code && encKey) {
      const secretBase32 = await decryptSensitiveValue(creds.mfaSecretEncrypted, encKey);
      if (secretBase32) {
        const check = await verifyTotpCode(secretBase32, body.code, {
          window: 1,
          lastAcceptedStep: creds.mfaLastTotpStep,
        });
        secondFactorOk = check.ok;
      }
    }
    if (!secondFactorOk) {
      return { status: 401, headers: NO_STORE_HEADERS, body: { error: 'Valid authenticator code or recovery code is required.' } };
    }

    await authRepo.disableMfa(ctx.owner.id);
    await authRepo.recordSecurityEvent({
      userId: ctx.owner.id,
      eventType: 'mfa.disabled',
      outcome: 'info',
      actorEmail: ctx.owner.email,
      deviceLabel: device.deviceLabel,
      ipHash,
      detail: 'Two-factor authentication disabled after password + MFA verification',
    });

    const fixedBase = getFixedAdminBaseUrl(env, url);
    const { appearance } = await authRepo.getLoginAppearance();
    const emailLogoUrl = appearance.logoUrl.startsWith('/') ? `${fixedBase}${appearance.logoUrl}` : appearance.logoUrl;
    const mail = buildMfaChangedEmail({
      action: 'disabled',
      occurredAt: new Date().toISOString(),
      deviceSummary: device.deviceLabel,
      logoUrl: emailLogoUrl,
    });
    await sendSecurityEmail({
      env,
      customProvider: params.customEmailProvider,
      payload: { id: `mfaoff-${Date.now()}`, toEmail: ctx.owner.email, subject: mail.subject, htmlBody: mail.htmlBody, textBody: mail.textBody, headers: mail.headers },
    }).catch(() => {});

    return { status: 200, headers: NO_STORE_HEADERS, body: { ok: true } };
  }

  if (pathname === '/api/admin/account/mfa/recovery-codes/regenerate' && method === 'POST') {
    const encKey = getMfaEncryptionKey(env);
    const body = await readJsonSafe<{ currentPassword?: string; code?: string }>(request);
    const creds = await authRepo.getCredentials(ctx.owner.id);
    if (!creds?.mfaEnabled || !creds.mfaSecretEncrypted || !encKey) {
      return { status: 400, headers: NO_STORE_HEADERS, body: { error: 'Two-factor authentication is not enabled.' } };
    }
    if (creds.passwordHash) {
      const pwOk =
        Boolean(body.currentPassword) &&
        (await verifyOwnerPassword(body.currentPassword!, creds.passwordHash, { pepper: env.AUTH_PASSWORD_PEPPER }));
      if (!pwOk) return { status: 401, headers: NO_STORE_HEADERS, body: { error: 'Current password is incorrect.' } };
    }
    const secretBase32 = await decryptSensitiveValue(creds.mfaSecretEncrypted, encKey);
    if (!secretBase32) return { status: 500, headers: NO_STORE_HEADERS, body: { error: 'Unable to verify authenticator.' } };
    const check = await verifyTotpCode(secretBase32, body.code || '', {
      window: 1,
      lastAcceptedStep: creds.mfaLastTotpStep,
    });
    if (!check.ok || check.step === null) {
      return { status: 401, headers: NO_STORE_HEADERS, body: { error: 'Valid 6-digit authenticator code is required.' } };
    }
    await authRepo.updateTotpLastStep(ctx.owner.id, check.step);
    const recoveryCodes = generateRecoveryCodes(8);
    const digests = await Promise.all(recoveryCodes.map((c) => sha256Hex(normalizeRecoveryCode(c))));
    await authRepo.replaceRecoveryCodes(ctx.owner.id, digests);
    await authRepo.recordSecurityEvent({
      userId: ctx.owner.id,
      eventType: 'mfa.recovery_regenerated',
      outcome: 'info',
      actorEmail: ctx.owner.email,
      deviceLabel: device.deviceLabel,
      ipHash,
      detail: 'Single-use MFA recovery codes regenerated',
    });

    const fixedBase = getFixedAdminBaseUrl(env, url);
    const { appearance } = await authRepo.getLoginAppearance();
    const emailLogoUrl = appearance.logoUrl.startsWith('/') ? `${fixedBase}${appearance.logoUrl}` : appearance.logoUrl;
    const mail = buildMfaChangedEmail({
      action: 'recovery_regenerated',
      occurredAt: new Date().toISOString(),
      deviceSummary: device.deviceLabel,
      logoUrl: emailLogoUrl,
    });
    await sendSecurityEmail({
      env,
      customProvider: params.customEmailProvider,
      payload: { id: `mfarec-${Date.now()}`, toEmail: ctx.owner.email, subject: mail.subject, htmlBody: mail.htmlBody, textBody: mail.textBody, headers: mail.headers },
    }).catch(() => {});

    return { status: 200, headers: NO_STORE_HEADERS, body: { ok: true, recoveryCodes } };
  }

  return null;
}
