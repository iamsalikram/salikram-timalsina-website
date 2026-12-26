import type { AdminUiPreferences, SiteSettings, TemplateDesignConfig } from './types';
import { SALIKRAM_ASSET_URLS } from './salikramTemplateAssets';

export function getDefaultTemplateDesign(settings?: Partial<SiteSettings>): TemplateDesignConfig {
  return {
    version: 1,
    updatedAt: '2026-12-16T10:24:00+05:45',
    updatedBy: 'Salikram Timalsina',
    identity: {
      siteName: settings?.siteName || 'Salikram Timalsina',
      personalName: 'Salikram Timalsina',
      shortName: 'Salikram',
      initials: 'ST',
      tagline: settings?.tagline || 'Success is a series of small wins.',
      personalQuotation: settings?.tagline || 'Success is a series of small wins.',
      shortIntro: settings?.bio || '',
      optionalPhone: '',
      logoUrl: SALIKRAM_ASSET_URLS.branding.logoPortrait,
      darkLogoUrl: SALIKRAM_ASSET_URLS.branding.logoPortrait,
      mobileLogoUrl: SALIKRAM_ASSET_URLS.branding.logoMobile,
      faviconUrl: SALIKRAM_ASSET_URLS.branding.faviconPng,
      socialPreviewImage: SALIKRAM_ASSET_URLS.social.share,
      authorPhotoUrl: SALIKRAM_ASSET_URLS.branding.authorAvatar,
      authorRoleTitle: 'Educator, Writer & Photographer · Kathmandu, Nepal',
      authorSignatureText: '— Salikram Timalsina',
    },
    header: {
      sticky: true,
      heightPx: 68,
      layoutStyle: 'brand-left-nav-center',
      showLogo: true,
      showTagline: true,
      showSearch: true,
      showThemeToggle: true,
      showTicker: settings?.showTicker ?? true,
      tickerPosition: 'below_header',
      ctaLabel: 'Contact',
      ctaHref: '/contact',
      ctaVisible: true,
      backgroundColor: '#FFFFFF',
      darkBackgroundColor: '#0A1628',
      borderBottom: true,
      mobileMenuStyle: 'drawer',
    },
    footer: {
      columns: 4,
      showBrandColumn: true,
      showQuickLinks: true,
      showInfoLinks: true,
      showSocialIcons: true,
      showNewsletterBox: false,
      quickLinksHeading: 'Quick Links',
      infoLinksHeading: 'Information',
      copyrightText: settings?.footerCopyright || '© {year} Salikram Timalsina. All rights reserved.',
      autoCopyrightYear: true,
      creditText: settings?.footerCredit || 'Salikram Timalsina — Digital Space · Kathmandu, Nepal',
      backgroundColor: '#03152D',
      darkBackgroundColor: '#020B17',
      textColor: '#E2E8F0',
    },
    typography: {
      headingFont: 'Plus Jakarta Sans, Inter, sans-serif',
      bodyFont: 'Inter, system-ui, sans-serif',
      nepaliFont: 'Noto Sans Devanagari, sans-serif',
      monoFont: 'JetBrains Mono, monospace',
      h1Size: '36px',
      h2Size: '26px',
      h3Size: '20px',
      bodySize: '16px',
      articleBodySize: '17px',
      lineHeight: '1.75',
      letterSpacing: '-0.01em',
      paragraphSpacing: '1.25em',
    },
    colors: {
      primaryBlue: settings?.primaryColor || '#155EEF',
      deepNavy: '#061B38',
      accentSky: settings?.accentColor || '#38BDF8',
      pageBackground: '#F6F8FC',
      cardSurface: '#FFFFFF',
      borderColor: '#E4E7EC',
      primaryText: '#101828',
      secondaryText: '#667085',
      linkColor: '#155EEF',
      buttonBg: '#155EEF',
      buttonText: '#FFFFFF',
      darkPageBg: '#060F1D',
      darkSurface: '#0D192B',
      darkText: '#F1F5F9',
      darkBorder: '#1E293B',
    },
    layout: {
      containerWidthPx: 1200,
      articleReadingWidthPx: 760,
      sectionGapPx: 32,
      cardRadiusPx: 14,
      cardPaddingPx: 20,
      shadowDepth: 'subtle',
      gridColumns: 3,
    },
    buttons: {
      buttonRadiusPx: 10,
      buttonStyle: 'solid',
      badgeRadiusPx: 6,
      imageCropDefault: 'cover',
    },
    darkMode: {
      enabled: true,
      defaultMode: settings?.defaultTheme || 'light',
      respectSystemPreference: true,
      allowVisitorToggle: true,
    },
    customCss: {
      enabled: false,
      cssText: '',
    },
  };
}

export function mergeTemplateDesign(
  stored?: Partial<TemplateDesignConfig> | null,
  settings?: Partial<SiteSettings>
): TemplateDesignConfig {
  const base = getDefaultTemplateDesign(settings);
  if (!stored) return base;
  return {
    ...base,
    ...stored,
    identity: { ...base.identity, ...(stored.identity || {}) },
    header: { ...base.header, ...(stored.header || {}) },
    footer: { ...base.footer, ...(stored.footer || {}) },
    typography: { ...base.typography, ...(stored.typography || {}) },
    colors: { ...base.colors, ...(stored.colors || {}) },
    layout: { ...base.layout, ...(stored.layout || {}) },
    buttons: { ...base.buttons, ...(stored.buttons || {}) },
    darkMode: { ...base.darkMode, ...(stored.darkMode || {}) },
    customCss: { ...base.customCss, ...(stored.customCss || {}) },
  };
}

export function getDefaultAdminUiPreferences(): AdminUiPreferences {
  return {
    sidebarCollapsed: false,
    expandedGroups: ['dashboard'],
    dashboardWidgets: [
      { id: 'kpis', label: 'Key Performance Metrics', visible: true, order: 1 },
      { id: 'content_summary', label: 'Content Summary Matrix', visible: true, order: 2 },
      { id: 'ad_overview', label: 'Advertisement Overview', visible: true, order: 3 },
      { id: 'performance', label: 'Traffic & Engagement Snapshot', visible: true, order: 4 },
      { id: 'website_health', label: 'Website Health & Configuration', visible: true, order: 5 },
      { id: 'recent_activity', label: 'Recent Activity & Submissions', visible: true, order: 6 },
    ],
    dashboardDensity: 'comfortable',
    editorAutoSaveSeconds: 20,
    adminLocale: 'en',
    tourCompleted: false,
    keepMultipleGroupsOpen: false,
  };
}
