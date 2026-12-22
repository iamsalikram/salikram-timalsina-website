import React, { useMemo, useState } from 'react';
import { ExternalLink, Play, Quote } from 'lucide-react';
import type { SiteSettings } from '../../../shared/types';
import type { SocialPostRecord, V2SiteConfig } from '../../../shared/v2Types';
import { useV2I18n } from '../../i18n/v2I18n';
import {
  V2HeroBanner,
  V2ResilientImg,
  V2SectionHeading,
  V2SocialIcon,
  V2SocialLinksRow,
} from '../components/V2EditorialUI';

const PLATFORMS = ['all', 'instagram', 'youtube', 'tiktok', 'x', 'facebook', 'linkedin'] as const;

export function V2SocialWallPage({
  socialPosts,
  settings,
  v2Config,
}: {
  socialPosts: SocialPostRecord[];
  settings: SiteSettings;
  v2Config: V2SiteConfig;
}) {
  const { locale } = useV2I18n();
  const [platform, setPlatform] = useState<(typeof PLATFORMS)[number]>('all');

  const published = useMemo(
    () => socialPosts.filter((p) => p.status === 'published'),
    [socialPosts]
  );

  const filtered = useMemo(() => {
    if (platform === 'all') return published;
    return published.filter((p) => p.platform === platform);
  }, [published, platform]);

  return (
    <div className="bg-[#FCFBF9] dark:bg-[#071526]">
      <V2HeroBanner
        image={v2Config.assets.socialBanner}
        eyebrow={locale === 'ne' ? 'सामाजिक सञ्जाल' : 'SOCIAL WALL'}
        title={locale === 'ne' ? 'सामाजिक भित्ता' : 'Across Social Media'}
        subtitle={
          locale === 'ne'
            ? 'विभिन्न सामाजिक सञ्जालबाट छानिएका अपडेट, तस्बिर र विचारहरू।'
            : 'Curated snapshots, videos and short notes from across my social channels.'
        }
        heightClass="min-h-[250px] sm:min-h-[300px]"
      />

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <V2SectionHeading
            title={locale === 'ne' ? 'भर्खरका सामाजिक अपडेटहरू' : 'Curated Feed'}
            subtitle={locale === 'ne' ? 'प्रशासकद्वारा चयन गरिएका पोस्टहरू।' : 'Hand-picked updates managed from the CMS.'}
          />
          <V2SocialLinksRow links={settings.socialLinks} size="sm" />
        </div>

        {/* Platform Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {PLATFORMS.map((p) => {
            const label = p === 'all' ? (locale === 'ne' ? 'सबै' : 'All') : p === 'x' ? 'X' : p.charAt(0).toUpperCase() + p.slice(1);
            const active = platform === p;
            return (
              <button
                key={p}
                type="button"
                onClick={() => setPlatform(p)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#FF7000] text-white'
                    : 'bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] text-[#0B1930] dark:text-slate-200 hover:border-[#FF7000]'
                }`}
              >
                {p !== 'all' && <V2SocialIcon platform={p} className="w-3.5 h-3.5" />}
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] p-12 text-center space-y-3">
            <p className="font-v2-serif font-bold text-xl text-[#0B1930] dark:text-white">
              {locale === 'ne' ? 'यस प्लेटफर्ममा अहिले कुनै पोस्ट छैन।' : 'No curated posts published yet.'}
            </p>
            <p className="text-sm text-[#64748B] dark:text-slate-400 max-w-md mx-auto">
              {locale === 'ne'
                ? 'नयाँ सामाजिक पोस्टहरू प्रशासक कन्सोलको Social Wall खण्डबाट थप्न सकिन्छ।'
                : 'Follow directly using the links above or add curated posts inside Admin → Social Wall.'}
            </p>
            <div className="flex justify-center pt-2">
              <V2SocialLinksRow links={settings.socialLinks} />
            </div>
          </div>
        ) : (
          <div className="columns-1 sm:columns-2 lg:columns-3 gap-6 space-y-6">
            {filtered.map((post) => (
              <article
                key={post.id}
                className="break-inside-avoid rounded-2xl overflow-hidden bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] shadow-xs hover:shadow-md transition-shadow"
              >
                <div className="px-4 py-3 flex items-center justify-between gap-2 border-b border-[#F3F4F6] dark:border-[#1C3554]">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-7 h-7 rounded-full bg-[#FFF1E5] dark:bg-[#FF7000]/15 text-[#FF7000] flex items-center justify-center shrink-0">
                      <V2SocialIcon platform={post.platform} className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0B1930] dark:text-white capitalize truncate">
                        {post.platform === 'x' ? 'X' : post.platform}
                      </p>
                      <p className="text-[11px] text-[#64748B] dark:text-slate-400 truncate">{post.handle}</p>
                    </div>
                  </div>
                  {post.postedAt && (
                    <span className="text-[11px] text-[#64748B] dark:text-slate-400 shrink-0">{post.postedAt.slice(0, 10)}</span>
                  )}
                </div>

                {post.mediaUrl && (
                  <div className="relative aspect-[4/3] overflow-hidden bg-[#081B32]">
                    <V2ResilientImg
                      src={post.mediaUrl}
                      alt={post.caption.slice(0, 60) || post.platform}
                      className="w-full h-full object-cover"
                    />
                    {post.postType === 'video' && (
                      <span className="absolute inset-0 flex items-center justify-center bg-black/25">
                        <span className="w-12 h-12 rounded-full bg-[#FF7000] text-white flex items-center justify-center shadow-lg">
                          <Play className="w-5 h-5 ml-0.5" fill="currentColor" />
                        </span>
                      </span>
                    )}
                  </div>
                )}

                <div className="p-4 space-y-3">
                  {post.postType === 'quote' && !post.mediaUrl && (
                    <Quote className="w-5 h-5 text-[#FF7000]" />
                  )}
                  <p
                    className={`text-sm leading-relaxed ${
                      post.postType === 'quote' && !post.mediaUrl
                        ? 'font-v2-serif italic text-base text-[#0B1930] dark:text-white'
                        : 'text-[#374151] dark:text-slate-300'
                    }`}
                  >
                    {post.caption}
                  </p>
                  <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                    <span className="text-[#64748B] dark:text-slate-400">{post.likesLabel || ''}</span>
                    {post.postUrl && /^https?:\/\//i.test(post.postUrl) && (
                      <a
                        href={post.postUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#FF7000] hover:text-[#DE5800]"
                      >
                        <span>{locale === 'ne' ? 'हेर्नुहोस्' : 'View post'}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
