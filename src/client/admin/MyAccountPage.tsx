import React, { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Laptop,
  LogOut,
  Shield,
  ShieldCheck,
  Smartphone,
  User,
} from 'lucide-react';
import { evaluatePasswordStrength } from '../../shared/adminAuth';
import { createAdminClient } from '../api';
import { PasswordStrengthMeter } from './AdminAuthPages';
import { VisualImageField } from './VisualImageField';
import {
  CMS_BTN_PRIMARY,
  CMS_BTN_SECONDARY,
  CMS_INPUT_CLS,
  CMS_LABEL_CLS,
  CmsCard,
  CmsPageHeader,
} from '../components/admin/CmsUi';

type AccountTab = 'profile' | 'security' | 'sessions' | 'history';

interface AccountData {
  profile: {
    id: string;
    name: string;
    email: string;
    role: string;
    professionalTitle: string;
    avatarUrl: string;
    preferredLanguage: 'en' | 'ne';
  };
  security: {
    authMode: string;
    authMethod: string;
    passwordSet: boolean;
    passwordChangedAt: string | null;
    initialSetupCompleted: boolean;
    initialSetupEligible: boolean;
    mfaEnabled: boolean;
    mfaEnrolledAt: string | null;
    recoveryCodesRemaining: number;
    recentAuthFresh: boolean;
    mfaEncryptionConfigured: boolean;
  };
  sessions: Array<{
    id: string;
    rememberMe: boolean;
    deviceLabel: string;
    browserLabel: string;
    osLabel: string;
    authMethod: string;
    lastActiveAt: string;
    expiresAt: string;
    createdAt: string;
    isCurrent: boolean;
  }>;
  events: Array<{
    id: string;
    eventType: string;
    outcome: 'success' | 'failure' | 'blocked' | 'info';
    actorEmail: string;
    deviceLabel: string;
    detail: string;
    createdAt: string;
  }>;
}

function formatTs(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function MyAccountPage({
  activeTab: propTab,
  onTabChange,
  previewDemo,
  onSignedOutAll,
}: {
  activeTab?: string;
  onTabChange?: (tab: string) => void;
  previewDemo?: boolean;
  onSignedOutAll?: () => void;
}) {
  const initialTab: AccountTab =
    propTab === 'security' || propTab === 'sessions' || propTab === 'history' ? propTab : 'profile';
  const [tab, setTab] = useState<AccountTab>(initialTab);
  const [data, setData] = useState<AccountData | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Profile form
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [prefLang, setPrefLang] = useState<'en' | 'ne'>('en');
  const [savingProfile, setSavingProfile] = useState(false);

  // Initial password setup
  const [initPw, setInitPw] = useState('');
  const [initPwConfirm, setInitPwConfirm] = useState('');
  const [showInitPw, setShowInitPw] = useState(false);
  const [initBusy, setInitBusy] = useState(false);

  // Change password
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [newPwConfirm, setNewPwConfirm] = useState('');
  const [showChgPw, setShowChgPw] = useState(false);
  const [chgBusy, setChgBusy] = useState(false);

  // MFA Enrollment / Management
  const [mfaReauthPw, setMfaReauthPw] = useState('');
  const [mfaPendingSecret, setMfaPendingSecret] = useState<string | null>(null);
  const [mfaQrDataUrl, setMfaQrDataUrl] = useState<string | null>(null);
  const [mfaVerifyCode, setMfaVerifyCode] = useState('');
  const [mfaRecoveryCodes, setMfaRecoveryCodes] = useState<string[] | null>(null);
  const [mfaDisablePw, setMfaDisablePw] = useState('');
  const [mfaDisableCode, setMfaDisableCode] = useState('');
  const [mfaBusy, setMfaBusy] = useState(false);

  useEffect(() => {
    if (propTab === 'profile' || propTab === 'security' || propTab === 'sessions' || propTab === 'history') {
      setTab(propTab);
    }
  }, [propTab]);

  const headers = useCallback((): Record<string, string> => {
    return {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      ...(previewDemo ? { 'x-preview-demo': '1' } : {}),
    };
  }, [previewDemo]);

  const loadAccount = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/account', {
        credentials: 'same-origin',
        headers: headers(),
      });
      if (!res.ok) throw new Error('Unable to load account details.');
      const json = (await res.json()) as AccountData;
      setData(json);
      setName(json.profile.name || '');
      setTitle(json.profile.professionalTitle || '');
      setAvatarUrl(json.profile.avatarUrl || '');
      setPrefLang(json.profile.preferredLanguage || 'en');
    } catch (e) {
      setStatusMsg({ kind: 'err', text: (e as Error).message });
    } finally {
      setLoading(false);
    }
  }, [headers]);

  useEffect(() => {
    loadAccount();
  }, [loadAccount]);

  const switchTab = (next: AccountTab) => {
    setTab(next);
    setStatusMsg(null);
    onTabChange?.(next);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/admin/account/profile', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: headers(),
        body: JSON.stringify({
          name: name.trim(),
          professionalTitle: title.trim(),
          avatarUrl: avatarUrl.trim(),
          preferredLanguage: prefLang,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error((err as { error?: string }).error || 'Failed to save profile.');
      }
      setStatusMsg({ kind: 'ok', text: 'Profile saved successfully.' });
      await loadAccount();
    } catch (err) {
      setStatusMsg({ kind: 'err', text: (err as Error).message });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleInitialPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    const strength = evaluatePasswordStrength(initPw);
    if (!strength.valid) return setStatusMsg({ kind: 'err', text: strength.errors[0] });
    if (initPw !== initPwConfirm) return setStatusMsg({ kind: 'err', text: 'Passwords do not match.' });
    setInitBusy(true);
    try {
      const res = await fetch('/api/admin/account/initial-password', {
        method: 'POST',
        credentials: 'same-origin',
        headers: headers(),
        body: JSON.stringify({ password: initPw, confirmPassword: initPwConfirm }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((json as { error?: string }).error || 'Unable to set initial password.');
      setInitPw('');
      setInitPwConfirm('');
      setStatusMsg({ kind: 'ok', text: (json as { message?: string }).message || 'Initial password configured.' });
      await loadAccount();
    } catch (err) {
      setStatusMsg({ kind: 'err', text: (err as Error).message });
    } finally {
      setInitBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    const strength = evaluatePasswordStrength(newPw);
    if (!strength.valid) return setStatusMsg({ kind: 'err', text: strength.errors[0] });
    if (newPw !== newPwConfirm) return setStatusMsg({ kind: 'err', text: 'New passwords do not match.' });
    setChgBusy(true);
    try {
      const res = await fetch('/api/admin/account/change-password', {
        method: 'POST',
        credentials: 'same-origin',
        headers: headers(),
        body: JSON.stringify({ currentPassword: curPw, newPassword: newPw, confirmPassword: newPwConfirm }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((json as { error?: string }).error || 'Unable to update password.');
      setCurPw('');
      setNewPw('');
      setNewPwConfirm('');
      setStatusMsg({ kind: 'ok', text: (json as { message?: string }).message || 'Password updated.' });
      await loadAccount();
    } catch (err) {
      setStatusMsg({ kind: 'err', text: (err as Error).message });
    } finally {
      setChgBusy(false);
    }
  };

  const handleStartMfaSetup = async () => {
    setMfaBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/admin/account/mfa/setup', {
        method: 'POST',
        credentials: 'same-origin',
        headers: headers(),
        body: JSON.stringify({ currentPassword: mfaReauthPw || undefined }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((json as { error?: string }).error || 'Could not start MFA enrollment.');
      const { secret, otpauthUri } = json as { secret: string; otpauthUri: string };
      setMfaPendingSecret(secret);
      const dataUrl = await QRCode.toDataURL(otpauthUri, { width: 200, margin: 1 });
      setMfaQrDataUrl(dataUrl);
      setMfaReauthPw('');
    } catch (err) {
      setStatusMsg({ kind: 'err', text: (err as Error).message });
    } finally {
      setMfaBusy(false);
    }
  };

  const handleEnableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/admin/account/mfa/enable', {
        method: 'POST',
        credentials: 'same-origin',
        headers: headers(),
        body: JSON.stringify({ code: mfaVerifyCode.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((json as { error?: string }).error || 'Invalid 6-digit code.');
      setMfaPendingSecret(null);
      setMfaQrDataUrl(null);
      setMfaVerifyCode('');
      setMfaRecoveryCodes((json as { recoveryCodes: string[] }).recoveryCodes);
      setStatusMsg({ kind: 'ok', text: 'Two-factor authentication enabled. Save your recovery codes now.' });
      await loadAccount();
    } catch (err) {
      setStatusMsg({ kind: 'err', text: (err as Error).message });
    } finally {
      setMfaBusy(false);
    }
  };

  const handleDisableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/admin/account/mfa/disable', {
        method: 'POST',
        credentials: 'same-origin',
        headers: headers(),
        body: JSON.stringify({ currentPassword: mfaDisablePw, code: mfaDisableCode.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((json as { error?: string }).error || 'Unable to disable MFA.');
      setMfaDisablePw('');
      setMfaDisableCode('');
      setStatusMsg({ kind: 'ok', text: 'Two-factor authentication disabled.' });
      await loadAccount();
    } catch (err) {
      setStatusMsg({ kind: 'err', text: (err as Error).message });
    } finally {
      setMfaBusy(false);
    }
  };

  const handleRegenerateCodes = async () => {
    setMfaBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/admin/account/mfa/recovery-codes/regenerate', {
        method: 'POST',
        credentials: 'same-origin',
        headers: headers(),
        body: JSON.stringify({ currentPassword: mfaDisablePw, code: mfaDisableCode.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((json as { error?: string }).error || 'Unable to regenerate recovery codes.');
      setMfaDisablePw('');
      setMfaDisableCode('');
      setMfaRecoveryCodes((json as { recoveryCodes: string[] }).recoveryCodes);
      setStatusMsg({ kind: 'ok', text: 'New recovery codes generated. Previous codes are now invalid.' });
      await loadAccount();
    } catch (err) {
      setStatusMsg({ kind: 'err', text: (err as Error).message });
    } finally {
      setMfaBusy(false);
    }
  };

  const handleRevokeSession = async (id: string) => {
    setStatusMsg(null);
    const res = await fetch(`/api/admin/account/sessions/${encodeURIComponent(id)}/revoke`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: headers(),
    });
    const json = await res.json().catch(() => ({}));
    if ((json as { signedOutCurrent?: boolean }).signedOutCurrent) {
      onSignedOutAll?.();
      return;
    }
    setStatusMsg({ kind: 'ok', text: 'Session revoked.' });
    await loadAccount();
  };

  const handleRevokeAll = async (includeCurrent: boolean) => {
    setStatusMsg(null);
    const res = await fetch('/api/admin/account/sessions/revoke-all', {
      method: 'POST',
      credentials: 'same-origin',
      headers: headers(),
      body: JSON.stringify({ includeCurrent }),
    });
    if (res.ok && includeCurrent) {
      onSignedOutAll?.();
      return;
    }
    setStatusMsg({ kind: 'ok', text: 'All other signed-in sessions were revoked.' });
    await loadAccount();
  };

  const tabs: Array<{ id: AccountTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'security', label: 'Security', icon: Shield },
    { id: 'sessions', label: 'Active Sessions', icon: Laptop },
    { id: 'history', label: 'Security History', icon: History },
  ];

  const currentSession = data?.sessions.find((s) => s.isCurrent);
  const otherSessions = data?.sessions.filter((s) => !s.isCurrent) || [];

  return (
    <div className="space-y-5 max-w-4xl">
      <CmsPageHeader
        title="My Account"
        subtitle="Manage your sole-owner profile, password, two-factor authentication, active devices, and security activity."
      />

      <div className="flex flex-wrap gap-1.5 border-b border-[#E4E7EC] dark:border-[#1E3552] pb-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => switchTab(t.id)}
              className={`h-9 px-3.5 rounded-lg text-[14px] font-medium inline-flex items-center gap-2 transition-colors ${
                active
                  ? 'bg-[#081B32] text-white'
                  : 'text-[#475467] dark:text-slate-300 hover:bg-[#F2F4F7] dark:hover:bg-[#102642]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {statusMsg && (
        <div
          role={statusMsg.kind === 'err' ? 'alert' : 'status'}
          className={`p-3 rounded-lg border text-[14px] flex items-center gap-2 ${
            statusMsg.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg.text}</span>
        </div>
      )}

      {loading || !data ? (
        <CmsCard>
          <p className="text-[14px] text-[#667085] py-4">Loading account settings...</p>
        </CmsCard>
      ) : tab === 'profile' ? (
        <CmsCard>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <VisualImageField
              label="Profile Photograph"
              whereUsed="Displayed inside the administration console header and account profile."
              value={avatarUrl}
              onChange={setAvatarUrl}
              recommendedDimensions="512 × 512 px"
              aspectRatio="1:1"
              api={createAdminClient({ previewDemo: Boolean(previewDemo), token: null })}
              flash={(kind, text) => setStatusMsg({ kind, text })}
            />
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className={CMS_LABEL_CLS}>Display Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={CMS_INPUT_CLS}
                  required
                />
              </div>
              <div>
                <label className={CMS_LABEL_CLS}>Professional Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Educator · Writer · Photographer"
                  className={CMS_INPUT_CLS}
                />
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className={CMS_LABEL_CLS}>Owner Email (Read-only)</label>
                <input
                  type="email"
                  value={data.profile.email}
                  readOnly
                  disabled
                  className={`${CMS_INPUT_CLS} bg-[#F2F4F7] dark:bg-[#0B203B] text-[#667085] cursor-not-allowed`}
                />
              </div>
              <div>
                <label className={CMS_LABEL_CLS}>Preferred Language</label>
                <select
                  value={prefLang}
                  onChange={(e) => setPrefLang(e.target.value === 'ne' ? 'ne' : 'en')}
                  className={CMS_INPUT_CLS}
                >
                  <option value="en">English</option>
                  <option value="ne">नेपाली (Nepali)</option>
                </select>
              </div>
            </div>
            <div className="pt-2 flex justify-end">
              <button type="submit" disabled={savingProfile} className={CMS_BTN_PRIMARY}>
                {savingProfile ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </form>
        </CmsCard>
      ) : tab === 'security' ? (
        <div className="space-y-4">
          <CmsCard>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-semibold text-[#101828] dark:text-white">
                  Authentication Mode
                </h2>
                <p className="text-[13px] text-[#475467] dark:text-slate-300 mt-0.5">
                  Server-controlled mode: <strong className="uppercase">{data.security.authMode}</strong> · Password configured:{' '}
                  <strong>{data.security.passwordSet ? 'Yes' : 'Not yet'}</strong>
                  {data.security.passwordChangedAt ? ` · Last changed ${formatTs(data.security.passwordChangedAt)}` : ''}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold px-2.5 py-1 rounded bg-[#F2F4F7] dark:bg-[#102642] text-[#081B32] dark:text-white">
                <ShieldCheck className="w-3.5 h-3.5 text-[#FF7000]" />
                Single-Owner Account
              </span>
            </div>
          </CmsCard>

          {data.security.initialSetupEligible && !data.security.passwordSet && (
            <CmsCard>
              <form onSubmit={handleInitialPassword} className="space-y-3.5">
                <div className="flex items-start gap-2.5">
                  <KeyRound className="w-5 h-5 text-[#FF7000] mt-0.5 shrink-0" />
                  <div>
                    <h2 className="text-[16px] font-semibold text-[#101828] dark:text-white">
                      Set Initial Password
                    </h2>
                    <p className="text-[13px] text-[#475467] dark:text-slate-300">
                      Your Cloudflare Access identity is verified. Establish your independent 15+ character owner password once. This setup closes permanently after saving.
                    </p>
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className={CMS_LABEL_CLS}>New password (min 15 characters)</label>
                    <div className="relative">
                      <input
                        type={showInitPw ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        value={initPw}
                        onChange={(e) => setInitPw(e.target.value)}
                        className={`${CMS_INPUT_CLS} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowInitPw((v) => !v)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[#667085]"
                        aria-label="Toggle password visibility"
                      >
                        {showInitPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className={CMS_LABEL_CLS}>Confirm password</label>
                    <input
                      type={showInitPw ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={initPwConfirm}
                      onChange={(e) => setInitPwConfirm(e.target.value)}
                      className={CMS_INPUT_CLS}
                    />
                  </div>
                </div>
                <PasswordStrengthMeter password={initPw} />
                <div className="pt-1">
                  <button type="submit" disabled={initBusy} className={CMS_BTN_PRIMARY}>
                    {initBusy ? 'Saving...' : 'Set Initial Password'}
                  </button>
                </div>
              </form>
            </CmsCard>
          )}

          {data.security.passwordSet && (
            <CmsCard>
              <form onSubmit={handleChangePassword} className="space-y-3.5">
                <h2 className="text-[16px] font-semibold text-[#101828] dark:text-white">Change Password</h2>
                <div>
                  <label className={CMS_LABEL_CLS}>Current password</label>
                  <input
                    type={showChgPw ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={curPw}
                    onChange={(e) => setCurPw(e.target.value)}
                    className={`${CMS_INPUT_CLS} max-w-md`}
                  />
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className={CMS_LABEL_CLS}>New password (min 15 characters)</label>
                    <div className="relative">
                      <input
                        type={showChgPw ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        value={newPw}
                        onChange={(e) => setNewPw(e.target.value)}
                        className={`${CMS_INPUT_CLS} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowChgPw((v) => !v)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[#667085]"
                        aria-label="Toggle password visibility"
                      >
                        {showChgPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className={CMS_LABEL_CLS}>Confirm new password</label>
                    <input
                      type={showChgPw ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={newPwConfirm}
                      onChange={(e) => setNewPwConfirm(e.target.value)}
                      className={CMS_INPUT_CLS}
                    />
                  </div>
                </div>
                <PasswordStrengthMeter password={newPw} />
                <div className="pt-1">
                  <button type="submit" disabled={chgBusy} className={CMS_BTN_PRIMARY}>
                    {chgBusy ? 'Updating...' : 'Update Password'}
                  </button>
                </div>
              </form>
            </CmsCard>
          )}

          {/* Two-Factor Authentication */}
          <CmsCard>
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Smartphone className="w-5 h-5 text-[#FF7000]" />
                  <div>
                    <h2 className="text-[16px] font-semibold text-[#101828] dark:text-white">
                      Two-Factor Authentication (Authenticator App)
                    </h2>
                    <p className="text-[13px] text-[#475467] dark:text-slate-300">
                      {data.security.mfaEnabled
                        ? `Enabled since ${formatTs(data.security.mfaEnrolledAt)} · ${data.security.recoveryCodesRemaining} unused recovery code(s)`
                        : 'Protect your owner sign-in with TOTP codes from any standard authenticator app.'}
                    </p>
                  </div>
                </div>
                <span
                  className={`text-[12px] font-semibold px-2.5 py-1 rounded ${
                    data.security.mfaEnabled
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-[#F2F4F7] text-[#475467]'
                  }`}
                >
                  {data.security.mfaEnabled ? 'Enabled' : 'Not enabled'}
                </span>
              </div>

              {mfaRecoveryCodes && (
                <div className="p-4 rounded-lg border border-amber-300 bg-amber-50 space-y-3">
                  <div className="text-[14px] font-semibold text-amber-950">
                    Save your single-use recovery codes now
                  </div>
                  <p className="text-[13px] text-amber-900">
                    These codes are shown only once. Store them in your password manager or offline safe.
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[13px] bg-white p-3 rounded border border-amber-200">
                    {mfaRecoveryCodes.map((c) => (
                      <div key={c} className="text-center font-semibold text-[#081B32] select-all">
                        {c}
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => navigator.clipboard?.writeText(mfaRecoveryCodes.join('\n'))}
                      className={CMS_BTN_SECONDARY}
                    >
                      <Copy className="w-4 h-4" />
                      <span>Copy all codes</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMfaRecoveryCodes(null)}
                      className={CMS_BTN_PRIMARY}
                    >
                      I have saved them
                    </button>
                  </div>
                </div>
              )}

              {!data.security.mfaEnabled && !mfaPendingSecret && (
                <div className="flex flex-wrap items-end gap-3 pt-1">
                  {data.security.passwordSet && !data.security.recentAuthFresh && (
                    <div className="w-full sm:w-72">
                      <label className={CMS_LABEL_CLS}>Confirm current password</label>
                      <input
                        type="password"
                        value={mfaReauthPw}
                        onChange={(e) => setMfaReauthPw(e.target.value)}
                        className={CMS_INPUT_CLS}
                      />
                    </div>
                  )}
                  <button type="button" onClick={handleStartMfaSetup} disabled={mfaBusy} className={CMS_BTN_PRIMARY}>
                    {mfaBusy ? 'Preparing...' : 'Enable Two-Factor Auth'}
                  </button>
                </div>
              )}

              {mfaPendingSecret && (
                <form onSubmit={handleEnableMfa} className="space-y-4 border-t border-[#E4E7EC] pt-4">
                  <div className="flex flex-col sm:flex-row gap-5 items-start">
                    {mfaQrDataUrl && (
                      <img
                        src={mfaQrDataUrl}
                        alt="Authenticator QR code"
                        className="w-40 h-40 rounded border border-[#D0D5DD] bg-white p-1 shrink-0"
                      />
                    )}
                    <div className="space-y-2.5 flex-1 min-w-0">
                      <p className="text-[14px] text-[#344054]">
                        1. Scan this QR code in Google Authenticator, Authy, 1Password, or Bitwarden.
                      </p>
                      <div className="p-2.5 rounded bg-[#F2F4F7] font-mono text-[13px] break-all select-all text-[#081B32]">
                        {mfaPendingSecret}
                      </div>
                      <p className="text-[13px] text-[#475467]">
                        2. Enter the 6-digit code shown in your app to finish enrollment:
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={7}
                          required
                          value={mfaVerifyCode}
                          onChange={(e) => setMfaVerifyCode(e.target.value)}
                          placeholder="000000"
                          className={`${CMS_INPUT_CLS} w-40 font-mono text-center tracking-widest`}
                        />
                        <button type="submit" disabled={mfaBusy} className={CMS_BTN_PRIMARY}>
                          {mfaBusy ? 'Verifying...' : 'Confirm & Enable'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMfaPendingSecret(null);
                            setMfaQrDataUrl(null);
                          }}
                          className={CMS_BTN_SECONDARY}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  </div>
                </form>
              )}

              {data.security.mfaEnabled && (
                <form onSubmit={handleDisableMfa} className="space-y-3 border-t border-[#E4E7EC] pt-4">
                  <div className="grid sm:grid-cols-2 gap-3 max-w-xl">
                    <div>
                      <label className={CMS_LABEL_CLS}>Current password</label>
                      <input
                        type="password"
                        value={mfaDisablePw}
                        onChange={(e) => setMfaDisablePw(e.target.value)}
                        className={CMS_INPUT_CLS}
                        required={data.security.passwordSet}
                      />
                    </div>
                    <div>
                      <label className={CMS_LABEL_CLS}>Current 6-digit code</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={mfaDisableCode}
                        onChange={(e) => setMfaDisableCode(e.target.value)}
                        placeholder="000000"
                        className={`${CMS_INPUT_CLS} font-mono`}
                        required
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleRegenerateCodes}
                      disabled={mfaBusy}
                      className={CMS_BTN_SECONDARY}
                    >
                      Regenerate Recovery Codes
                    </button>
                    <button
                      type="submit"
                      disabled={mfaBusy}
                      className="h-9 px-3.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-[13px] font-medium"
                    >
                      Disable Two-Factor Auth
                    </button>
                  </div>
                </form>
              )}
            </div>
          </CmsCard>
        </div>
      ) : tab === 'sessions' ? (
        <div className="space-y-4">
          <CmsCard>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-semibold text-[#101828] dark:text-white">Active Sessions</h2>
                <p className="text-[13px] text-[#475467] dark:text-slate-300">
                  Manage signed-in browsers and devices for your owner account.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {otherSessions.length > 0 && (
                  <button type="button" onClick={() => handleRevokeAll(false)} className={CMS_BTN_SECONDARY}>
                    Sign out other devices
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleRevokeAll(true)}
                  className="h-9 px-3.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-[13px] font-medium inline-flex items-center gap-1.5"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Logout everywhere</span>
                </button>
              </div>
            </div>
          </CmsCard>

          {currentSession && (
            <CmsCard>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[15px] text-[#101828] dark:text-white">
                      {currentSession.deviceLabel}
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Current session
                    </span>
                  </div>
                  <div className="text-[13px] text-[#475467] dark:text-slate-300">
                    Last active: {formatTs(currentSession.lastActiveAt)} · Expires: {formatTs(currentSession.expiresAt)}
                  </div>
                </div>
              </div>
            </CmsCard>
          )}

          {otherSessions.length === 0 ? (
            <CmsCard>
              <p className="text-[14px] text-[#667085]">
                {currentSession
                  ? 'No other active native sessions.'
                  : 'You are currently viewing via Cloudflare Access or preview mode with no active native sessions.'}
              </p>
            </CmsCard>
          ) : (
            <div className="space-y-2.5">
              {otherSessions.map((s) => (
                <CmsCard key={s.id}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="font-medium text-[15px] text-[#101828] dark:text-white">{s.deviceLabel}</div>
                      <div className="text-[13px] text-[#475467] dark:text-slate-300">
                        Last active: {formatTs(s.lastActiveAt)} · Expires: {formatTs(s.expiresAt)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRevokeSession(s.id)}
                      className={CMS_BTN_SECONDARY}
                    >
                      Revoke
                    </button>
                  </div>
                </CmsCard>
              ))}
            </div>
          )}
        </div>
      ) : (
        <CmsCard>
          <div className="space-y-3">
            <h2 className="text-[16px] font-semibold text-[#101828] dark:text-white">Security History</h2>
            {data.events.length === 0 ? (
              <p className="text-[14px] text-[#667085]">No authentication security events recorded yet.</p>
            ) : (
              <div className="divide-y divide-[#EAECF0] dark:divide-[#1E3552]">
                {data.events.map((ev) => (
                  <div key={ev.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-[14px] text-[#101828] dark:text-white">
                          {ev.eventType.replace(/[._]/g, ' ')}
                        </span>
                        <span
                          className={`text-[11px] font-semibold uppercase px-1.5 py-0.5 rounded ${
                            ev.outcome === 'success'
                              ? 'bg-emerald-50 text-emerald-700'
                              : ev.outcome === 'failure' || ev.outcome === 'blocked'
                                ? 'bg-red-50 text-red-700'
                                : 'bg-[#F2F4F7] text-[#475467]'
                          }`}
                        >
                          {ev.outcome}
                        </span>
                      </div>
                      <div className="text-[13px] text-[#475467] dark:text-slate-300">
                        {ev.detail} {ev.deviceLabel ? `· ${ev.deviceLabel}` : ''}
                      </div>
                    </div>
                    <div className="text-[12px] text-[#667085] shrink-0">{formatTs(ev.createdAt)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CmsCard>
      )}
    </div>
  );
}
