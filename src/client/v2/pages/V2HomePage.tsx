import React, { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, Check, Play, Quote, Share2 } from 'lucide-react';
import type { PublicBootstrapData } from '../../api';
import type {
  LiteratureWorkRecord,
  SocialPostRecord,
  V2HomeMainSectionConfig,
  V2LeftSidebarSection,
  V2SiteConfig,
} from '../../../shared/v2Types';
import { getConfiguredVisibleSocialLinks } from '../../../shared/salikramTemplate';
import { SALIKRAM_ASSET_URLS } from '../../../shared/salikramTemplateAssets';
import { resolveSiteIdentity } from '../../../shared/v2Identity';
import { useV2I18n } from '../../i18n/v2I18n';
import { Link } from '../../router';
import { V2Signature } from '../components/V2BrandMark';
import {
  V2HeroBanner,
  V2InlineNewsletter,
  V2ResilientImg,
  V2SectionHeading,
  V2SocialIcon,
} from '../components/V2EditorialUI';
import { V2SocialEmbedPostCard } from '../components/V2SocialEmbeds';

function selectDailyThoughtIndex(count: number): number {
  if (count <= 1) return 0;
  const dayNumber = Math.floor(Date.now() / 86_400_000);
  return dayNumber % count;
}

export function V2HomePage({
  data,
  v2Config,
  literature,
  socialPosts = [],
  previewBlocked = false,
}: {
  data: PublicBootstrapData;
  v2Config: V2SiteConfig;
  literature: LiteratureWorkRecord[];
  socialPosts?: SocialPostRecord[];
  previewBlocked?: boolean;
}) {
  const { locale, t } = useV2I18n();
  const identity = resolveSiteIdentity(v2Config, data.settings, locale);
  const [copiedThought, setCopiedThought] = useState(false);

  const heroEnabled =
    (v2Config.homeSections || []).find((s) => s.key === 'hero')?.visible !== false;

  const leftCfg = v2Config.leftSidebar;
  const rightCfg = v2Config.rightSidebar;

  const orderedLeftSections: V2LeftSidebarSection[] = useMemo(
    () =>
      [...(leftCfg?.sections || [])]
        .filter((s) => s.visible !== false)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [leftCfg?.sections]
  );

  const orderedMainSections: V2HomeMainSectionConfig[] = useMemo(
    () =>
      [...(v2Config.homeMainSections || [])]
        .filter((s) => s.visible !== false)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [v2Config.homeMainSections]
  );

  const featuredArticle =
    data.articles.find((a) => a.featured) || data.articles[0] || null;
  const remainingArticles = featuredArticle
    ? data.articles.filter((a) => a.id !== featuredArticle.id).slice(0, 4)
    : data.articles.slice(0, 4);
  const latestLit = literature.slice(0, 4);
  const galleryPreview = data.albums.slice(0, 4);
  const latestVideos = data.videos.slice(0, 2);

  // Active Thought of the Day
  const activeThoughts = (leftCfg?.thoughts || []).filter((th) => th.active !== false);
  const activeThought = useMemo(() => {
    if (activeThoughts.length === 0) return null;
    if (leftCfg?.thoughtsMode === 'manual' && leftCfg?.activeThoughtId) {
      const picked = activeThoughts.find((th) => th.id === leftCfg.activeThoughtId);
      if (picked) return picked;
    }
    return activeThoughts[selectDailyThoughtIndex(activeThoughts.length)] || activeThoughts[0];
  }, [activeThoughts, leftCfg?.thoughtsMode, leftCfg?.activeThoughtId]);

  // Editor's Picks (up to 3 real articles or literary pieces)
  const editorsPicks = useMemo(() => {
    const pickedIds = leftCfg?.editorsPicksIds || [];
    const pool = [
      ...data.articles.map((a) => ({
        id: a.id,
        title: a.title,
        href: `/articles/${a.slug}`,
        image: a.coverImage,
        meta: a.readingTime || a.category,
      })),
      ...literature.map((l) => ({
        id: l.id,
        title: locale === 'ne' ? l.titleNe || l.title : l.title || l.titleNe,
        href: `/literature/${l.slug}`,
        image: l.coverImage,
        meta: l.readingTime || l.genre,
      })),
    ];
    if (pickedIds.length > 0) {
      const resolved = pickedIds
        .map((id) => pool.find((item) => item.id === id))
        .filter((item): item is NonNullable<typeof item> => Boolean(item));
      if (resolved.length > 0) return resolved.slice(0, 3);
    }
    return pool.slice(0, 3);
  }, [data.articles, leftCfg?.editorsPicksIds, literature, locale]);

  // Right Sidebar Social Accounts & Embedded Feed
  const visibleSocialHandles = useMemo(
    () => getConfiguredVisibleSocialLinks(data.settings.socialLinks),
    [data.settings.socialLinks]
  );

  const visibleSocialPosts = useMemo(() => {
    const published = socialPosts.filter((p) => p.status === 'published');
    const featuredIds = rightCfg?.featuredPostIds || [];
    const maxPosts = Math.max(1, Math.min(8, rightCfg?.maxPosts ?? 4));
    if (featuredIds.length > 0) {
      const picked = featuredIds
        .map((id) => published.find((p) => p.id === id))
        .filter((p): p is SocialPostRecord => Boolean(p));
      if (picked.length > 0) return picked.slice(0, maxPosts);
    }
    return published.slice(0, maxPosts);
  }, [rightCfg?.featuredPostIds, rightCfg?.maxPosts, socialPosts]);

  const photoOfDay = leftCfg?.photoOfTheDay?.imageUrl
    ? leftCfg.photoOfTheDay
    : galleryPreview[0]
      ? {
          imageUrl: galleryPreview[0].coverImage,
          caption: galleryPreview[0].description || galleryPreview[0].title,
          captionNe: galleryPreview[0].title,
          href: `/gallery/${galleryPreview[0].slug}`,
        }
      : null;

  const currentlyReading = leftCfg?.currentlyReading;
  const showLeftSidebar = leftCfg?.enabled !== false && orderedLeftSections.length > 0;
  const showRightSidebar = rightCfg?.enabled !== false;

  const renderLeftSidebarBlock = (sec: V2LeftSidebarSection) => {
    switch (sec.key) {
      case 'about_author':
        return (
          <section
            key={sec.id}
            className="rounded-2xl border border-[#E5E7EB] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] p-5 space-y-3.5"
          >
            <h2 className="text-xs font-bold tracking-[0.16em] uppercase text-[#FF7000]">
              {t('home.aboutAuthor')}
            </h2>
            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-full overflow-hidden ring-2 ring-[#FF7000]/30 shrink-0 bg-[#081B32]">
                <V2ResilientImg
                  src={identity.authorAvatarUrl || identity.homepagePortraitUrl}
                  alt={identity.displayPersonalName}
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div className="min-w-0">
                <h3
                  lang={locale === 'ne' ? 'ne' : undefined}
                  className="font-v2-serif font-bold text-base text-[#0B1930] dark:text-white truncate"
                >
                  {identity.displayPersonalName}
                </h3>
                <p className="text-xs text-[#64748B] dark:text-slate-400 truncate">
                  {identity.professionalTitle}
                </p>
              </div>
            </div>
            <p
              lang={locale === 'ne' ? 'ne' : undefined}
              className="text-[13.5px] leading-relaxed text-[#374151] dark:text-slate-300"
            >
              {locale === 'ne'
                ? leftCfg?.aboutSummaryNe || v2Config.about.bioNe
                : leftCfg?.aboutSummary || identity.introduction}
            </p>
            {leftCfg?.showSignature && (
              <V2Signature
                customUrl={identity.signatureUrl}
                name={identity.displayPersonalName}
                color="currentColor"
                className="w-28 h-8 text-[#081B32] dark:text-white opacity-80"
              />
            )}
            <Link
              href="/about"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF7000] hover:text-[#DE5800]"
            >
              <span>{t('home.readAboutMe')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </section>
        );

      case 'thought_of_the_day': {
        if (!activeThought) return null;
        const thoughtText =
          locale === 'ne'
            ? activeThought.textNe || activeThought.text
            : activeThought.text;
        return (
          <section
            key={sec.id}
            className="relative overflow-hidden rounded-2xl border border-[#FF7000]/25 bg-[#FFF8F2] dark:bg-[#0D223B] p-5 space-y-3"
          >
            {activeThought.backgroundImage && (
              <>
                <img
                  src={activeThought.backgroundImage}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover opacity-15"
                />
              </>
            )}
            <div className="relative z-10 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold tracking-[0.16em] uppercase text-[#FF7000]">
                  {t('home.thoughtOfDay')}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(`"${thoughtText}" — ${activeThought.author || identity.personalName}`).catch(() => {});
                    setCopiedThought(true);
                    window.setTimeout(() => setCopiedThought(false), 1800);
                  }}
                  aria-label="Share or copy quote"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B] dark:text-slate-300 hover:text-[#FF7000]"
                >
                  {copiedThought ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Share2 className="w-3.5 h-3.5" />}
                  <span>{copiedThought ? 'Copied' : 'Share'}</span>
                </button>
              </div>
              <Quote className="w-5 h-5 text-[#FF7000]" aria-hidden="true" />
              <blockquote
                lang={locale === 'ne' ? 'ne' : undefined}
                className="font-v2-serif italic text-[15px] leading-relaxed text-[#0B1930] dark:text-white"
              >
                {thoughtText}
              </blockquote>
              {activeThought.author && (
                <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                  — {activeThought.author}
                </p>
              )}
            </div>
          </section>
        );
      }

      case 'editors_picks':
        if (editorsPicks.length === 0) return null;
        return (
          <section
            key={sec.id}
            className="rounded-2xl border border-[#E5E7EB] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] p-5 space-y-3.5"
          >
            <h2 className="text-xs font-bold tracking-[0.16em] uppercase text-[#FF7000]">
              {t('home.editorsPicks')}
            </h2>
            <div className="divide-y divide-[#E5E7EB] dark:divide-[#1C3554]">
              {editorsPicks.map((pick) => (
                <Link
                  key={pick.id}
                  href={pick.href}
                  className="group py-3 first:pt-0 last:pb-0 flex items-start gap-3"
                >
                  <div className="w-16 h-12 rounded-lg overflow-hidden shrink-0 bg-slate-100 dark:bg-[#081B32]">
                    <V2ResilientImg
                      src={pick.image}
                      alt={pick.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-v2-serif font-semibold text-sm leading-snug text-[#0B1930] dark:text-white group-hover:text-[#FF7000] line-clamp-2">
                      {pick.title}
                    </h3>
                    {pick.meta && (
                      <p className="text-[11.5px] text-[#64748B] dark:text-slate-400 mt-0.5 truncate">
                        {pick.meta}
                      </p>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        );

      case 'photo_of_the_day':
        if (!photoOfDay) return null;
        return (
          <section
            key={sec.id}
            className="rounded-2xl border border-[#E5E7EB] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] overflow-hidden"
          >
            <div className="px-5 pt-4 pb-2.5 flex items-center justify-between">
              <h2 className="text-xs font-bold tracking-[0.16em] uppercase text-[#FF7000]">
                {t('home.photoOfDay')}
              </h2>
              <Link href={photoOfDay.href || '/gallery'} className="text-[11.5px] font-semibold text-[#64748B] hover:text-[#FF7000]">
                Gallery →
              </Link>
            </div>
            <Link href={photoOfDay.href || '/gallery'} className="block group">
              <div className="aspect-[4/3] w-full bg-[#081B32] overflow-hidden">
                <V2ResilientImg
                  src={photoOfDay.imageUrl}
                  alt={photoOfDay.caption || 'Photo of the Day'}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>
              {(photoOfDay.caption || photoOfDay.captionNe) && (
                <p
                  lang={locale === 'ne' ? 'ne' : undefined}
                  className="px-5 py-3 text-xs leading-relaxed text-[#374151] dark:text-slate-300"
                >
                  {locale === 'ne'
                    ? photoOfDay.captionNe || photoOfDay.caption
                    : photoOfDay.caption}
                </p>
              )}
            </Link>
          </section>
        );

      case 'currently_reading':
        if (!currentlyReading?.visible || !currentlyReading?.title?.trim()) {
          return null;
        }
        return (
          <section
            key={sec.id}
            className="rounded-2xl border border-[#E5E7EB] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] p-5 space-y-3"
          >
            <h2 className="text-xs font-bold tracking-[0.16em] uppercase text-[#FF7000]">
              {t('home.currentlyReading')}
            </h2>
            <div className="flex items-start gap-3">
              {currentlyReading.coverUrl ? (
                <div className="w-12 h-16 rounded-md overflow-hidden shrink-0 bg-[#081B32]">
                  <V2ResilientImg
                    src={currentlyReading.coverUrl}
                    alt={currentlyReading.title}
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <span className="w-10 h-10 rounded-lg bg-[#FFF1E5] dark:bg-[#FF7000]/15 text-[#FF7000] flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5" />
                </span>
              )}
              <div className="min-w-0">
                <p className="font-v2-serif font-bold text-sm text-[#0B1930] dark:text-white leading-snug">
                  {currentlyReading.title}
                </p>
                {currentlyReading.author && (
                  <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
                    {currentlyReading.author}
                  </p>
                )}
                {currentlyReading.note && (
                  <p className="text-xs text-[#374151] dark:text-slate-300 mt-1.5 leading-relaxed">
                    {currentlyReading.note}
                  </p>
                )}
              </div>
            </div>
          </section>
        );

      default:
        return null;
    }
  };

  const renderMainSection = (sec: V2HomeMainSectionConfig) => {
    switch (sec.key) {
      case 'featured_story':
        if (!featuredArticle) return null;
        return (
          <section key={sec.id} className="space-y-4">
            <V2SectionHeading
              title={t('home.featuredStory')}
              actionLabel={t('home.viewAllArticles')}
              actionHref="/articles"
            />
            <Link
              href={`/articles/${featuredArticle.slug}`}
              className="group block rounded-2xl overflow-hidden border border-[#E5E7EB] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] hover:border-[#FF7000]/60 transition-colors"
            >
              <div className="aspect-[16/9] w-full overflow-hidden bg-[#081B32]">
                <V2ResilientImg
                  src={featuredArticle.coverImage}
                  alt={featuredArticle.title}
                  fallbackTitle={featuredArticle.title}
                  loading="eager"
                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                />
              </div>
              <div className="p-5 sm:p-6 space-y-2.5">
                <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                  <span className="text-[#FF7000] font-semibold uppercase tracking-wider">
                    {featuredArticle.category}
                  </span>
                  {featuredArticle.publishedAt && (
                    <>
                      <span className="mx-2" aria-hidden="true">·</span>
                      <span>{featuredArticle.publishedAt}</span>
                    </>
                  )}
                  {featuredArticle.readingTime && (
                    <>
                      <span className="mx-2" aria-hidden="true">·</span>
                      <span>{featuredArticle.readingTime}</span>
                    </>
                  )}
                </p>
                <h3 className="font-v2-serif font-bold text-2xl sm:text-[26px] leading-snug text-[#0B1930] dark:text-white group-hover:text-[#FF7000] transition-colors">
                  {featuredArticle.title}
                </h3>
                <p className="text-sm sm:text-[15px] text-[#374151] dark:text-slate-300 leading-relaxed line-clamp-3">
                  {featuredArticle.excerpt}
                </p>
              </div>
            </Link>
          </section>
        );

      case 'latest_articles':
        if (remainingArticles.length === 0) return null;
        return (
          <section key={sec.id} className="space-y-5 pt-2 border-t border-[#E5E7EB] dark:border-[#1C3554]">
            <V2SectionHeading
              title={t('home.latestArticles')}
              actionLabel={t('home.viewAllArticles')}
              actionHref="/articles"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {remainingArticles.map((art) => (
                <Link key={art.id} href={`/articles/${art.slug}`} className="group flex flex-col">
                  <div className="aspect-[16/10] w-full rounded-xl overflow-hidden bg-slate-100 dark:bg-[#0D223B] mb-3">
                    <V2ResilientImg
                      src={art.coverImage}
                      alt={art.title}
                      fallbackTitle={art.title}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>
                  <p className="text-xs font-medium text-[#64748B] dark:text-slate-400 mb-1">
                    <span className="text-[#FF7000] font-semibold uppercase tracking-wider">{art.category}</span>
                    {art.publishedAt && (
                      <>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{art.publishedAt}</span>
                      </>
                    )}
                  </p>
                  <h3 className="font-v2-serif font-bold text-lg leading-snug text-[#0B1930] dark:text-white group-hover:text-[#FF7000] transition-colors mb-1.5">
                    {art.title}
                  </h3>
                  <p className="text-sm text-[#374151] dark:text-slate-300 line-clamp-2 leading-relaxed">
                    {art.excerpt}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        );

      case 'literature':
        return (
          <section key={sec.id} className="space-y-5 pt-4 border-t border-[#E5E7EB] dark:border-[#1C3554]">
            <V2SectionHeading
              title={t('home.literature')}
              actionLabel={locale === 'ne' ? 'सबै रचना' : 'Explore literature'}
              actionHref="/literature"
            />
            {latestLit.length === 0 ? (
              <p className="text-sm text-[#64748B] dark:text-slate-400 py-3">
                {locale === 'ne' ? 'नयाँ रचनाहरू चाँडै प्रकाशित हुनेछन्।' : 'New poems and literary works will appear here soon.'}
              </p>
            ) : (
              <div className="divide-y divide-[#E5E7EB] dark:divide-[#1C3554] rounded-2xl border border-[#E5E7EB] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] px-5">
                {latestLit.map((item) => (
                  <Link
                    key={item.id}
                    href={`/literature/${item.slug}`}
                    className="group py-4 flex items-center gap-4"
                  >
                    <div className="w-18 h-14 rounded-lg overflow-hidden shrink-0 bg-slate-100 dark:bg-[#081B32]">
                      <V2ResilientImg
                        src={item.coverImage}
                        alt={item.titleNe || item.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-[#FF7000] font-semibold" lang="ne">{item.genre}</p>
                      <h3
                        lang="ne"
                        className="font-v2-serif font-bold text-base text-[#0B1930] dark:text-white group-hover:text-[#FF7000] truncate"
                      >
                        {locale === 'ne' ? item.titleNe || item.title : item.titleNe || item.title}
                      </h3>
                      <p className="text-xs text-[#64748B] dark:text-slate-400 line-clamp-1 mt-0.5">
                        {item.excerpt}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#FF7000] shrink-0 group-hover:translate-x-0.5 transition-transform" />
                  </Link>
                ))}
              </div>
            )}
          </section>
        );

      case 'travel_diaries':
        return (
          <section key={sec.id} className="pt-2">
            <div className="relative rounded-2xl overflow-hidden min-h-[240px] flex items-end bg-[#081B32]">
              <V2ResilientImg
                src={v2Config.assets.travelBanner}
                alt="Travel Diaries"
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#081B32]/92 via-[#081B32]/50 to-[#081B32]/15" />
              <div className="relative z-10 p-6 sm:p-8 max-w-xl space-y-2.5 text-white">
                <p className="text-xs font-bold tracking-[0.18em] text-[#FF9C4D] uppercase">
                  {t('home.travelDiaries')}
                </p>
                <h2 className="font-v2-serif font-bold text-2xl sm:text-3xl leading-tight">
                  {locale === 'ne' ? 'मुस्ताङ र हिमाली यात्रा' : 'Mustang, Kalinchok & Himalayan Trails'}
                </h2>
                <p className="text-sm text-slate-200 leading-relaxed">
                  {locale === 'ne'
                    ? 'उच्च हिमाली भञ्ज्याङ, संस्कृति र सडकका कथाहरू।'
                    : 'Photographic journeys, mountain itineraries and field notes across Nepal.'}
                </p>
                <Link
                  href="/travel"
                  className="inline-flex items-center gap-2 pt-1 text-sm font-semibold text-[#FF9C4D] hover:text-white transition-colors"
                >
                  <span>{t('home.exploreJourneys')}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </section>
        );

      case 'through_my_lens':
        if (galleryPreview.length === 0) return null;
        return (
          <section key={sec.id} className="space-y-5 pt-4 border-t border-[#E5E7EB] dark:border-[#1C3554]">
            <V2SectionHeading
              title={t('home.throughMyLens')}
              actionLabel={t('home.viewGallery')}
              actionHref="/gallery"
            />
            <div className="grid grid-cols-2 gap-4">
              {galleryPreview.map((al) => (
                <Link
                  key={al.id}
                  href={`/gallery/${al.slug}`}
                  className="group relative aspect-[4/3] rounded-xl overflow-hidden bg-[#0D223B]"
                >
                  <V2ResilientImg
                    src={al.coverImage}
                    alt={al.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#081B32]/82 via-transparent to-transparent" />
                  <div className="absolute bottom-3 left-3 right-3 text-white">
                    <p className="text-[11px] uppercase tracking-wider text-[#FF9E44] font-semibold">
                      {al.category}
                    </p>
                    <p className="font-v2-serif font-semibold text-sm truncate">{al.title}</p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        );

      case 'latest_videos':
        if (latestVideos.length === 0) return null;
        return (
          <section key={sec.id} className="space-y-5 pt-4 border-t border-[#E5E7EB] dark:border-[#1C3554]">
            <V2SectionHeading
              title={t('home.latestVideos')}
              actionLabel={locale === 'ne' ? 'सबै भिडियो' : 'Watch all videos'}
              actionHref="/videos"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {latestVideos.map((vid) => (
                <Link
                  key={vid.id}
                  href={`/videos/${vid.slug}`}
                  className="group rounded-xl overflow-hidden border border-[#E5E7EB] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] flex flex-col"
                >
                  <div className="relative aspect-video w-full bg-[#081B32] overflow-hidden">
                    <V2ResilientImg
                      src={vid.thumbnailUrl}
                      alt={vid.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-[#081B32]/35 flex items-center justify-center">
                      <span className="w-11 h-11 rounded-full bg-[#FF7000] text-white flex items-center justify-center shadow-lg">
                        <Play className="w-5 h-5 ml-0.5 fill-white" />
                      </span>
                    </div>
                    {vid.duration && (
                      <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded bg-black/75 text-white text-[11px] tabular-nums">
                        {vid.duration}
                      </span>
                    )}
                  </div>
                  <div className="p-4">
                    <h3 className="font-v2-serif font-bold text-base text-[#0B1930] dark:text-white group-hover:text-[#FF7000] line-clamp-2">
                      {vid.title}
                    </h3>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        );

      case 'newsletter':
        const _newsletterBanner = identity.newsletterBannerUrl;
        return (
          <section
            key={sec.id}
            className="relative overflow-hidden bg-[#FFF1E5]/70 dark:bg-[#0D223B] border border-[#FF7000]/20 dark:border-[#1C3554] rounded-2xl p-6 sm:p-7 space-y-3.5"
          >
            {_newsletterBanner && <div className="hidden" aria-hidden="true" data-banner={_newsletterBanner} />}
            <div className="flex items-center gap-2.5">
              <span className="inline-block w-6 h-[2px] bg-[#FF7000]" aria-hidden="true" />
              <h2 className="font-v2-serif font-bold text-xl sm:text-2xl text-[#0B1930] dark:text-white">
                {t('home.subscribeTitle')}
              </h2>
            </div>
            <p className="text-sm text-[#374151] dark:text-slate-300 leading-relaxed">
              {locale === 'ne'
                ? 'नयाँ लेख, साहित्य, यात्रा कथा र तस्बिरहरू सिधै तपाईंको इमेलमा प्राप्त गर्नुहोस्।'
                : 'New essays, literature, travel stories and photographs sent occasionally to your inbox.'}
            </p>
            <V2InlineNewsletter
              turnstileSiteKey={data.turnstileSiteKey || undefined}
              previewBlocked={previewBlocked}
              compact
            />
          </section>
        );

      default:
        return null;
    }
  };

  return (
    <div>
      {heroEnabled && (
        <V2HeroBanner
          image={v2Config.assets.homepageHero}
          fallbackImage={SALIKRAM_ASSET_URLS.homepage.hero}
          eyebrow={locale === 'ne' ? 'व्यक्तिगत डिजिटल पत्रिका' : 'PERSONAL DIGITAL MAGAZINE'}
          title={identity.displayPersonalName}
          subtitle={
            locale === 'ne'
              ? 'शिक्षा, साहित्य, यात्रा अनुभव र फोटोग्राफीको शांत डिजिटल संग्रह।'
              : identity.introduction
          }
          ctaLabel={locale === 'ne' ? 'लेखहरू पढ्नुहोस्' : 'Read Articles'}
          ctaHref="/articles"
          heightClass="min-h-[300px] sm:min-h-[380px]"
        />
      )}

      {/* Balanced 3-Column Editorial Layout on Wide Desktop, Main-First on Mobile */}
      <div
        className={`max-w-[1520px] mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 gap-8 items-start ${
          showLeftSidebar && showRightSidebar
            ? 'md:grid-cols-12 xl:grid-cols-[minmax(240px,21fr)_minmax(0,55fr)_minmax(270px,24fr)]'
            : showLeftSidebar
              ? 'xl:grid-cols-[minmax(250px,24fr)_minmax(0,76fr)]'
              : showRightSidebar
                ? 'xl:grid-cols-[minmax(0,74fr)_minmax(275px,26fr)]'
                : 'max-w-4xl'
        }`}
      >
        {/* Centre Column — Main Editorial Content (renders FIRST on mobile) */}
        <div
          className={`order-1 min-w-0 space-y-10 ${
            showLeftSidebar && showRightSidebar ? 'md:col-span-12 xl:order-2 xl:col-auto' : 'xl:order-2'
          }`}
        >
          {orderedMainSections.map(renderMainSection)}
        </div>

        {/* Left Sidebar — Personal Corner */}
        {showLeftSidebar && (
          <aside
            aria-label="Personal Corner"
            className="order-2 md:col-span-6 xl:order-1 xl:col-auto min-w-0 space-y-6"
          >
            {orderedLeftSections.map(renderLeftSidebarBlock)}
          </aside>
        )}

        {/* Right Sidebar — Social Media */}
        {showRightSidebar && (
          <aside
            aria-label="Social Media"
            className="order-3 md:col-span-6 xl:order-3 xl:col-auto min-w-0 space-y-6"
          >
            {/* Connect With Me */}
            <section className="rounded-2xl border border-[#E5E7EB] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] p-5 space-y-3.5">
              <h2 className="text-xs font-bold tracking-[0.16em] uppercase text-[#FF7000]">
                {locale === 'ne'
                  ? rightCfg?.connectTitleNe || t('home.connectWithMe')
                  : rightCfg?.connectTitle || t('home.connectWithMe')}
              </h2>
              {visibleSocialHandles.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Social media profiles can be connected in CMS → Social Media.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {visibleSocialHandles.map((soc) => (
                    <a
                      key={soc.id}
                      href={soc.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#1C3554] hover:border-[#FF7000] hover:bg-[#FFF1E5]/40 dark:hover:bg-white/5 text-xs font-medium text-[#0B1930] dark:text-slate-200 transition-colors min-w-0"
                    >
                      <span className="text-[#FF7000] shrink-0">
                        <V2SocialIcon platform={soc.platform} className="w-4 h-4" />
                      </span>
                      <span className="truncate">{soc.label}</span>
                    </a>
                  ))}
                </div>
              )}
            </section>

            {/* Latest From My Socials */}
            <section className="space-y-3.5">
              <h2 className="text-xs font-bold tracking-[0.16em] uppercase text-[#FF7000] px-1">
                {locale === 'ne'
                  ? rightCfg?.latestTitleNe || t('home.latestSocials')
                  : rightCfg?.latestTitle || t('home.latestSocials')}
              </h2>
              {visibleSocialPosts.length === 0 ? (
                <div className="rounded-2xl border border-[#E5E7EB] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] p-5 text-xs text-[#64748B] dark:text-slate-400 leading-relaxed">
                  Paste public YouTube, Instagram, Facebook, TikTok, X, or LinkedIn post links in CMS → Social Media to display curated posts here.
                </div>
              ) : (
                <div className="space-y-4">
                  {visibleSocialPosts.map((post) => (
                    <V2SocialEmbedPostCard key={post.id} post={post} />
                  ))}
                </div>
              )}
            </section>
          </aside>
        )}
      </div>
    </div>
  );
}
