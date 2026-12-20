import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  Image as ImageIcon,
  Layers,
  Megaphone,
  Pause,
  Play,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import type {
  AdCampaignRecord,
  AdItemRecord,
  AdPlacementConfig,
  AdPlacementPageGroup,
  AdSlotRecord,
  AdvertisementSettings,
} from '../../shared/types';
import { buildAdsTxt, getDefaultAdvertisementSettings } from '../../shared/adsLogic';
import type { createAdminClient } from '../api';
import { MediaPickerModal } from '../components/admin/MediaPickerModal';
import {
  CMS_BTN_DANGER,
  CMS_BTN_PRIMARY,
  CMS_BTN_SECONDARY,
  CMS_INPUT_CLS,
  CMS_TEXTAREA_CLS,
  CmsCard,
  CmsDrawer,
  CmsEmptyState,
  CmsPageHeader,
  CmsToastBanner,
  ModuleTabs,
  StatusText,
} from '../components/admin/CmsUi';

type AdminClient = ReturnType<typeof createAdminClient>;

const ADS_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'all', label: 'All Ads' },
  { id: 'active', label: 'Active Ads' },
  { id: 'paused', label: 'Paused Ads' },
  { id: 'scheduled', label: 'Scheduled Ads' },
  { id: 'expired', label: 'Expired Ads' },
  { id: 'placements', label: 'Placement Map' },
  { id: 'in-article', label: 'In-Article Ads' },
  { id: 'auto-ads', label: 'Automatic Ads' },
  { id: 'campaigns', label: 'Campaigns' },
  { id: 'adsense', label: 'AdSense & ads.txt' },
  { id: 'performance', label: 'Performance' },
  { id: 'earnings', label: 'Revenue & Sponsors' },
  { id: 'settings', label: 'Ad Settings' },
] as const;

const PAGE_GROUPS: Array<{ id: AdPlacementPageGroup; label: string }> = [
  { id: 'homepage', label: 'Homepage' },
  { id: 'articles_listing', label: 'Articles Listing (/articles)' },
  { id: 'article_detail', label: 'Individual Article (/articles/:slug)' },
  { id: 'videos', label: 'Videos (/videos)' },
  { id: 'gallery', label: 'Photo Gallery (/gallery)' },
  { id: 'documents', label: 'Documents (/documents)' },
  { id: 'search', label: 'Search Results (/search)' },
];

function createEmptyAdItem(): Partial<AdItemRecord> {
  return {
    name: '',
    advertiserName: '',
    adType: 'custom_banner',
    slotKey: 'article_manual_inline',
    placements: ['article_manual_inline'],
    imageUrl: '',
    altText: '',
    title: '',
    bodyText: '',
    ctaLabel: 'Learn More',
    linkUrl: 'https://salikramtimalsina.com.np',
    openNewTab: true,
    sponsoredRel: true,
    responsive: true,
    alignment: 'center',
    deviceTargets: ['desktop', 'tablet', 'mobile'],
    pageTargets: [],
    categoryTargets: [],
    priority: 10,
    weight: 100,
    status: 'active',
  };
}

export function AdsManagerPage({
  client,
  activeTab,
  onTabChange,
  startCreating,
  onClearTriggers,
}: {
  client: AdminClient;
  activeTab?: string;
  onTabChange?: (tab: string) => void;
  startCreating?: boolean;
  onClearTriggers?: () => void;
}) {
  const tab = ADS_TABS.some((t) => t.id === activeTab) ? (activeTab as string) : 'overview';
  const setTab = (next: string) => onTabChange?.(next);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [adsConfig, setAdsConfig] = useState<AdvertisementSettings>(() => getDefaultAdvertisementSettings());
  const [adItems, setAdItems] = useState<AdItemRecord[]>([]);
  const [adSlots, setAdSlots] = useState<AdSlotRecord[]>([]);
  const [campaigns, setCampaigns] = useState<AdCampaignRecord[]>([]);
  const [adEvents, setAdEvents] = useState<Array<{ id: string; slotKey: string; eventType: string; path: string; adId?: string; createdAt: string }>>([]);

  const [placementGroupFilter, setPlacementGroupFilter] = useState<AdPlacementPageGroup | 'all'>('all');
  const [drawerAd, setDrawerAd] = useState<Partial<AdItemRecord> | null>(null);
  const [mediaOpen, setMediaOpen] = useState(false);

  const [campaignForm, setCampaignForm] = useState<Partial<AdCampaignRecord>>({
    name: '',
    advertiser: '',
    status: 'active',
    notes: '',
    manualSponsorshipAmount: 0,
    currency: 'NPR',
    contactDetails: '',
    paymentStatus: 'pending',
    paymentDate: null,
    startDate: null,
    endDate: null,
  });

  const loadBundle = async () => {
    setLoading(true);
    try {
      const b = await client.fetchAdsBundle();
      setAdsConfig(b.adsConfig);
      setAdItems(b.adItems || []);
      setAdSlots(b.adSlots || []);
      setCampaigns(b.campaigns || []);
      setAdEvents(b.adEvents || []);
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message || 'Failed to load Advertisement Manager.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBundle().catch(() => {});
  }, []);

  useEffect(() => {
    if (startCreating) {
      setDrawerAd(createEmptyAdItem());
      onClearTriggers?.();
    }
  }, [startCreating]);

  const saveConfig = async (next: AdvertisementSettings, msg = 'Advertisement configuration saved.') => {
    setBusy(true);
    setToast(null);
    try {
      const res = await client.saveAdsConfig(next);
      setAdsConfig(res.adsConfig);
      setToast({ type: 'ok', text: msg });
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const placementsList = useMemo(
    () =>
      Object.values(adsConfig.placements || {}).filter(
        (p) => placementGroupFilter === 'all' || p.pageGroup === placementGroupFilter
      ),
    [adsConfig.placements, placementGroupFilter]
  );

  const totalEnabledPlacements = useMemo(
    () => Object.values(adsConfig.placements || {}).filter((p) => p.enabled).length,
    [adsConfig.placements]
  );

  const totalImpressions = useMemo(
    () => adItems.reduce((s, a) => s + (a.impressions || 0), 0) + adSlots.reduce((s, a) => s + (a.impressions || 0), 0),
    [adItems, adSlots]
  );
  const totalClicks = useMemo(
    () => adItems.reduce((s, a) => s + (a.clicks || 0), 0) + adSlots.reduce((s, a) => s + (a.clicks || 0), 0),
    [adItems, adSlots]
  );

  const adsTxtPreview = useMemo(() => buildAdsTxt(adsConfig), [adsConfig]);

  const filteredItems = useMemo(() => {
    if (tab === 'active') return adItems.filter((a) => a.status === 'active');
    if (tab === 'paused') return adItems.filter((a) => a.status === 'paused');
    if (tab === 'scheduled') return adItems.filter((a) => a.status === 'scheduled');
    if (tab === 'expired') return adItems.filter((a) => a.status === 'expired');
    return adItems;
  }, [adItems, tab]);

  if (loading) {
    return <div className="p-10 text-center text-xs text-slate-500">Loading Advertisement Manager...</div>;
  }

  return (
    <div className="space-y-4">
      <CmsPageHeader
        title="Advertisement Manager"
        subtitle="Master ad switches, 38-slot placement map, custom/sponsored campaigns, structured in-article ads, AdSense & telemetry."
        meta={
          <span>
            Master Ads: <strong>{adsConfig.masterEnabled ? 'ON' : 'OFF'}</strong> · {adItems.filter((a) => a.status === 'active').length} active ads · {totalEnabledPlacements} enabled placements
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const next = { ...adsConfig, masterEnabled: !adsConfig.masterEnabled };
                setAdsConfig(next);
                saveConfig(next, `Global advertisements turned ${next.masterEnabled ? 'ON' : 'OFF'}.`);
              }}
              className={adsConfig.masterEnabled ? CMS_BTN_SECONDARY : CMS_BTN_DANGER}
            >
              {adsConfig.masterEnabled ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{adsConfig.masterEnabled ? 'Disable All Ads Globally' : 'Master Ads OFF — Turn ON'}</span>
            </button>
            <button
              type="button"
              onClick={() => setDrawerAd(createEmptyAdItem())}
              className={CMS_BTN_PRIMARY}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create New Ad</span>
            </button>
          </div>
        }
      />

      <ModuleTabs
        activeTab={tab}
        onChange={setTab}
        tabs={ADS_TABS.map((t) => ({
          id: t.id,
          label: t.label,
          count:
            t.id === 'all'
              ? adItems.length
              : t.id === 'active'
                ? adItems.filter((a) => a.status === 'active').length
                : t.id === 'paused'
                  ? adItems.filter((a) => a.status === 'paused').length
                  : t.id === 'scheduled'
                    ? adItems.filter((a) => a.status === 'scheduled').length
                    : t.id === 'expired'
                      ? adItems.filter((a) => a.status === 'expired').length
                      : t.id === 'campaigns'
                        ? campaigns.length
                        : undefined,
        }))}
      />

      {toast && <CmsToastBanner msg={toast} onClose={() => setToast(null)} />}

      {/* Overview */}
      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="p-4 rounded-xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661]">
              <div className="text-xs text-[#667085] dark:text-slate-400">Master Ad Delivery</div>
              <div className={`text-xl font-display font-bold mt-1 ${adsConfig.masterEnabled ? 'text-[#027A48]' : 'text-[#B42318]'}`}>
                {adsConfig.masterEnabled ? 'Enabled (Live)' : 'Globally Paused'}
              </div>
              <div className="text-[11px] text-[#667085] mt-1">{totalEnabledPlacements} active slots across public pages</div>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661]">
              <div className="text-xs text-[#667085] dark:text-slate-400">Ad Creative Library</div>
              <div className="text-xl font-display font-bold mt-1 tabular-nums">{adItems.length}</div>
              <div className="text-[11px] text-[#667085] mt-1">{adItems.filter((a) => a.status === 'active').length} active · {campaigns.length} campaigns</div>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661]">
              <div className="text-xs text-[#667085] dark:text-slate-400">Recorded Impressions / Clicks</div>
              <div className="text-xl font-display font-bold mt-1 tabular-nums">
                {totalImpressions.toLocaleString()} / {totalClicks.toLocaleString()}
              </div>
              <div className="text-[11px] text-[#667085] mt-1">
                CTR: {totalImpressions > 0 ? `${((totalClicks / totalImpressions) * 100).toFixed(2)}%` : '0.00%'}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661]">
              <div className="text-xs text-[#667085] dark:text-slate-400">AdSense Status</div>
              <div className="text-xl font-display font-bold mt-1">
                {adsConfig.adsense.enabled && adsConfig.adsense.publisherId ? 'Configured' : 'Not Configured'}
              </div>
              <div className="text-[11px] text-[#667085] mt-1">Auto In-Article Ads: {adsConfig.autoInArticle.enabled ? 'ON' : 'OFF'}</div>
            </div>
          </div>

          <CmsCard
            title="Page-Level & Device-Level Master Switches"
            actions={
              <button type="button" disabled={busy} onClick={() => saveConfig(adsConfig)} className={CMS_BTN_PRIMARY}>
                <Save className="w-3.5 h-3.5" />
                <span>Save Switches</span>
              </button>
            }
          >
            <div className="grid md:grid-cols-2 gap-4 text-xs">
              <div className="space-y-2">
                <div className="font-bold">Allow Ads by Page Type</div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ['homepage', 'Homepage'],
                      ['articlesListing', 'Articles Listing'],
                      ['articleDetail', 'Article Detail'],
                      ['videos', 'Videos'],
                      ['gallery', 'Gallery'],
                      ['documents', 'Documents'],
                      ['search', 'Search Page'],
                    ] as const
                  ).map(([k, lbl]) => (
                    <label key={k} className="flex items-center gap-2 p-2 rounded-lg border border-[#E4E7EC] dark:border-[#123661]">
                      <input
                        type="checkbox"
                        checked={adsConfig.pageSwitches[k]}
                        onChange={(e) =>
                          setAdsConfig((p) => ({
                            ...p,
                            pageSwitches: { ...p.pageSwitches, [k]: e.target.checked },
                          }))
                        }
                      />
                      <span>{lbl}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <div className="font-bold">Allow Ads by Visitor Device</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['desktop', 'tablet', 'mobile'] as const).map((dev) => (
                    <label key={dev} className="flex items-center gap-2 p-2 rounded-lg border border-[#E4E7EC] dark:border-[#123661] capitalize">
                      <input
                        type="checkbox"
                        checked={adsConfig.deviceSwitches[dev]}
                        onChange={(e) =>
                          setAdsConfig((p) => ({
                            ...p,
                            deviceSwitches: { ...p.deviceSwitches, [dev]: e.target.checked },
                          }))
                        }
                      />
                      <span>{dev}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </CmsCard>
        </div>
      )}

      {/* Ad Creative Library Tabs */}
      {['all', 'active', 'paused', 'scheduled', 'expired'].includes(tab) && (
        <CmsCard
          title="Advertisement Library"
          actions={
            <button type="button" onClick={() => setDrawerAd(createEmptyAdItem())} className={CMS_BTN_PRIMARY}>
              <Plus className="w-3.5 h-3.5" />
              <span>New Ad Creative</span>
            </button>
          }
          noPadding
        >
          {filteredItems.length === 0 ? (
            <CmsEmptyState
              title="No advertisements in this view"
              description="Create a banner, sponsored notice, house promotion, or AdSense unit and assign it to any placement slot."
              action={
                <button type="button" onClick={() => setDrawerAd(createEmptyAdItem())} className={CMS_BTN_PRIMARY}>
                  <Plus className="w-4 h-4" />
                  <span>Create Ad</span>
                </button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12.5px]">
                <thead className="bg-[#F8FAFC] dark:bg-[#03152D] border-b border-[#E4E7EC] dark:border-[#123661] text-[11px] uppercase tracking-wider text-[#667085]">
                  <tr>
                    <th className="py-2.5 px-4">Ad Creative</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Target Slots</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Impr / Clicks</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC] dark:divide-[#123661]">
                  {filteredItems.map((ad) => (
                    <tr key={ad.id}>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          {ad.imageUrl ? (
                            <img src={ad.imageUrl} alt={ad.name} className="w-12 h-8 rounded object-cover bg-slate-100" />
                          ) : (
                            <div className="w-12 h-8 rounded bg-[#EFF4FF] dark:bg-[#0A2547] flex items-center justify-center text-[#155EEF]">
                              <Megaphone className="w-4 h-4" />
                            </div>
                          )}
                          <div>
                            <div className="font-semibold text-[#101828] dark:text-white">{ad.name}</div>
                            <div className="text-[11px] text-[#667085]">{ad.advertiserName || 'Self / Direct'}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs capitalize">{ad.adType.replace('_', ' ')}</td>
                      <td className="py-3 px-3 text-xs font-mono text-[#475467] dark:text-slate-300">
                        {(ad.placements.length ? ad.placements : [ad.slotKey]).join(', ')}
                      </td>
                      <td className="py-3 px-3">
                        <StatusText status={ad.status} />
                      </td>
                      <td className="py-3 px-3 tabular-nums text-xs">
                        {ad.impressions} / {ad.clicks}
                      </td>
                      <td className="py-3 px-4 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => setDrawerAd({ ...ad })}
                          className="text-[#155EEF] font-semibold text-xs hover:underline"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await client.saveAdItem({
                              ...ad,
                              status: ad.status === 'active' ? 'paused' : 'active',
                            });
                            await loadBundle();
                          }}
                          className="text-[#475467] dark:text-slate-300 font-semibold text-xs hover:underline"
                        >
                          {ad.status === 'active' ? 'Pause' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await client.deleteAdItem(ad.id);
                            setToast({ type: 'ok', text: 'Advertisement removed.' });
                            await loadBundle();
                          }}
                          className="text-[#B42318] font-semibold text-xs hover:underline"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CmsCard>
      )}

      {/* Placement Map */}
      {tab === 'placements' && (
        <CmsCard
          title="Interactive Placement Map Across All Public Pages"
          subtitle="Enable or disable individual ad slots. Empty disabled slots collapse completely with zero blank space."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={placementGroupFilter}
                onChange={(e) => setPlacementGroupFilter(e.target.value as AdPlacementPageGroup | 'all')}
                className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-[#163B66] bg-white dark:bg-[#03152D] text-xs"
              >
                <option value="all">All Page Groups ({Object.keys(adsConfig.placements || {}).length})</option>
                {PAGE_GROUPS.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </select>
              <button type="button" disabled={busy} onClick={() => saveConfig(adsConfig)} className={CMS_BTN_PRIMARY}>
                <Save className="w-3.5 h-3.5" />
                <span>Save Placement Map</span>
              </button>
            </div>
          }
          noPadding
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead className="bg-[#F8FAFC] dark:bg-[#03152D] border-b border-[#E4E7EC] dark:border-[#123661] text-[11px] uppercase text-[#667085]">
                <tr>
                  <th className="py-2.5 px-4">Placement & Recommended Size</th>
                  <th className="py-2.5 px-3">Page Group</th>
                  <th className="py-2.5 px-3">Enabled</th>
                  <th className="py-2.5 px-3">Render Mode</th>
                  <th className="py-2.5 px-3">Assigned Ad Creative</th>
                  <th className="py-2.5 px-4">Devices</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC] dark:divide-[#123661]">
                {placementsList.map((pl) => {
                  const updatePl = (patch: Partial<AdPlacementConfig>) => {
                    setAdsConfig((prev) => ({
                      ...prev,
                      placements: {
                        ...prev.placements,
                        [pl.key]: { ...pl, ...patch },
                      },
                    }));
                  };
                  return (
                    <tr key={pl.key} className="hover:bg-[#F9FAFB] dark:hover:bg-[#0A2547]/40">
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-[#101828] dark:text-white">{pl.name}</div>
                        <div className="text-[10.5px] text-[#667085] font-mono">
                          {pl.key} · {pl.recommendedSize}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 capitalize text-xs">{pl.pageGroup.replace('_', ' ')}</td>
                      <td className="py-2.5 px-3">
                        <input
                          type="checkbox"
                          checked={pl.enabled}
                          aria-label={`Enable ${pl.name}`}
                          onChange={(e) => updatePl({ enabled: e.target.checked })}
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          value={pl.mode}
                          onChange={(e) => updatePl({ mode: e.target.value as AdPlacementConfig['mode'] })}
                          className="h-8 px-2 rounded border border-[#D0D5DD] dark:border-[#163B66] bg-white dark:bg-[#03152D] text-xs"
                        >
                          <option value="inherit">Auto Match Active Ads / Slot</option>
                          <option value="ad_item">Specific Ad Item</option>
                          <option value="adsense">Google AdSense Unit</option>
                          <option value="placeholder">House Placeholder</option>
                          <option value="disabled">Disabled</option>
                        </select>
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          value={pl.assignedAdId || ''}
                          onChange={(e) => updatePl({ assignedAdId: e.target.value || undefined })}
                          className="h-8 px-2 rounded border border-[#D0D5DD] dark:border-[#163B66] bg-white dark:bg-[#03152D] text-xs max-w-[180px]"
                        >
                          <option value="">Any Matching Ad</option>
                          {adItems.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap space-x-2 text-[11px]">
                        {(['desktop', 'tablet', 'mobile'] as const).map((d) => (
                          <label key={d} className="inline-flex items-center gap-1 capitalize">
                            <input
                              type="checkbox"
                              checked={pl[d]}
                              onChange={(e) => updatePl({ [d]: e.target.checked })}
                            />
                            <span>{d[0].toUpperCase()}</span>
                          </label>
                        ))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CmsCard>
      )}

      {/* In-Article Manual & Automatic Ads */}
      {(tab === 'in-article' || tab === 'auto-ads') && (
        <CmsCard
          title="Structured Automatic & Manual In-Article Advertisement Rules"
          subtitle="Safe block-level insertion guarantees ads NEVER split headings, tables, lists, blockquotes, or figures."
          actions={
            <button type="button" disabled={busy} onClick={() => saveConfig(adsConfig)} className={CMS_BTN_PRIMARY}>
              <Save className="w-3.5 h-3.5" />
              <span>Save In-Article Rules</span>
            </button>
          }
        >
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <label className="sm:col-span-2 lg:col-span-3 flex items-center gap-2 p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#03152D] border border-[#E4E7EC] dark:border-[#123661] font-bold">
              <input
                type="checkbox"
                checked={adsConfig.autoInArticle.enabled}
                onChange={(e) =>
                  setAdsConfig((p) => ({
                    ...p,
                    autoInArticle: { ...p.autoInArticle, enabled: e.target.checked },
                  }))
                }
              />
              <span>Enable Automatic In-Article Paragraph Ad Insertion (OFF by default)</span>
            </label>

            <div>
              <label className="block font-semibold mb-1">Insert First Ad After Paragraph #</label>
              <input
                type="number"
                min={1}
                value={adsConfig.autoInArticle.firstAfterParagraph}
                onChange={(e) =>
                  setAdsConfig((p) => ({
                    ...p,
                    autoInArticle: { ...p.autoInArticle, firstAfterParagraph: Number(e.target.value) },
                  }))
                }
                className={CMS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Repeat Every N Paragraphs</label>
              <input
                type="number"
                min={2}
                value={adsConfig.autoInArticle.repeatEveryParagraphs}
                onChange={(e) =>
                  setAdsConfig((p) => ({
                    ...p,
                    autoInArticle: { ...p.autoInArticle, repeatEveryParagraphs: Number(e.target.value) },
                  }))
                }
                className={CMS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Maximum Auto Ads Per Article</label>
              <input
                type="number"
                min={1}
                max={8}
                value={adsConfig.autoInArticle.maxAdsPerArticle}
                onChange={(e) =>
                  setAdsConfig((p) => ({
                    ...p,
                    autoInArticle: { ...p.autoInArticle, maxAdsPerArticle: Number(e.target.value) },
                  }))
                }
                className={CMS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Minimum Article Word Count</label>
              <input
                type="number"
                min={50}
                value={adsConfig.autoInArticle.minWordCount}
                onChange={(e) =>
                  setAdsConfig((p) => ({
                    ...p,
                    autoInArticle: { ...p.autoInArticle, minWordCount: Number(e.target.value) },
                  }))
                }
                className={CMS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Default Auto Ad Creative</label>
              <select
                value={adsConfig.autoInArticle.defaultAdId || ''}
                onChange={(e) =>
                  setAdsConfig((p) => ({
                    ...p,
                    autoInArticle: { ...p.autoInArticle, defaultAdId: e.target.value },
                  }))
                }
                className={CMS_INPUT_CLS}
              >
                <option value="">Use Placement Priority Rules</option>
                {adItems.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap gap-4 pt-1">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={adsConfig.autoInArticle.skipManualAdSections}
                  onChange={(e) =>
                    setAdsConfig((p) => ({
                      ...p,
                      autoInArticle: { ...p.autoInArticle, skipManualAdSections: e.target.checked },
                    }))
                  }
                />
                <span>Skip auto-ad adjacent to manual [+ Ad] blocks</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={adsConfig.autoInArticle.avoidHeadingsMediaTables}
                  onChange={(e) =>
                    setAdsConfig((p) => ({
                      ...p,
                      autoInArticle: { ...p.autoInArticle, avoidHeadingsMediaTables: e.target.checked },
                    }))
                  }
                />
                <span>Avoid headings, tables, figures & lists</span>
              </label>
            </div>
          </div>
        </CmsCard>
      )}

      {/* Campaigns */}
      {tab === 'campaigns' && (
        <div className="grid lg:grid-cols-[360px_minmax(0,1fr)] gap-4 items-start">
          <CmsCard title={campaignForm.id ? 'Edit Ad Campaign' : 'New Sponsorship Campaign'}>
            <div className="space-y-3 text-xs">
              <input
                type="text"
                placeholder="Campaign Name"
                value={campaignForm.name || ''}
                onChange={(e) => setCampaignForm((p) => ({ ...p, name: e.target.value }))}
                className={CMS_INPUT_CLS}
              />
              <input
                type="text"
                placeholder="Advertiser / Sponsor Name"
                value={campaignForm.advertiser || ''}
                onChange={(e) => setCampaignForm((p) => ({ ...p, advertiser: e.target.value }))}
                className={CMS_INPUT_CLS}
              />
              <input
                type="text"
                placeholder="Sponsor Contact (Email / Phone / Handle)"
                value={campaignForm.contactDetails || ''}
                onChange={(e) => setCampaignForm((p) => ({ ...p, contactDetails: e.target.value }))}
                className={CMS_INPUT_CLS}
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Sponsorship Amount</label>
                  <input
                    type="number"
                    placeholder="Manual Fee"
                    value={campaignForm.manualSponsorshipAmount ?? 0}
                    onChange={(e) =>
                      setCampaignForm((p) => ({ ...p, manualSponsorshipAmount: Number(e.target.value) }))
                    }
                    className={CMS_INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Currency</label>
                  <input
                    type="text"
                    placeholder="NPR / USD"
                    value={campaignForm.currency || 'NPR'}
                    onChange={(e) => setCampaignForm((p) => ({ ...p, currency: e.target.value }))}
                    className={CMS_INPUT_CLS}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Payment Status</label>
                  <select
                    value={campaignForm.paymentStatus || 'pending'}
                    onChange={(e) =>
                      setCampaignForm((p) => ({
                        ...p,
                        paymentStatus: e.target.value as AdCampaignRecord['paymentStatus'],
                      }))
                    }
                    className={CMS_INPUT_CLS}
                  >
                    <option value="paid">Paid</option>
                    <option value="pending">Pending</option>
                    <option value="partial">Partial</option>
                    <option value="unpaid">Unpaid</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Payment Date</label>
                  <input
                    type="date"
                    value={(campaignForm.paymentDate || '').slice(0, 10)}
                    onChange={(e) =>
                      setCampaignForm((p) => ({ ...p, paymentDate: e.target.value || null }))
                    }
                    className={CMS_INPUT_CLS}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Start Date</label>
                  <input
                    type="date"
                    value={(campaignForm.startDate || '').slice(0, 10)}
                    onChange={(e) =>
                      setCampaignForm((p) => ({ ...p, startDate: e.target.value || null }))
                    }
                    className={CMS_INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">End Date (Expiry)</label>
                  <input
                    type="date"
                    value={(campaignForm.endDate || '').slice(0, 10)}
                    onChange={(e) =>
                      setCampaignForm((p) => ({ ...p, endDate: e.target.value || null }))
                    }
                    className={CMS_INPUT_CLS}
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Campaign Status</label>
                <select
                  value={campaignForm.status || 'active'}
                  onChange={(e) =>
                    setCampaignForm((p) => ({ ...p, status: e.target.value as AdCampaignRecord['status'] }))
                  }
                  className={CMS_INPUT_CLS}
                >
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="scheduled">Scheduled</option>
                  <option value="completed">Completed</option>
                </select>
              </div>
              <textarea
                rows={2}
                placeholder="Notes..."
                value={campaignForm.notes || ''}
                onChange={(e) => setCampaignForm((p) => ({ ...p, notes: e.target.value }))}
                className={CMS_TEXTAREA_CLS}
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    if (!campaignForm.name?.trim()) return;
                    await client.saveAdCampaign(campaignForm);
                    setCampaignForm({
                      name: '',
                      advertiser: '',
                      status: 'active',
                      notes: '',
                      manualSponsorshipAmount: 0,
                      currency: 'NPR',
                      contactDetails: '',
                      paymentStatus: 'pending',
                      paymentDate: null,
                      startDate: null,
                      endDate: null,
                    });
                    setToast({ type: 'ok', text: 'Campaign saved.' });
                    await loadBundle();
                  }}
                  className={CMS_BTN_PRIMARY}
                >
                  Save Campaign
                </button>
                {campaignForm.id && (
                  <button
                    type="button"
                    onClick={() =>
                      setCampaignForm({
                        name: '',
                        advertiser: '',
                        status: 'active',
                        notes: '',
                        manualSponsorshipAmount: 0,
                        currency: 'NPR',
                        contactDetails: '',
                        paymentStatus: 'pending',
                        paymentDate: null,
                        startDate: null,
                        endDate: null,
                      })
                    }
                    className={CMS_BTN_SECONDARY}
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </CmsCard>

          <CmsCard title="Sponsorship & Direct Campaigns" noPadding>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAFC] dark:bg-[#03152D] border-b border-[#E4E7EC] dark:border-[#123661]">
                  <tr>
                    <th className="py-2.5 px-4">Campaign & Contact</th>
                    <th className="py-2.5 px-3">Advertiser</th>
                    <th className="py-2.5 px-3">Status & Window</th>
                    <th className="py-2.5 px-3">Sponsorship & Payment</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC] dark:divide-[#123661]">
                  {campaigns.map((c) => {
                    const endMs = c.endDate ? Date.parse(c.endDate) : NaN;
                    const daysLeft = !Number.isNaN(endMs) ? Math.ceil((endMs - Date.now()) / 86_400_000) : null;
                    const expiryBadge =
                      daysLeft !== null && daysLeft < 0
                        ? 'Expired'
                        : daysLeft !== null && daysLeft <= 7
                        ? `Expires in ${daysLeft}d`
                        : null;
                    return (
                      <tr key={c.id}>
                        <td className="py-2.5 px-4">
                          <div className="font-semibold">{c.name}</div>
                          {c.contactDetails && (
                            <div className="text-[11px] text-[#667085] dark:text-slate-400">{c.contactDetails}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3">{c.advertiser}</td>
                        <td className="py-2.5 px-3 space-y-0.5">
                          <div><StatusText status={c.status} /></div>
                          {c.endDate && (
                            <div className="text-[10.5px] text-slate-500">
                              Ends {c.endDate.slice(0, 10)}
                              {expiryBadge && (
                                <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200 font-semibold">
                                  {expiryBadge}
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 tabular-nums space-y-0.5">
                          <div className="font-semibold">
                            {c.currency} {Number(c.manualSponsorshipAmount || 0).toLocaleString()}
                          </div>
                          <div className="text-[10.5px] capitalize">
                            <span
                              className={`px-1.5 py-0.5 rounded font-semibold ${
                                c.paymentStatus === 'paid'
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : c.paymentStatus === 'partial'
                                  ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                                  : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                              }`}
                            >
                              {c.paymentStatus || 'pending'}
                            </span>
                            {c.paymentDate && <span className="ml-1 text-slate-400">({c.paymentDate.slice(0, 10)})</span>}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-right space-x-2">
                          <button type="button" onClick={() => setCampaignForm(c)} className="text-[#155EEF] font-semibold">Edit</button>
                          <button
                            type="button"
                            onClick={async () => {
                              await client.deleteAdCampaign(c.id);
                              await loadBundle();
                            }}
                            className="text-[#B42318] font-semibold"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CmsCard>
        </div>
      )}

      {/* AdSense & ads.txt */}
      {tab === 'adsense' && (
        <CmsCard
          title="Google AdSense & /ads.txt Verification"
          subtitle="AdSense scripts are automatically suppressed in the Administration Console, Editor, and Preview routes."
          actions={
            <button type="button" disabled={busy} onClick={() => saveConfig(adsConfig)} className={CMS_BTN_PRIMARY}>
              <Save className="w-3.5 h-3.5" />
              <span>Save AdSense Settings</span>
            </button>
          }
        >
          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div className="space-y-3">
              <label className="flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={adsConfig.adsense.enabled}
                  onChange={(e) =>
                    setAdsConfig((p) => ({ ...p, adsense: { ...p.adsense, enabled: e.target.checked } }))
                  }
                />
                <span>Enable Google AdSense Rendering on Public Site</span>
              </label>
              <div>
                <label className="block font-semibold mb-1">AdSense Publisher ID (ca-pub-...)</label>
                <input
                  type="text"
                  value={adsConfig.adsense.publisherId}
                  onChange={(e) =>
                    setAdsConfig((p) => ({ ...p, adsense: { ...p.adsense, publisherId: e.target.value } }))
                  }
                  placeholder="ca-pub-XXXXXXXXXXXXXXXX"
                  className={CMS_INPUT_CLS}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Additional Custom ads.txt Lines</label>
                <textarea
                  rows={3}
                  value={adsConfig.adsense.adsTxtCustomLines}
                  onChange={(e) =>
                    setAdsConfig((p) => ({ ...p, adsense: { ...p.adsense, adsTxtCustomLines: e.target.value } }))
                  }
                  className={CMS_TEXTAREA_CLS}
                />
              </div>
            </div>
            <div className="space-y-2">
              <div className="font-bold">Generated Public /ads.txt Output</div>
              <pre className="p-3 rounded-xl bg-[#03152D] text-emerald-300 font-mono text-[11px] min-h-[120px] whitespace-pre-wrap">
                {adsTxtPreview.configured ? adsTxtPreview.content : '# Not Configured — Enter a valid ca-pub-XXXXXXXXXXXXXXXX ID'}
              </pre>
            </div>
          </div>
        </CmsCard>
      )}

      {/* Performance & Earnings */}
      {(tab === 'performance' || tab === 'earnings') && (() => {
        const totalsByCurrency = new Map<string, { paid: number; pending: number }>();
        for (const c of campaigns) {
          const cur = (c.currency || 'NPR').toUpperCase();
          const entry = totalsByCurrency.get(cur) || { paid: 0, pending: 0 };
          const amt = Number(c.manualSponsorshipAmount || 0);
          if (c.paymentStatus === 'paid') entry.paid += amt;
          else entry.pending += amt;
          totalsByCurrency.set(cur, entry);
        }
        const paidLabel =
          totalsByCurrency.size > 0
            ? Array.from(totalsByCurrency.entries())
                .map(([cur, v]) => `${cur} ${v.paid.toLocaleString()}`)
                .join(' · ')
            : '0';
        const pendingLabel =
          totalsByCurrency.size > 0
            ? Array.from(totalsByCurrency.entries())
                .map(([cur, v]) => `${cur} ${v.pending.toLocaleString()}`)
                .join(' · ')
            : '0';
        const expiringCampaigns = campaigns.filter((c) => {
          if (!c.endDate || c.status === 'completed') return false;
          const days = Math.ceil((Date.parse(c.endDate) - Date.now()) / 86_400_000);
          return !Number.isNaN(days) && days <= 7;
        });

        return (
          <CmsCard
            title={tab === 'performance' ? 'Real Advertisement Telemetry' : 'Sponsorship & Revenue Summary'}
            subtitle="Displays verified D1/SQLite impressions, clicks, and manually entered sponsorship amounts. No synthetic estimates."
          >
            <div className="grid sm:grid-cols-4 gap-4 mb-4">
              <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-[#03152D] border border-[#E4E7EC] dark:border-[#123661]">
                <div className="text-xs text-[#667085]">Total Impressions</div>
                <div className="text-xl font-bold mt-1 tabular-nums">{totalImpressions.toLocaleString()}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-[#03152D] border border-[#E4E7EC] dark:border-[#123661]">
                <div className="text-xs text-[#667085]">Total Clicks</div>
                <div className="text-xl font-bold mt-1 tabular-nums">{totalClicks.toLocaleString()}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-[#03152D] border border-[#E4E7EC] dark:border-[#123661]">
                <div className="text-xs text-[#667085]">Paid Direct Sponsorships</div>
                <div className="text-base font-bold mt-1 tabular-nums text-emerald-700 dark:text-emerald-300">{paidLabel}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-[#03152D] border border-[#E4E7EC] dark:border-[#123661]">
                <div className="text-xs text-[#667085]">Pending / Unpaid Sponsorships</div>
                <div className="text-base font-bold mt-1 tabular-nums text-amber-700 dark:text-amber-300">{pendingLabel}</div>
              </div>
            </div>
            <div className="text-xs text-[#667085] mb-2">
              AdSense Reporting: <strong>{adsConfig.adsense.enabled ? 'Enabled (view finalized payout in AdSense Dashboard)' : 'Not Configured'}</strong>
            </div>
            {expiringCampaigns.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-100 mb-3">
                <strong>Campaign Expiry Alert:</strong>{' '}
                {expiringCampaigns.map((c) => `${c.name} (${c.endDate?.slice(0, 10)})`).join(', ')}
              </div>
            )}
            {adEvents.length > 0 && (
              <div className="text-xs text-[#667085]">
                Latest tracked events: {adEvents.slice(0, 5).map((e) => `${e.eventType} (${e.slotKey})`).join(' · ')}
              </div>
            )}
          </CmsCard>
        );
      })()}

      {/* Global Ad Settings */}
      {tab === 'settings' && (
        <CmsCard
          title="Advertisement Labels & Empty Container Behavior"
          actions={
            <button type="button" disabled={busy} onClick={() => saveConfig(adsConfig)} className={CMS_BTN_PRIMARY}>
              <Save className="w-3.5 h-3.5" />
              <span>Save Settings</span>
            </button>
          }
        >
          <div className="space-y-3 max-w-xl text-xs">
            <div>
              <label className="block font-semibold mb-1">Default Disclosure Label</label>
              <input
                type="text"
                value={adsConfig.defaultLabelText}
                onChange={(e) => setAdsConfig((p) => ({ ...p, defaultLabelText: e.target.value }))}
                className={CMS_INPUT_CLS}
              />
            </div>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={adsConfig.showSponsoredLabels}
                onChange={(e) => setAdsConfig((p) => ({ ...p, showSponsoredLabels: e.target.checked }))}
              />
              <span>Display disclosure label above rendered ads</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={adsConfig.collapseEmptyContainers}
                onChange={(e) => setAdsConfig((p) => ({ ...p, collapseEmptyContainers: e.target.checked }))}
              />
              <span>Collapse disabled or unconfigured slots completely (zero blank spacing)</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={adsConfig.showDemoPlaceholders}
                onChange={(e) => setAdsConfig((p) => ({ ...p, showDemoPlaceholders: e.target.checked }))}
              />
              <span>Allow placeholder cards on slots set explicitly to Placeholder mode</span>
            </label>
          </div>
        </CmsCard>
      )}

      {/* Create / Edit Ad Item Drawer */}
      <CmsDrawer
        open={Boolean(drawerAd)}
        title={drawerAd?.id ? 'Edit Advertisement' : 'Create New Advertisement'}
        subtitle="Configure banner creative, placements, schedule, and priority"
        onClose={() => setDrawerAd(null)}
        footer={
          drawerAd && (
            <>
              <button type="button" onClick={() => setDrawerAd(null)} className={CMS_BTN_SECONDARY}>
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!drawerAd.name?.trim()) {
                    setToast({ type: 'err', text: 'Ad name is required.' });
                    return;
                  }
                  await client.saveAdItem(drawerAd);
                  setDrawerAd(null);
                  setToast({ type: 'ok', text: 'Advertisement saved.' });
                  await loadBundle();
                }}
                className={CMS_BTN_PRIMARY}
              >
                <Check className="w-3.5 h-3.5" />
                <span>Save Ad</span>
              </button>
            </>
          )
        }
      >
        {drawerAd && (
          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold mb-1">Ad Title / Internal Name</label>
              <input
                type="text"
                value={drawerAd.name || ''}
                onChange={(e) => setDrawerAd({ ...drawerAd, name: e.target.value })}
                className={CMS_INPUT_CLS}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold mb-1">Ad Type</label>
                <select
                  value={drawerAd.adType || 'custom_banner'}
                  onChange={(e) =>
                    setDrawerAd({ ...drawerAd, adType: e.target.value as AdItemRecord['adType'] })
                  }
                  className={CMS_INPUT_CLS}
                >
                  <option value="custom_banner">Custom Image Banner</option>
                  <option value="sponsored">Sponsored Card</option>
                  <option value="house_promo">House Promotion</option>
                  <option value="native">Native Text Card</option>
                  <option value="adsense">AdSense Slot Unit</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Status</label>
                <select
                  value={drawerAd.status || 'active'}
                  onChange={(e) =>
                    setDrawerAd({ ...drawerAd, status: e.target.value as AdItemRecord['status'] })
                  }
                  className={CMS_INPUT_CLS}
                >
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="scheduled">Scheduled</option>
                  <option value="expired">Expired</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block font-semibold mb-1">Advertiser / Sponsor Name</label>
              <input
                type="text"
                value={drawerAd.advertiserName || ''}
                onChange={(e) => setDrawerAd({ ...drawerAd, advertiserName: e.target.value })}
                className={CMS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Banner Image</label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={drawerAd.imageUrl || ''}
                  onChange={(e) => setDrawerAd({ ...drawerAd, imageUrl: e.target.value })}
                  placeholder="/assets/... or https://..."
                  className={CMS_INPUT_CLS}
                />
                <button type="button" onClick={() => setMediaOpen(true)} className={CMS_BTN_SECONDARY}>
                  <ImageIcon className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div>
              <label className="block font-semibold mb-1">Headline / Copy (for Sponsored/Native)</label>
              <input
                type="text"
                value={drawerAd.title || ''}
                onChange={(e) => setDrawerAd({ ...drawerAd, title: e.target.value })}
                className={CMS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Destination Link URL</label>
              <input
                type="url"
                value={drawerAd.linkUrl || ''}
                onChange={(e) => setDrawerAd({ ...drawerAd, linkUrl: e.target.value })}
                className={CMS_INPUT_CLS}
              />
            </div>
            {drawerAd.adType === 'adsense' && (
              <div>
                <label className="block font-semibold mb-1">AdSense Slot ID</label>
                <input
                  type="text"
                  value={drawerAd.adsenseSlotId || ''}
                  onChange={(e) => setDrawerAd({ ...drawerAd, adsenseSlotId: e.target.value })}
                  className={CMS_INPUT_CLS}
                />
              </div>
            )}
            <div>
              <label className="block font-semibold mb-1">Target Placement Slots</label>
              <div className="max-h-36 overflow-y-auto p-2 rounded-lg border border-[#E4E7EC] dark:border-[#123661] space-y-1">
                {Object.values(adsConfig.placements || {}).map((pl) => {
                  const selected = (drawerAd.placements || []).includes(pl.key);
                  return (
                    <label key={pl.key} className="flex items-center gap-2 text-[11px]">
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={(e) => {
                          const curr = drawerAd.placements || [];
                          const next = e.target.checked
                            ? Array.from(new Set([...curr, pl.key]))
                            : curr.filter((k) => k !== pl.key);
                          setDrawerAd({
                            ...drawerAd,
                            placements: next,
                            slotKey: next[0] || drawerAd.slotKey || 'article_manual_inline',
                          });
                        }}
                      />
                      <span>{pl.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </CmsDrawer>

      <MediaPickerModal
        open={mediaOpen}
        title="Select Advertisement Banner Image"
        folder="ads"
        client={client}
        onClose={() => setMediaOpen(false)}
        onSelect={(asset) => {
          if (drawerAd) {
            setDrawerAd({ ...drawerAd, imageUrl: asset.url, altText: asset.altText || drawerAd.name });
          }
        }}
      />
    </div>
  );
}
export default AdsManagerPage;
