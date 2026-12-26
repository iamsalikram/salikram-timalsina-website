import React from 'react';
import { ArrowRight, Download, FileText, Play } from 'lucide-react';
import type { PublicBootstrapData } from '../../api';
import type { LiteratureWorkRecord, V2HomeSectionConfig, V2SiteConfig } from '../../../shared/v2Types';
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
} from '../components/V2EditorialUI';

export function V2HomePage({
  data,
  v2Config,
  literature,
  previewBlocked = false,
}: {
  data: PublicBootstrapData;
  v2Config: V2SiteConfig;
  literature: LiteratureWorkRecord[];
  previewBlocked?: boolean;
}) {
  const { locale, t } = useV2I18n();
  const identity = resolveSiteIdentity(v2Config, undefined, locale);
  const orderedSections: V2HomeSectionConfig[] = [...(v2Config.homeSections || [])]
    .filter((s) => s.visible)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const latestArticles = data.articles.slice(0, 3);
  const latestLit = literature.slice(0, 4);
  const galleryPreview = data.albums.slice(0, 4);
  const videoPreview = data.videos[0];
  const docsPreview = data.documents.slice(0, 4);

  const renderSection = (sec: V2HomeSectionConfig) => {
    switch (sec.key) {
      case 'hero':
        return (
          <V2HeroBanner
            key={sec.id}
            image={v2Config.assets.homepageHero}
            fallbackImage={SALIKRAM_ASSET_URLS.homepage.hero}
            eyebrow={locale === 'ne' ? 'व्यक्तिगत डिजिटल स्पेस' : 'PERSONAL DIGITAL SPACE'}
            title={identity.displayPersonalName}
            subtitle={
              locale === 'ne'
                ? 'शिक्षा, साहित्य, यात्रा अनुभव र हिमाली फोटोग्राफीको संगम।'
                : identity.introduction
            }
            ctaLabel={locale === 'ne' ? 'लेखहरू पढ्नुहोस्' : 'Read latest articles'}
            ctaHref="/articles"
            heightClass="min-h-[380px] sm:min-h-[480px]"
          />
        );

      case 'latest_publications':
        if (latestArticles.length === 0) return null;
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
            <V2SectionHeading
              title={t('home.latestPublications')}
              actionLabel={t('home.viewAllArticles')}
              actionHref="/articles"
              className="mb-8"
            />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {latestArticles.map((art) => (
                <Link key={art.id} href={`/articles/${art.slug}`} className="group flex flex-col">
                  <div className="aspect-[16/10] w-full rounded-xl overflow-hidden bg-slate-100 dark:bg-[#0D223B] mb-4">
                    <V2ResilientImg
                      src={art.coverImage}
                      alt={art.title}
                      fallbackTitle={art.title}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>
                  <p className="text-xs font-medium text-[#64748B] dark:text-slate-400 mb-1.5">
                    <span className="text-[#FF7000] font-semibold uppercase tracking-wider">{art.category}</span>
                    <span className="mx-2" aria-hidden="true">·</span>
                    <span>{art.publishedAt || 'Recent'}</span>
                  </p>
                  <h3 className="font-v2-serif font-bold text-xl leading-snug text-[#0B1930] dark:text-white group-hover:text-[#FF7000] transition-colors mb-2">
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

      case 'literature_about':
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-[#E5E7EB] dark:border-[#1C3554]">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
              <div className="lg:col-span-6 space-y-6">
                <V2SectionHeading
                  title={t('home.literature')}
                  actionLabel={locale === 'ne' ? 'सबै रचना' : 'Explore literature'}
                  actionHref="/literature"
                />
                {latestLit.length === 0 ? (
                  <p className="text-sm text-[#64748B] dark:text-slate-400 py-6">
                    {locale === 'ne' ? 'नयाँ रचनाहरू चाँडै प्रकाशित हुनेछन्।' : 'New poems and essays will be published soon.'}
                  </p>
                ) : (
                  <div className="divide-y divide-[#E5E7EB] dark:divide-[#1C3554]">
                    {latestLit.map((item) => (
                      <Link
                        key={item.id}
                        href={`/literature/${item.slug}`}
                        className="group py-4 flex items-center gap-4 hover:bg-[#FFF1E5]/40 dark:hover:bg-white/5 -mx-2 px-2 rounded-lg transition-colors"
                      >
                        <div className="w-20 h-14 rounded-lg overflow-hidden shrink-0 bg-slate-100 dark:bg-[#0D223B]">
                          <V2ResilientImg src={item.coverImage} alt={item.titleNe || item.title} className="w-full h-full object-cover" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs text-[#FF7000] font-semibold" lang="ne">{item.genre}</p>
                          <h3 className="font-v2-serif font-bold text-base text-[#0B1930] dark:text-white group-hover:text-[#FF7000] truncate">
                            {locale === 'ne' ? item.titleNe || item.title : item.titleNe || item.title}
                          </h3>
                          <p className="text-xs text-[#64748B] dark:text-slate-400 line-clamp-1">{item.excerpt}</p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#FF7000] shrink-0 group-hover:translate-x-0.5 transition-transform" />
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-6 lg:border-l lg:border-[#E5E7EB] lg:dark:border-[#1C3554] lg:pl-12 space-y-5">
                <V2SectionHeading title={t('home.aboutMe')} />
                <div className="flex flex-col sm:flex-row items-start gap-6">
                  <div className="w-36 h-44 rounded-xl overflow-hidden shrink-0 bg-[#0D223B] shadow-sm">
                    <V2ResilientImg
                      src={identity.homepagePortraitUrl}
                      alt={identity.displayPersonalName}
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                  <div className="space-y-3 min-w-0">
                    <p
                      lang={locale === 'ne' ? 'ne' : undefined}
                      className="text-sm sm:text-[15px] leading-relaxed text-[#374151] dark:text-slate-300"
                    >
                      {locale === 'ne' ? v2Config.about.bioNe : v2Config.about.bio}
                    </p>
                    <V2Signature
                      customUrl={identity.signatureUrl}
                      name={identity.displayPersonalName}
                      color="currentColor"
                      className="w-32 h-9 text-[#081B32] dark:text-white opacity-85"
                    />
                    <Link
                      href="/about"
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#FF7000] hover:text-[#DE5800]"
                    >
                      <span>{t('home.readMoreAboutMe')}</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </section>
        );

      case 'travel_banner':
        return (
          <section key={sec.id} className="my-6">
            <V2HeroBanner
              image={v2Config.assets.travelBanner}
              eyebrow={t('home.travelDiaries')}
              title={locale === 'ne' ? 'मुस्ताङ र हिमाली यात्रा' : 'Mustang & Beyond'}
              subtitle={
                locale === 'ne'
                  ? 'उच्च हिमाली भञ्ज्याङ, संस्कृति र सडकका कथाहरू।'
                  : 'Field notes, mountain routes and stories gathered across Nepal.'
              }
              ctaLabel={t('home.exploreJourneys')}
              ctaHref="/travel"
              heightClass="min-h-[280px] sm:min-h-[340px]"
            />
          </section>
        );

      case 'through_my_lens':
        if (galleryPreview.length === 0 && !videoPreview) return null;
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
            <V2SectionHeading
              title={t('home.throughMyLens')}
              actionLabel={t('home.viewGallery')}
              actionHref="/gallery"
              className="mb-8"
            />
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {galleryPreview.slice(0, videoPreview ? 3 : 4).map((al) => (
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
                  <div className="absolute inset-0 bg-gradient-to-t from-[#081B32]/80 via-transparent to-transparent" />
                  <div className="absolute bottom-3 left-3 right-3 text-white">
                    <p className="text-[11px] uppercase tracking-wider text-[#FF9E44] font-semibold">{al.category}</p>
                    <p className="font-v2-serif font-semibold text-sm truncate">{al.title}</p>
                  </div>
                </Link>
              ))}
              {videoPreview && (
                <Link
                  href={`/videos/${videoPreview.slug}`}
                  className="group relative aspect-[4/3] rounded-xl overflow-hidden bg-[#0D223B]"
                >
                  <V2ResilientImg
                    src={videoPreview.thumbnailUrl}
                    alt={videoPreview.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-[#081B32]/40 flex items-center justify-center">
                    <span className="w-11 h-11 rounded-full bg-[#FF7000] text-white flex items-center justify-center shadow-lg">
                      <Play className="w-5 h-5 ml-0.5 fill-white" />
                    </span>
                  </div>
                  <span className="absolute bottom-3 right-3 px-2 py-0.5 rounded bg-black/75 text-white text-[11px] tabular-nums">
                    {videoPreview.duration}
                  </span>
                </Link>
              )}
            </div>
          </section>
        );

      case 'resources_newsletter':
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-[#E5E7EB] dark:border-[#1C3554]">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
              <div className="lg:col-span-7 space-y-5">
                <V2SectionHeading
                  title={t('home.learningResources')}
                  actionLabel={t('home.browseResources')}
                  actionHref="/resources"
                />
                {docsPreview.length === 0 ? (
                  <p className="text-sm text-[#64748B] dark:text-slate-400 py-4">
                    {locale === 'ne' ? 'अध्ययन सामग्री चाँडै थपिनेछ।' : 'Study materials and downloads will appear here once published.'}
                  </p>
                ) : (
                  <div className="divide-y divide-[#E5E7EB] dark:divide-[#1C3554]">
                    {docsPreview.map((doc) => (
                      <div key={doc.id} className="py-3.5 flex items-center justify-between gap-4">
                        <Link href={`/documents/${doc.slug}`} className="flex items-center gap-3 min-w-0 group">
                          <span className="w-10 h-10 rounded-lg bg-[#FFF1E5] dark:bg-[#FF7000]/15 text-[#FF7000] flex items-center justify-center shrink-0">
                            <FileText className="w-5 h-5" />
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-[#0B1930] dark:text-white group-hover:text-[#FF7000] truncate">
                              {doc.title}
                            </p>
                            <p className="text-xs text-[#64748B] dark:text-slate-400 tabular-nums">
                              {doc.fileType} · {doc.fileSize}
                            </p>
                          </div>
                        </Link>
                        <a
                          href={`/api/documents/${encodeURIComponent(doc.slug)}/download`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[#FF7000] text-[#FF7000] hover:bg-[#FF7000] hover:text-white text-xs font-semibold shrink-0 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{t('common.download')}</span>
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 relative overflow-hidden bg-[#FFF1E5]/70 dark:bg-[#0D223B] border border-[#FF7000]/20 dark:border-[#1C3554] rounded-2xl p-6 sm:p-8 space-y-4">
                {identity.newsletterBannerUrl && (
                  <>
                    <img
                      src={identity.newsletterBannerUrl}
                      alt={v2Config.imageFraming?.newsletterBanner?.altText || ''}
                      aria-hidden={v2Config.imageFraming?.newsletterBanner?.altText ? undefined : true}
                      className="absolute inset-0 w-full h-full object-cover"
                      style={{
                        objectPosition: `${v2Config.imageFraming?.newsletterBanner?.focalX ?? 50}% ${v2Config.imageFraming?.newsletterBanner?.focalY ?? 50}%`,
                      }}
                      onError={(e) => {
                        const el = e.currentTarget;
                        if (el.dataset.fb !== '1' && identity.newsletterBannerUrl !== SALIKRAM_ASSET_URLS.homepage.newsletter) {
                          el.dataset.fb = '1';
                          el.src = SALIKRAM_ASSET_URLS.homepage.newsletter;
                          return;
                        }
                        el.style.display = 'none';
                      }}
                    />
                    <div
                      className="absolute inset-0 bg-gradient-to-br from-[#FFF8F2]/92 via-[#FFF1E5]/88 to-[#FFF1E5]/82 dark:from-[#081B32]/92 dark:via-[#0D223B]/88 dark:to-[#081B32]/84"
                      aria-hidden="true"
                    />
                  </>
                )}
                <div className="relative z-10 space-y-4">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-block w-6 h-[2px] bg-[#FF7000]" aria-hidden="true" />
                    <h2 className="font-v2-serif font-bold text-2xl text-[#0B1930] dark:text-white">
                      {t('home.subscribeTitle')}
                    </h2>
                  </div>
                  <p className="text-sm text-[#374151] dark:text-slate-300 leading-relaxed">
                    {t('home.subscribeSubtitle')}
                  </p>
                  <V2InlineNewsletter
                    turnstileSiteKey={data.turnstileSiteKey || undefined}
                    previewBlocked={previewBlocked}
                    compact
                  />
                </div>
              </div>
            </div>
          </section>
        );

      default:
        return null;
    }
  };

  return <div>{orderedSections.map(renderSection)}</div>;
}
