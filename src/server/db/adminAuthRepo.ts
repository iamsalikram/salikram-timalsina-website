// Unified Single-Owner Authentication Repository (Cloudflare D1 & Node SQLite).
// Uses parameterized queries exclusively and NEVER returns password hashes, encrypted secrets, or token digests to clients.

import type { DatabaseSync } from 'node:sqlite';
import {
  DEFAULT_ADMIN_LOGIN_APPEARANCE,
  MFA_CHALLENGE_TTL_SEC,
  RESET_TOKEN_TTL_SEC,
  SESSION_INACTIVITY_NORMAL_SEC,
  SESSION_INACTIVITY_REMEMBER_SEC,
  SESSION_MAX_AGE_NORMAL_SEC,
  SESSION_MAX_AGE_REMEMBER_SEC,
  generateOpaqueToken,
  sanitizeAdminLoginAppearance,
  sha256Hex,
  type AdminLoginAppearance,
} from '../../shared/adminAuth';
import type { UnifiedSqlDb } from './communicationRepo';

export interface ActiveOwnerRecord {
  id: string;
  email: string;
  name: string;
  role: 'owner';
  status: 'active';
  permissions: string[];
  lastLoginAt: string | null;
  createdAt: string;
}

export interface OwnerCredentialsRow {
  userId: string;
  passwordHash: string | null;
  passwordVersion: string;
  passwordSetAt: string | null;
  passwordChangedAt: string | null;
  initialSetupCompleted: boolean;
  initialSetupAt: string | null;
  mfaEnabled: boolean;
  mfaSecretEncrypted: string | null;
  mfaPendingSecretEncrypted: string | null;
  mfaEnrolledAt: string | null;
  mfaLastTotpStep: number | null;
  updatedAt: string;
}

export interface AdminSessionView {
  id: string;
  rememberMe: boolean;
  deviceLabel: string;
  browserLabel: string;
  osLabel: string;
  authMethod: string;
  mfaVerifiedAt: string | null;
  lastReauthAt: string | null;
  lastActiveAt: string;
  expiresAt: string;
  createdAt: string;
  isCurrent: boolean;
}

export interface ActiveSessionLookup {
  sessionId: string;
  userId: string;
  rememberMe: boolean;
  deviceLabel: string;
  browserLabel: string;
  osLabel: string;
  authMethod: string;
  mfaVerifiedAt: string | null;
  lastReauthAt: string | null;
  lastActiveAt: string;
  expiresAt: string;
  createdAt: string;
}

export interface MfaChallengeRecord {
  id: string;
  userId: string;
  rememberMe: boolean;
  deviceLabel: string;
  browserLabel: string;
  osLabel: string;
  ipHash: string;
  attempts: number;
  expiresAt: string;
  consumedAt: string | null;
}

export interface AuthSecurityEventRecord {
  id: string;
  eventType: string;
  outcome: 'success' | 'failure' | 'blocked' | 'info';
  actorEmail: string;
  deviceLabel: string;
  detail: string;
  createdAt: string;
}

export function ensureSingleOwnerAuthSqliteSchema(sqlite: DatabaseSync): void {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS owner_auth_credentials (
      user_id TEXT PRIMARY KEY,
      password_hash TEXT,
      password_version TEXT NOT NULL DEFAULT 'pbkdf2_sha256_v1',
      password_set_at TEXT,
      password_changed_at TEXT,
      initial_setup_completed INTEGER NOT NULL DEFAULT 0,
      initial_setup_at TEXT,
      initial_setup_ip_hash TEXT,
      mfa_enabled INTEGER NOT NULL DEFAULT 0,
      mfa_secret_encrypted TEXT,
      mfa_pending_secret_encrypted TEXT,
      mfa_enrolled_at TEXT,
      mfa_last_totp_step INTEGER,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS owner_mfa_recovery_codes (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      code_digest TEXT UNIQUE NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_mfa_recovery_user ON owner_mfa_recovery_codes(user_id, used_at);

    CREATE TABLE IF NOT EXISTS admin_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_digest TEXT UNIQUE NOT NULL,
      remember_me INTEGER NOT NULL DEFAULT 0,
      device_label TEXT NOT NULL DEFAULT 'Unknown device',
      browser_label TEXT NOT NULL DEFAULT 'Unknown browser',
      os_label TEXT NOT NULL DEFAULT 'Unknown OS',
      ip_hash TEXT NOT NULL DEFAULT '',
      auth_method TEXT NOT NULL DEFAULT 'native_password',
      mfa_verified_at TEXT,
      last_reauth_at TEXT,
      last_active_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      revoked_at TEXT,
      revoked_reason TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_admin_sessions_user ON admin_sessions(user_id, revoked_at, expires_at);

    CREATE TABLE IF NOT EXISTS admin_mfa_challenges (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_digest TEXT UNIQUE NOT NULL,
      remember_me INTEGER NOT NULL DEFAULT 0,
      device_label TEXT NOT NULL DEFAULT 'Unknown device',
      browser_label TEXT NOT NULL DEFAULT 'Unknown browser',
      os_label TEXT NOT NULL DEFAULT 'Unknown OS',
      ip_hash TEXT NOT NULL DEFAULT '',
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      consumed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_digest TEXT UNIQUE NOT NULL,
      requested_ip_hash TEXT NOT NULL DEFAULT '',
      expires_at TEXT NOT NULL,
      used_at TEXT,
      invalidated_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_password_reset_user ON password_reset_tokens(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS auth_security_events (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      event_type TEXT NOT NULL,
      outcome TEXT NOT NULL,
      actor_email TEXT NOT NULL DEFAULT '',
      device_label TEXT NOT NULL DEFAULT '',
      ip_hash TEXT NOT NULL DEFAULT '',
      detail TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_auth_security_events_created ON auth_security_events(created_at DESC);

    CREATE TABLE IF NOT EXISTS auth_rate_limits (
      rate_key TEXT PRIMARY KEY,
      count INTEGER NOT NULL DEFAULT 0,
      failed_attempts INTEGER NOT NULL DEFAULT 0,
      window_started_at TEXT NOT NULL,
      blocked_until TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_login_appearance (
      id TEXT PRIMARY KEY,
      config_json TEXT NOT NULL,
      updated_by TEXT NOT NULL DEFAULT 'system',
      updated_at TEXT NOT NULL
    );
  `);

  sqlite
    .prepare(
      `INSERT OR IGNORE INTO admin_login_appearance (id, config_json, updated_by, updated_at)
       VALUES ('default', ?, 'system', ?)`
    )
    .run(JSON.stringify(DEFAULT_ADMIN_LOGIN_APPEARANCE), new Date().toISOString());
}

export class AdminAuthRepository {
  constructor(private readonly db: UnifiedSqlDb) {}

  async resolveSoleActiveOwner(
    approvedOwnerEmail: string | null
  ): Promise<{ ok: true; owner: ActiveOwnerRecord } | { ok: false; reason: string }> {
    if (!approvedOwnerEmail) {
      return { ok: false, reason: 'ADMIN_OWNER_EMAIL is not configured on the server.' };
    }
    const targetEmail = approvedOwnerEmail.trim().toLowerCase();
    const activeOwners = await this.db.all<Record<string, unknown>>(
      `SELECT id, email, name, role, permissions_json, status, last_login_at, created_at
       FROM users
       WHERE role = 'owner' AND status = 'active'
       ORDER BY created_at ASC`
    );

    if (activeOwners.length === 0) {
      return { ok: false, reason: 'No active owner record exists in the database.' };
    }
    if (activeOwners.length > 1) {
      return { ok: false, reason: 'Multiple active owner records detected; failing closed for safety.' };
    }

    const row = activeOwners[0];
    const rowEmail = String(row.email || '').trim().toLowerCase();
    if (rowEmail !== targetEmail) {
      return {
        ok: false,
        reason: 'Configured ADMIN_OWNER_EMAIL does not match the active database owner record.',
      };
    }

    let permissions: string[] = ['*'];
    try {
      const parsed = JSON.parse(String(row.permissions_json || '["*"]'));
      if (Array.isArray(parsed)) permissions = parsed.map(String);
    } catch {
      permissions = ['*'];
    }

    return {
      ok: true,
      owner: {
        id: String(row.id),
        email: String(row.email),
        name: String(row.name || 'Salikram Timalsina'),
        role: 'owner',
        status: 'active',
        permissions,
        lastLoginAt: row.last_login_at ? String(row.last_login_at) : null,
        createdAt: String(row.created_at || new Date().toISOString()),
      },
    };
  }

  async getCredentials(userId: string): Promise<OwnerCredentialsRow | null> {
    const row = await this.db.first<Record<string, unknown>>(
      `SELECT * FROM owner_auth_credentials WHERE user_id = ?`,
      [userId]
    );
    if (!row) return null;
    return {
      userId: String(row.user_id),
      passwordHash: row.password_hash ? String(row.password_hash) : null,
      passwordVersion: String(row.password_version || 'pbkdf2_sha256_v1'),
      passwordSetAt: row.password_set_at ? String(row.password_set_at) : null,
      passwordChangedAt: row.password_changed_at ? String(row.password_changed_at) : null,
      initialSetupCompleted: Number(row.initial_setup_completed || 0) === 1,
      initialSetupAt: row.initial_setup_at ? String(row.initial_setup_at) : null,
      mfaEnabled: Number(row.mfa_enabled || 0) === 1,
      mfaSecretEncrypted: row.mfa_secret_encrypted ? String(row.mfa_secret_encrypted) : null,
      mfaPendingSecretEncrypted: row.mfa_pending_secret_encrypted ? String(row.mfa_pending_secret_encrypted) : null,
      mfaEnrolledAt: row.mfa_enrolled_at ? String(row.mfa_enrolled_at) : null,
      mfaLastTotpStep:
        row.mfa_last_totp_step !== null && row.mfa_last_totp_step !== undefined
          ? Number(row.mfa_last_totp_step)
          : null,
      updatedAt: String(row.updated_at || ''),
    };
  }

  async setInitialPassword(params: {
    userId: string;
    passwordHash: string;
    passwordVersion: string;
    ipHash: string;
  }): Promise<{ ok: true } | { ok: false; reason: string }> {
    const now = new Date().toISOString();
    const existing = await this.getCredentials(params.userId);
    if (existing && (existing.initialSetupCompleted || existing.passwordHash)) {
      return { ok: false, reason: 'Initial password setup has already been completed and is closed.' };
    }

    if (!existing) {
      const res = await this.db.run(
        `INSERT OR IGNORE INTO owner_auth_credentials (
           user_id, password_hash, password_version, password_set_at, password_changed_at,
           initial_setup_completed, initial_setup_at, initial_setup_ip_hash, mfa_enabled, updated_at
         ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, 0, ?)`,
        [params.userId, params.passwordHash, params.passwordVersion, now, now, now, params.ipHash, now]
      );
      if ((res.changes ?? 0) === 0) {
        return { ok: false, reason: 'Initial password setup has already been completed.' };
      }
      return { ok: true };
    }

    const res = await this.db.run(
      `UPDATE owner_auth_credentials
       SET password_hash = ?, password_version = ?, password_set_at = ?, password_changed_at = ?,
           initial_setup_completed = 1, initial_setup_at = ?, initial_setup_ip_hash = ?, updated_at = ?
       WHERE user_id = ? AND initial_setup_completed = 0 AND (password_hash IS NULL OR password_hash = '')`,
      [params.passwordHash, params.passwordVersion, now, now, now, params.ipHash, now, params.userId]
    );
    if ((res.changes ?? 0) === 0) {
      return { ok: false, reason: 'Initial password setup has already been completed.' };
    }
    return { ok: true };
  }

  async updatePassword(params: { userId: string; passwordHash: string; passwordVersion: string }): Promise<void> {
    const now = new Date().toISOString();
    const existing = await this.getCredentials(params.userId);
    if (!existing) {
      await this.db.run(
        `INSERT INTO owner_auth_credentials (
           user_id, password_hash, password_version, password_set_at, password_changed_at,
           initial_setup_completed, initial_setup_at, mfa_enabled, updated_at
         ) VALUES (?, ?, ?, ?, ?, 1, ?, 0, ?)`,
        [params.userId, params.passwordHash, params.passwordVersion, now, now, now, now]
      );
      return;
    }
    await this.db.run(
      `UPDATE owner_auth_credentials
       SET password_hash = ?, password_version = ?, password_changed_at = ?,
           initial_setup_completed = 1, updated_at = ?
       WHERE user_id = ?`,
      [params.passwordHash, params.passwordVersion, now, now, params.userId]
    );
  }

  async updateOwnerLastLogin(userId: string): Promise<void> {
    await this.db.run(`UPDATE users SET last_login_at = ? WHERE id = ?`, [new Date().toISOString(), userId]);
  }

  async updateOwnerProfileName(userId: string, name: string): Promise<void> {
    await this.db.run(`UPDATE users SET name = ? WHERE id = ?`, [name.trim().slice(0, 80), userId]);
  }

  // ===== MFA Secret & Recovery Codes =====

  async savePendingMfaSecret(userId: string, encryptedSecret: string): Promise<void> {
    const now = new Date().toISOString();
    const existing = await this.getCredentials(userId);
    if (!existing) {
      await this.db.run(
        `INSERT INTO owner_auth_credentials (
           user_id, mfa_enabled, mfa_pending_secret_encrypted, initial_setup_completed, updated_at
         ) VALUES (?, 0, ?, 0, ?)`,
        [userId, encryptedSecret, now]
      );
      return;
    }
    await this.db.run(
      `UPDATE owner_auth_credentials SET mfa_pending_secret_encrypted = ?, updated_at = ? WHERE user_id = ?`,
      [encryptedSecret, now, userId]
    );
  }

  async enableMfa(params: {
    userId: string;
    encryptedSecret: string;
    lastTotpStep: number;
    recoveryCodeDigests: string[];
  }): Promise<void> {
    const now = new Date().toISOString();
    await this.db.run(
      `UPDATE owner_auth_credentials
       SET mfa_enabled = 1, mfa_secret_encrypted = ?, mfa_pending_secret_encrypted = NULL,
           mfa_enrolled_at = ?, mfa_last_totp_step = ?, updated_at = ?
       WHERE user_id = ?`,
      [params.encryptedSecret, now, params.lastTotpStep, now, params.userId]
    );
    await this.replaceRecoveryCodes(params.userId, params.recoveryCodeDigests);
  }

  async disableMfa(userId: string): Promise<void> {
    const now = new Date().toISOString();
    await this.db.run(
      `UPDATE owner_auth_credentials
       SET mfa_enabled = 0, mfa_secret_encrypted = NULL, mfa_pending_secret_encrypted = NULL,
           mfa_enrolled_at = NULL, mfa_last_totp_step = NULL, updated_at = ?
       WHERE user_id = ?`,
      [now, userId]
    );
    await this.db.run(`DELETE FROM owner_mfa_recovery_codes WHERE user_id = ?`, [userId]);
  }

  async updateTotpLastStep(userId: string, step: number): Promise<void> {
    await this.db.run(
      `UPDATE owner_auth_credentials SET mfa_last_totp_step = ?, updated_at = ? WHERE user_id = ?`,
      [step, new Date().toISOString(), userId]
    );
  }

  async replaceRecoveryCodes(userId: string, codeDigests: string[]): Promise<void> {
    const now = new Date().toISOString();
    await this.db.run(`DELETE FROM owner_mfa_recovery_codes WHERE user_id = ?`, [userId]);
    for (let i = 0; i < codeDigests.length; i += 1) {
      await this.db.run(
        `INSERT INTO owner_mfa_recovery_codes (id, user_id, code_digest, used_at, created_at)
         VALUES (?, ?, ?, NULL, ?)`,
        [`mrc-${Date.now()}-${i}-${generateOpaqueToken(4)}`, userId, codeDigests[i], now]
      );
    }
  }

  async countRemainingRecoveryCodes(userId: string): Promise<number> {
    const row = await this.db.first<{ c: number }>(
      `SELECT COUNT(*) as c FROM owner_mfa_recovery_codes WHERE user_id = ? AND used_at IS NULL`,
      [userId]
    );
    return Number(row?.c || 0);
  }

  async consumeRecoveryCode(userId: string, codeDigest: string): Promise<boolean> {
    const now = new Date().toISOString();
    const res = await this.db.run(
      `UPDATE owner_mfa_recovery_codes SET used_at = ?
       WHERE user_id = ? AND code_digest = ? AND used_at IS NULL`,
      [now, userId, codeDigest]
    );
    return (res.changes ?? 0) === 1;
  }

  // ===== MFA Challenges (short-lived between password & TOTP step) =====

  async createMfaChallenge(params: {
    userId: string;
    rememberMe: boolean;
    deviceLabel: string;
    browserLabel: string;
    osLabel: string;
    ipHash: string;
  }): Promise<{ rawToken: string; expiresAt: string }> {
    const rawToken = generateOpaqueToken(32);
    const tokenDigest = await sha256Hex(rawToken);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + MFA_CHALLENGE_TTL_SEC * 1000).toISOString();
    await this.db.run(
      `INSERT INTO admin_mfa_challenges (
         id, user_id, token_digest, remember_me, device_label, browser_label, os_label,
         ip_hash, attempts, expires_at, consumed_at, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, NULL, ?)`,
      [
        `mfac-${Date.now()}-${generateOpaqueToken(6)}`,
        params.userId,
        tokenDigest,
        params.rememberMe ? 1 : 0,
        params.deviceLabel,
        params.browserLabel,
        params.osLabel,
        params.ipHash,
        expiresAt,
        now.toISOString(),
      ]
    );
    return { rawToken, expiresAt };
  }

  async getMfaChallenge(rawToken: string): Promise<MfaChallengeRecord | null> {
    if (!rawToken || rawToken.length < 16) return null;
    const tokenDigest = await sha256Hex(rawToken);
    const row = await this.db.first<Record<string, unknown>>(
      `SELECT * FROM admin_mfa_challenges WHERE token_digest = ?`,
      [tokenDigest]
    );
    if (!row) return null;
    return {
      id: String(row.id),
      userId: String(row.user_id),
      rememberMe: Number(row.remember_me || 0) === 1,
      deviceLabel: String(row.device_label || 'Unknown device'),
      browserLabel: String(row.browser_label || 'Browser'),
      osLabel: String(row.os_label || 'Unknown OS'),
      ipHash: String(row.ip_hash || ''),
      attempts: Number(row.attempts || 0),
      expiresAt: String(row.expires_at),
      consumedAt: row.consumed_at ? String(row.consumed_at) : null,
    };
  }

  async incrementMfaChallengeAttempts(id: string): Promise<void> {
    await this.db.run(`UPDATE admin_mfa_challenges SET attempts = attempts + 1 WHERE id = ?`, [id]);
  }

  async consumeMfaChallenge(id: string): Promise<boolean> {
    const res = await this.db.run(
      `UPDATE admin_mfa_challenges SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL`,
      [new Date().toISOString(), id]
    );
    return (res.changes ?? 0) === 1;
  }

  // ===== Server-Controlled Sessions =====

  async createSession(params: {
    userId: string;
    rememberMe: boolean;
    deviceLabel: string;
    browserLabel: string;
    osLabel: string;
    ipHash: string;
    authMethod?: string;
    mfaVerified?: boolean;
  }): Promise<{ rawToken: string; sessionId: string; maxAgeSeconds: number; expiresAt: string }> {
    const rawToken = generateOpaqueToken(32);
    const tokenDigest = await sha256Hex(rawToken);
    const maxAgeSeconds = params.rememberMe ? SESSION_MAX_AGE_REMEMBER_SEC : SESSION_MAX_AGE_NORMAL_SEC;
    const now = new Date();
    const nowIso = now.toISOString();
    const expiresAt = new Date(now.getTime() + maxAgeSeconds * 1000).toISOString();
    const sessionId = `ses-${Date.now()}-${generateOpaqueToken(6)}`;

    await this.db.run(
      `INSERT INTO admin_sessions (
         id, user_id, token_digest, remember_me, device_label, browser_label, os_label,
         ip_hash, auth_method, mfa_verified_at, last_reauth_at, last_active_at, expires_at,
         revoked_at, revoked_reason, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?)`,
      [
        sessionId,
        params.userId,
        tokenDigest,
        params.rememberMe ? 1 : 0,
        params.deviceLabel.slice(0, 100),
        params.browserLabel.slice(0, 60),
        params.osLabel.slice(0, 60),
        params.ipHash,
        params.authMethod || 'native_password',
        params.mfaVerified ? nowIso : null,
        nowIso,
        nowIso,
        expiresAt,
        nowIso,
      ]
    );

    return { rawToken, sessionId, maxAgeSeconds, expiresAt };
  }

  async resolveActiveSession(rawToken: string | null): Promise<ActiveSessionLookup | null> {
    if (!rawToken || rawToken.length < 20) return null;
    const tokenDigest = await sha256Hex(rawToken);
    const row = await this.db.first<Record<string, unknown>>(
      `SELECT * FROM admin_sessions WHERE token_digest = ? AND revoked_at IS NULL`,
      [tokenDigest]
    );
    if (!row) return null;

    const nowMs = Date.now();
    const expiresMs = Date.parse(String(row.expires_at));
    if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) {
      await this.revokeSessionById(String(row.id), 'expired');
      return null;
    }

    const rememberMe = Number(row.remember_me || 0) === 1;
    const inactivityLimitMs = (rememberMe ? SESSION_INACTIVITY_REMEMBER_SEC : SESSION_INACTIVITY_NORMAL_SEC) * 1000;
    const lastActiveMs = Date.parse(String(row.last_active_at));
    if (Number.isFinite(lastActiveMs) && nowMs - lastActiveMs > inactivityLimitMs) {
      await this.revokeSessionById(String(row.id), 'inactivity_timeout');
      return null;
    }

    // Update last_active_at at most once every 5 minutes to stay gentle on D1 writes
    if (!Number.isFinite(lastActiveMs) || nowMs - lastActiveMs > 5 * 60_000) {
      await this.db.run(`UPDATE admin_sessions SET last_active_at = ? WHERE id = ?`, [
        new Date(nowMs).toISOString(),
        String(row.id),
      ]);
    }

    return {
      sessionId: String(row.id),
      userId: String(row.user_id),
      rememberMe,
      deviceLabel: String(row.device_label || 'Unknown device'),
      browserLabel: String(row.browser_label || 'Browser'),
      osLabel: String(row.os_label || 'Unknown OS'),
      authMethod: String(row.auth_method || 'native_password'),
      mfaVerifiedAt: row.mfa_verified_at ? String(row.mfa_verified_at) : null,
      lastReauthAt: row.last_reauth_at ? String(row.last_reauth_at) : null,
      lastActiveAt: String(row.last_active_at),
      expiresAt: String(row.expires_at),
      createdAt: String(row.created_at),
    };
  }

  async markSessionReauthenticated(sessionId: string): Promise<void> {
    const now = new Date().toISOString();
    await this.db.run(`UPDATE admin_sessions SET last_reauth_at = ?, last_active_at = ? WHERE id = ?`, [
      now,
      now,
      sessionId,
    ]);
  }

  async listActiveSessions(userId: string, currentSessionId?: string | null): Promise<AdminSessionView[]> {
    const nowIso = new Date().toISOString();
    const rows = await this.db.all<Record<string, unknown>>(
      `SELECT id, remember_me, device_label, browser_label, os_label, auth_method,
              mfa_verified_at, last_reauth_at, last_active_at, expires_at, created_at
       FROM admin_sessions
       WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?
       ORDER BY last_active_at DESC`,
      [userId, nowIso]
    );
    return rows.map((r) => ({
      id: String(r.id),
      rememberMe: Number(r.remember_me || 0) === 1,
      deviceLabel: String(r.device_label || 'Unknown device'),
      browserLabel: String(r.browser_label || 'Browser'),
      osLabel: String(r.os_label || 'Unknown OS'),
      authMethod: String(r.auth_method || 'native_password'),
      mfaVerifiedAt: r.mfa_verified_at ? String(r.mfa_verified_at) : null,
      lastReauthAt: r.last_reauth_at ? String(r.last_reauth_at) : null,
      lastActiveAt: String(r.last_active_at),
      expiresAt: String(r.expires_at),
      createdAt: String(r.created_at),
      isCurrent: Boolean(currentSessionId && String(r.id) === currentSessionId),
    }));
  }

  async revokeSessionById(sessionId: string, reason = 'manual_revoke', userId?: string): Promise<boolean> {
    const now = new Date().toISOString();
    const res = userId
      ? await this.db.run(
          `UPDATE admin_sessions SET revoked_at = ?, revoked_reason = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL`,
          [now, reason, sessionId, userId]
        )
      : await this.db.run(
          `UPDATE admin_sessions SET revoked_at = ?, revoked_reason = ? WHERE id = ? AND revoked_at IS NULL`,
          [now, reason, sessionId]
        );
    return (res.changes ?? 0) > 0;
  }

  async revokeAllSessionsForUser(
    userId: string,
    reason = 'logout_everywhere',
    exceptSessionId?: string | null
  ): Promise<number> {
    const now = new Date().toISOString();
    const res = exceptSessionId
      ? await this.db.run(
          `UPDATE admin_sessions SET revoked_at = ?, revoked_reason = ?
           WHERE user_id = ? AND id != ? AND revoked_at IS NULL`,
          [now, reason, userId, exceptSessionId]
        )
      : await this.db.run(
          `UPDATE admin_sessions SET revoked_at = ?, revoked_reason = ?
           WHERE user_id = ? AND revoked_at IS NULL`,
          [now, reason, userId]
        );
    return Number(res.changes ?? 0);
  }

  // ===== Password Reset Tokens (15-min, single-use, invalidated on reissue, never consumed on GET) =====

  async issuePasswordResetToken(userId: string, ipHash: string): Promise<{ rawToken: string; expiresAt: string }> {
    const now = new Date();
    const nowIso = now.toISOString();
    // Invalidate any previously issued unused tokens for this owner
    await this.db.run(
      `UPDATE password_reset_tokens SET invalidated_at = ?
       WHERE user_id = ? AND used_at IS NULL AND invalidated_at IS NULL`,
      [nowIso, userId]
    );
    const rawToken = generateOpaqueToken(32);
    const tokenDigest = await sha256Hex(rawToken);
    const expiresAt = new Date(now.getTime() + RESET_TOKEN_TTL_SEC * 1000).toISOString();
    await this.db.run(
      `INSERT INTO password_reset_tokens (
         id, user_id, token_digest, requested_ip_hash, expires_at, used_at, invalidated_at, created_at
       ) VALUES (?, ?, ?, ?, ?, NULL, NULL, ?)`,
      [`prt-${Date.now()}-${generateOpaqueToken(6)}`, userId, tokenDigest, ipHash, expiresAt, nowIso]
    );
    return { rawToken, expiresAt };
  }

  async inspectResetToken(rawToken: string): Promise<{
    valid: boolean;
    reason?: 'missing' | 'invalid' | 'expired' | 'used' | 'superseded';
    userId?: string;
    tokenId?: string;
  }> {
    if (!rawToken || rawToken.trim().length < 20) return { valid: false, reason: 'missing' };
    const tokenDigest = await sha256Hex(rawToken.trim());
    const row = await this.db.first<Record<string, unknown>>(
      `SELECT id, user_id, expires_at, used_at, invalidated_at FROM password_reset_tokens WHERE token_digest = ?`,
      [tokenDigest]
    );
    if (!row) return { valid: false, reason: 'invalid' };
    if (row.used_at) return { valid: false, reason: 'used' };
    if (row.invalidated_at) return { valid: false, reason: 'superseded' };
    if (Date.parse(String(row.expires_at)) <= Date.now()) return { valid: false, reason: 'expired' };
    return { valid: true, userId: String(row.user_id), tokenId: String(row.id) };
  }

  async consumeResetTokenAtomically(rawToken: string): Promise<{ ok: true; userId: string } | { ok: false; reason: string }> {
    const tokenDigest = await sha256Hex(rawToken.trim());
    const nowIso = new Date().toISOString();
    const inspected = await this.inspectResetToken(rawToken);
    if (!inspected.valid || !inspected.tokenId || !inspected.userId) {
      return { ok: false, reason: inspected.reason || 'invalid' };
    }
    const res = await this.db.run(
      `UPDATE password_reset_tokens SET used_at = ?
       WHERE token_digest = ? AND used_at IS NULL AND invalidated_at IS NULL AND expires_at > ?`,
      [nowIso, tokenDigest, nowIso]
    );
    if ((res.changes ?? 0) !== 1) {
      return { ok: false, reason: 'used_or_expired' };
    }
    // Invalidate any remaining tokens for safety
    await this.db.run(
      `UPDATE password_reset_tokens SET invalidated_at = ?
       WHERE user_id = ? AND used_at IS NULL AND invalidated_at IS NULL`,
      [nowIso, inspected.userId]
    );
    return { ok: true, userId: inspected.userId };
  }

  // ===== Security Events (NEVER record passwords, tokens, MFA secrets, or recovery codes) =====

  async recordSecurityEvent(params: {
    userId?: string | null;
    eventType: string;
    outcome: 'success' | 'failure' | 'blocked' | 'info';
    actorEmail?: string;
    deviceLabel?: string;
    ipHash?: string;
    detail?: string;
  }): Promise<void> {
    try {
      await this.db.run(
        `INSERT INTO auth_security_events (
           id, user_id, event_type, outcome, actor_email, device_label, ip_hash, detail, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          `ase-${Date.now()}-${generateOpaqueToken(5)}`,
          params.userId ?? null,
          params.eventType.slice(0, 60),
          params.outcome,
          (params.actorEmail || '').slice(0, 120),
          (params.deviceLabel || '').slice(0, 100),
          (params.ipHash || '').slice(0, 32),
          (params.detail || '').slice(0, 240),
          new Date().toISOString(),
        ]
      );
    } catch {
      // Never break primary flow on audit logging failure
    }
  }

  async listSecurityEvents(limit = 50): Promise<AuthSecurityEventRecord[]> {
    const safeLimit = Math.min(200, Math.max(1, limit));
    const rows = await this.db.all<Record<string, unknown>>(
      `SELECT id, event_type, outcome, actor_email, device_label, detail, created_at
       FROM auth_security_events
       ORDER BY created_at DESC
       LIMIT ?`,
      [safeLimit]
    );
    return rows.map((r) => ({
      id: String(r.id),
      eventType: String(r.event_type),
      outcome: (String(r.outcome || 'info') as AuthSecurityEventRecord['outcome']),
      actorEmail: String(r.actor_email || ''),
      deviceLabel: String(r.device_label || ''),
      detail: String(r.detail || ''),
      createdAt: String(r.created_at),
    }));
  }

  // ===== Rate Limiting & Progressive Delay (no permanent lockout!) =====

  async checkRateLimitBucket(params: {
    key: string;
    maxRequests: number;
    windowSeconds: number;
  }): Promise<{ allowed: boolean; retryAfterSeconds: number; failedAttempts: number }> {
    const nowMs = Date.now();
    const row = await this.db.first<Record<string, unknown>>(
      `SELECT * FROM auth_rate_limits WHERE rate_key = ?`,
      [params.key]
    );
    if (!row) {
      await this.db.run(
        `INSERT OR REPLACE INTO auth_rate_limits (rate_key, count, failed_attempts, window_started_at, blocked_until, updated_at)
         VALUES (?, 1, 0, ?, NULL, ?)`,
        [params.key, new Date(nowMs).toISOString(), new Date(nowMs).toISOString()]
      );
      return { allowed: true, retryAfterSeconds: 0, failedAttempts: 0 };
    }

    const blockedUntilMs = row.blocked_until ? Date.parse(String(row.blocked_until)) : 0;
    if (blockedUntilMs > nowMs) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((blockedUntilMs - nowMs) / 1000)),
        failedAttempts: Number(row.failed_attempts || 0),
      };
    }

    const windowStartMs = Date.parse(String(row.window_started_at));
    const windowExpired = !Number.isFinite(windowStartMs) || nowMs - windowStartMs >= params.windowSeconds * 1000;
    if (windowExpired) {
      await this.db.run(
        `UPDATE auth_rate_limits SET count = 1, window_started_at = ?, blocked_until = NULL, updated_at = ?
         WHERE rate_key = ?`,
        [new Date(nowMs).toISOString(), new Date(nowMs).toISOString(), params.key]
      );
      return { allowed: true, retryAfterSeconds: 0, failedAttempts: Number(row.failed_attempts || 0) };
    }

    const nextCount = Number(row.count || 0) + 1;
    if (nextCount > params.maxRequests) {
      const retrySec = Math.max(1, Math.ceil((windowStartMs + params.windowSeconds * 1000 - nowMs) / 1000));
      return { allowed: false, retryAfterSeconds: retrySec, failedAttempts: Number(row.failed_attempts || 0) };
    }

    await this.db.run(
      `UPDATE auth_rate_limits SET count = ?, updated_at = ? WHERE rate_key = ?`,
      [nextCount, new Date(nowMs).toISOString(), params.key]
    );
    return { allowed: true, retryAfterSeconds: 0, failedAttempts: Number(row.failed_attempts || 0) };
  }

  async recordFailedAuthAttempt(key: string): Promise<{ failedAttempts: number; cooldownSeconds: number }> {
    const nowMs = Date.now();
    const row = await this.db.first<Record<string, unknown>>(
      `SELECT failed_attempts FROM auth_rate_limits WHERE rate_key = ?`,
      [key]
    );
    const nextFailed = Number(row?.failed_attempts || 0) + 1;
    // Progressive temporary delay (capped at 15 min — NEVER permanently locks out the sole owner!)
    let cooldownSeconds = 0;
    if (nextFailed >= 10) cooldownSeconds = 900; // 15 min
    else if (nextFailed >= 7) cooldownSeconds = 300; // 5 min
    else if (nextFailed >= 5) cooldownSeconds = 60; // 1 min
    else if (nextFailed >= 3) cooldownSeconds = 10; // 10 sec

    const blockedUntil = cooldownSeconds > 0 ? new Date(nowMs + cooldownSeconds * 1000).toISOString() : null;
    await this.db.run(
      `INSERT INTO auth_rate_limits (rate_key, count, failed_attempts, window_started_at, blocked_until, updated_at)
       VALUES (?, 1, ?, ?, ?, ?)
       ON CONFLICT(rate_key) DO UPDATE SET failed_attempts = ?, blocked_until = ?, updated_at = ?`,
      [
        key,
        nextFailed,
        new Date(nowMs).toISOString(),
        blockedUntil,
        new Date(nowMs).toISOString(),
        nextFailed,
        blockedUntil,
        new Date(nowMs).toISOString(),
      ]
    );
    return { failedAttempts: nextFailed, cooldownSeconds };
  }

  async clearFailedAuthAttempts(key: string): Promise<void> {
    await this.db.run(
      `UPDATE auth_rate_limits SET failed_attempts = 0, blocked_until = NULL, updated_at = ? WHERE rate_key = ?`,
      [new Date().toISOString(), key]
    );
  }

  // ===== Admin Login Appearance (strictly allowlisted public fields) =====

  async getLoginAppearance(): Promise<{ appearance: AdminLoginAppearance; updatedAt: string; updatedBy: string }> {
    const row = await this.db.first<Record<string, unknown>>(
      `SELECT config_json, updated_by, updated_at FROM admin_login_appearance WHERE id = 'default'`
    );
    if (!row) {
      return {
        appearance: { ...DEFAULT_ADMIN_LOGIN_APPEARANCE },
        updatedAt: '',
        updatedBy: 'default',
      };
    }
    try {
      const parsed = JSON.parse(String(row.config_json || '{}'));
      return {
        appearance: sanitizeAdminLoginAppearance(parsed),
        updatedAt: String(row.updated_at || ''),
        updatedBy: String(row.updated_by || 'owner'),
      };
    } catch {
      return {
        appearance: { ...DEFAULT_ADMIN_LOGIN_APPEARANCE },
        updatedAt: String(row.updated_at || ''),
        updatedBy: String(row.updated_by || 'owner'),
      };
    }
  }

  async saveLoginAppearance(input: unknown, actorEmail: string): Promise<AdminLoginAppearance> {
    const clean = sanitizeAdminLoginAppearance(input);
    const now = new Date().toISOString();
    await this.db.run(
      `INSERT INTO admin_login_appearance (id, config_json, updated_by, updated_at)
       VALUES ('default', ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET config_json = ?, updated_by = ?, updated_at = ?`,
      [JSON.stringify(clean), actorEmail, now, JSON.stringify(clean), actorEmail, now]
    );
    return clean;
  }

  async resetLoginAppearance(actorEmail: string): Promise<AdminLoginAppearance> {
    return this.saveLoginAppearance(DEFAULT_ADMIN_LOGIN_APPEARANCE, actorEmail);
  }

  async cleanupExpiredAuthRecords(nowIso = new Date().toISOString()): Promise<{
    challengesDeleted: number;
    sessionsDeleted: number;
    resetTokensDeleted: number;
  }> {
    const nowMs = Date.parse(nowIso);
    const retentionCutoff = new Date((Number.isFinite(nowMs) ? nowMs : Date.now()) - 7 * 86400 * 1000).toISOString();

    const ch = await this.db.run(
      `DELETE FROM admin_mfa_challenges WHERE expires_at <= ? OR (consumed_at IS NOT NULL AND consumed_at <= ?)`,
      [retentionCutoff, retentionCutoff]
    );
    const sess = await this.db.run(
      `DELETE FROM admin_sessions WHERE expires_at <= ? OR (revoked_at IS NOT NULL AND revoked_at <= ?)`,
      [retentionCutoff, retentionCutoff]
    );
    const prt = await this.db.run(
      `DELETE FROM password_reset_tokens WHERE expires_at <= ? OR (used_at IS NOT NULL AND used_at <= ?) OR (invalidated_at IS NOT NULL AND invalidated_at <= ?)`,
      [retentionCutoff, retentionCutoff, retentionCutoff]
    );
    return {
      challengesDeleted: Number(ch.changes ?? 0),
      sessionsDeleted: Number(sess.changes ?? 0),
      resetTokensDeleted: Number(prt.changes ?? 0),
    };
  }
}
