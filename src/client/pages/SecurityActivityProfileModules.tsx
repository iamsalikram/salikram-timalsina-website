import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Image as ImageIcon,
  Lock,
  Save,
  Shield,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { SALIKRAM_ASSET_URLS } from '../../shared/salikramTemplateAssets';
import type { AuditLogRecord, UserProfileRecord } from '../../shared/types';
import type { createAdminClient } from '../api';
import { MediaPickerModal } from '../components/admin/MediaPickerModal';
import {
  CMS_BTN_PRIMARY,
  CMS_BTN_SECONDARY,
  CMS_INPUT_CLS,
  CMS_TEXTAREA_CLS,
  CmsCard,
  CmsFilterBar,
  CmsPageHeader,
  CmsToastBanner,
  StatusText,
} from '../components/admin/CmsUi';

type AdminClient = ReturnType<typeof createAdminClient>;

export function SecurityModule({ client }: { client: AdminClient }) {
  const [summary, setSummary] = useState<{
    runtime: string;
    cfAccessConfigured: boolean;
    cfAccessTeamDomain: string;
    turnstileConfigured: boolean;
    emailConfigured: boolean;
    r2Configured: boolean;
    activeUsers: number;
    totalUsers: number;
    recentSecurityEvents: AuditLogRecord[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    client
      .fetchSecuritySummary()
      .then(setSummary)
      .catch((e) => setErr((e as Error).message))
      .finally(() => setLoading(false));
  }, [client]);

  return (
    <div className="space-y-4">
      <CmsPageHeader
        title="Security Centre"
        subtitle="Cloudflare Access zero-trust posture, Turnstile bot protection, RBAC administrators, and security events."
      />

      {err && <CmsToastBanner msg={{ type: 'err', text: err }} onClose={() => setErr(null)} />}

      {loading || !summary ? (
        <div className="p-8 text-center text-xs text-slate-500">Loading security diagnostics...</div>
      ) : (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="p-4 rounded-xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661]">
              <div className="text-xs text-[#667085] dark:text-slate-400">Cloudflare Access</div>
              <div className="text-base font-bold mt-1 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#027A48]" />
                <span>{summary.cfAccessConfigured ? 'Active & Enforced' : 'Pending Audience Tag'}</span>
              </div>
              <div className="text-[11px] font-mono text-[#667085] mt-1 truncate">
                {summary.cfAccessTeamDomain || 'iamsalikram.cloudflareaccess.com'}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661]">
              <div className="text-xs text-[#667085] dark:text-slate-400">Turnstile Protection</div>
              <div className="text-base font-bold mt-1">
                {summary.turnstileConfigured ? 'Active' : 'Not Configured'}
              </div>
              <div className="text-[11px] text-[#667085] mt-1">Public forms & comments defense</div>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661]">
              <div className="text-xs text-[#667085] dark:text-slate-400">Active Admin Accounts</div>
              <div className="text-base font-bold mt-1 tabular-nums">
                {summary.activeUsers} / {summary.totalUsers}
              </div>
              <div className="text-[11px] text-[#667085] mt-1">Role-Based Access Control</div>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661]">
              <div className="text-xs text-[#667085] dark:text-slate-400">R2 Media & Email Secrets</div>
              <div className="text-base font-bold mt-1">
                R2: {summary.r2Configured ? 'Bound' : 'Local Fallback'} · SMTP: {summary.emailConfigured ? 'Active' : 'Not Configured'}
              </div>
              <div className="text-[11px] text-[#667085] mt-1">Runtime: {summary.runtime}</div>
            </div>
          </div>

          <CmsCard title="Recent Security & Authorization Events" noPadding>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAFC] dark:bg-[#03152D] border-b border-[#E4E7EC] dark:border-[#123661]">
                  <tr>
                    <th className="py-2.5 px-4">Actor</th>
                    <th className="py-2.5 px-3">Action</th>
                    <th className="py-2.5 px-3">Summary</th>
                    <th className="py-2.5 px-4">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC] dark:divide-[#123661]">
                  {summary.recentSecurityEvents.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 px-4 text-center text-slate-500">
                        No recent security or configuration audit entries recorded.
                      </td>
                    </tr>
                  ) : (
                    summary.recentSecurityEvents.map((ev) => (
                      <tr key={ev.id}>
                        <td className="py-2.5 px-4 font-semibold">{ev.actorName} ({ev.actorEmail})</td>
                        <td className="py-2.5 px-3 font-mono text-[11px]">{ev.action}</td>
                        <td className="py-2.5 px-3">{ev.summary}</td>
                        <td className="py-2.5 px-4 text-[11px] text-[#667085]">{new Date(ev.createdAt).toLocaleString()}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CmsCard>
        </div>
      )}
    </div>
  );
}

export function ActivityLogsModule({ client }: { client: AdminClient }) {
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [search, setSearch] = useState('');
  const [entityFilter, setEntityFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    client
      .listAudit()
      .then(setLogs)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [client]);

  const entityTypes = useMemo(
    () => ['all', ...Array.from(new Set(logs.map((l) => l.entityType).filter(Boolean)))],
    [logs]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (entityFilter !== 'all' && l.entityType !== entityFilter) return false;
      if (q && !`${l.actorName} ${l.actorEmail} ${l.action} ${l.summary} ${l.entityType}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [logs, search, entityFilter]);

  const exportCsv = () => {
    const rows = [
      ['Timestamp', 'Actor', 'Email', 'Action', 'Entity', 'Summary'],
      ...filtered.map((l) => [l.createdAt, l.actorName, l.actorEmail, l.action, l.entityType, l.summary]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v || '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cms-activity-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <CmsPageHeader
        title="Activity & Audit Logs"
        subtitle="Chronological history of all publishing, revision restores, maintenance toggles, and configuration changes."
        actions={
          <button type="button" onClick={exportCsv} className={CMS_BTN_PRIMARY}>
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        }
      />

      <CmsCard noPadding>
        <div className="p-4 border-b border-[#E4E7EC] dark:border-[#123661]">
          <CmsFilterBar search={search} onSearchChange={setSearch} searchPlaceholder="Filter logs by actor, action, or entity...">
            <select
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
              className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-[#163B66] bg-white dark:bg-[#03152D] text-xs"
            >
              {entityTypes.map((t) => (
                <option key={t} value={t}>
                  Entity: {t}
                </option>
              ))}
            </select>
          </CmsFilterBar>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FAFC] dark:bg-[#03152D] border-b border-[#E4E7EC] dark:border-[#123661] text-[11px] uppercase text-[#667085]">
              <tr>
                <th className="py-2.5 px-4">Administrator</th>
                <th className="py-2.5 px-3">Action</th>
                <th className="py-2.5 px-3">Entity</th>
                <th className="py-2.5 px-3">Summary</th>
                <th className="py-2.5 px-4">Recorded</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC] dark:divide-[#123661]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">Loading audit logs...</td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">No matching activity log entries.</td>
                </tr>
              ) : (
                filtered.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2.5 px-4 font-semibold">{l.actorName}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[#155EEF]">{l.action}</td>
                    <td className="py-2.5 px-3 capitalize">{l.entityType}</td>
                    <td className="py-2.5 px-3">{l.summary}</td>
                    <td className="py-2.5 px-4 text-[11px] text-[#667085] whitespace-nowrap">
                      {new Date(l.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </CmsCard>
    </div>
  );
}

export function ProfileModule({ client }: { client: AdminClient }) {
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);

  useEffect(() => {
    client
      .fetchAdminProfile()
      .then(setProfile)
      .catch((e) => setToast({ type: 'err', text: (e as Error).message }))
      .finally(() => setLoading(false));
  }, [client]);

  if (loading || !profile) {
    return <div className="p-8 text-center text-xs text-slate-500">Loading My Profile...</div>;
  }

  return (
    <div className="space-y-4">
      <CmsPageHeader
        title="My Profile & Author Identity"
        subtitle="Manage your editorial byline, author bio box, avatar portrait, and signature displayed on published articles."
        actions={
          <button
            type="button"
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              try {
                await client.saveAdminProfile({
                  name: profile.name,
                  bio: profile.bio,
                  avatarUrl: profile.avatarUrl,
                  signature: profile.signature,
                  roleTitle: profile.roleTitle,
                });
                setToast({ type: 'ok', text: 'Profile and author identity saved.' });
              } catch (e) {
                setToast({ type: 'err', text: (e as Error).message });
              } finally {
                setSaving(false);
              }
            }}
            className={CMS_BTN_PRIMARY}
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Profile</span>
          </button>
        }
      />

      {toast && <CmsToastBanner msg={toast} onClose={() => setToast(null)} />}

      <div className="grid lg:grid-cols-[320px_minmax(0,1fr)] gap-4 items-start">
        <CmsCard title="Account Identity">
          <div className="flex flex-col items-center text-center space-y-3">
            <img
              src={profile.avatarUrl || SALIKRAM_ASSET_URLS.branding.authorAvatar}
              alt={profile.name}
              className="w-24 h-24 rounded-full object-cover border-2 border-[#155EEF]/30"
              referrerPolicy="no-referrer"
            />
            <div>
              <div className="font-display font-bold text-base text-[#101828] dark:text-white">{profile.name}</div>
              <div className="text-xs text-[#667085]">{profile.email}</div>
              <div className="mt-1">
                <StatusText status={profile.role} />
              </div>
            </div>
            <button type="button" onClick={() => setAvatarPickerOpen(true)} className={CMS_BTN_SECONDARY}>
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Change Avatar Photo</span>
            </button>
          </div>
        </CmsCard>

        <CmsCard title="Public Editorial Byline & Bio">
          <div className="space-y-3 text-xs">
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Display Name</label>
                <input
                  type="text"
                  value={profile.name}
                  onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                  className={CMS_INPUT_CLS}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Editorial Title / Role</label>
                <input
                  type="text"
                  value={profile.roleTitle || ''}
                  onChange={(e) => setProfile({ ...profile, roleTitle: e.target.value })}
                  placeholder="Writer, Creator & Explorer"
                  className={CMS_INPUT_CLS}
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold mb-1">Author Bio (displayed at bottom of articles)</label>
              <textarea
                rows={4}
                value={profile.bio || ''}
                onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
                placeholder="Write a concise editorial bio shown in the Author Box on published articles..."
                className={CMS_TEXTAREA_CLS}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Author Signature Line</label>
              <input
                type="text"
                value={profile.signature || ''}
                onChange={(e) => setProfile({ ...profile, signature: e.target.value })}
                placeholder="— Salikram Timalsina"
                className={CMS_INPUT_CLS}
              />
            </div>
          </div>
        </CmsCard>
      </div>

      <MediaPickerModal
        open={avatarPickerOpen}
        title="Select Author Avatar Image"
        folder="branding"
        client={client}
        onClose={() => setAvatarPickerOpen(false)}
        onSelect={(asset) => setProfile({ ...profile, avatarUrl: asset.url })}
      />
    </div>
  );
}
