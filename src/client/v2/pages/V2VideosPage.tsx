import React, { useMemo, useState } from 'react';
import { ExternalLink, Play, Share2 } from 'lucide-react';
import type { PublicBootstrapData } from '../../api';
import type { VideoRecord } from '../../../shared/types';
import type { V2SiteConfig } from '../../../shared/v2Types';
import { SALIKRAM_ASSET_URLS } from '../../../shared/salikramTemplateAssets';
import { useV2I18n } from '../../i18n/v2I18n';
import { V2HeroBanner, V2ResilientImg, V2SectionHeading } from '../components/V2EditorialUI';

function getYoutubeEmbed(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.replace('/', '');
      return id ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=1` : null;
    }
    if (u.hostname.includes('youtube.com')) {
      const id = u.searchParams.get('v');
      return id ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=1` : null;
    }
  } catch {
    return null;
  }
  return null;
}

export function V2VideosPage({
  data,
  v2Config,
  videoSlug,
}: {
  data: PublicBootstrapData;
  v2Config: V2SiteConfig;
  videoSlug?: string;
}) {
  const { t } = useV2I18n();
  const [platform, setPlatform] = useState('All');
  const [playing, setPlaying] = useState(false);

  const initialVideo =
    (videoSlug && data.videos.find((v) => v.slug === videoSlug)) || data.videos[0] || null;
  const [activeVideo, setActiveVideo] = useState<VideoRecord | null>(initialVideo);

  const platforms = ['All', 'YouTube', 'Reels', 'TikTok', 'Films'];

  const filtered = useMemo(() => {
    if (platform === 'All') return data.videos;
    const p = platform.toLowerCase();
    return data.videos.filter(
      (v) => v.category.toLowerCase().includes(p) || v.sourceType.toLowerCase().includes(p)
    );
  }, [data.videos, platform]);

  const current = activeVideo || filtered[0] || data.videos[0] || null;
  const embedUrl = current ? getYoutubeEmbed(current.sourceUrl) : null;

  return (
    <div className="bg-[#081B32] text-white min-h-screen">
      <V2HeroBanner
        image={v2Config.assets.videosBanner}
        fallbackImage={SALIKRAM_ASSET_URLS.banners.videos}
        eyebrow={t('videos.eyebrow')}
        title={t('videos.title')}
        subtitle="Visual stories, travel films and educational talks captured across Nepal."
        heightClass="min-h-[240px] sm:min-h-[290px]"
      />

      {/* Platform Filter Pills */}
      <div className="border-b border-white/10 bg-[#0A1F38]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center gap-2 overflow-x-auto no-scrollbar">
          {platforms.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPlatform(p)}
              className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                platform === p ? 'bg-[#FF7000] text-white' : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-14">
        {!current ? (
          <div className="rounded-2xl border border-white/10 bg-white/5 px-6 py-14 text-center">
            <p className="text-sm text-slate-300">
              {v2Config.emptyStates?.videos || 'No videos published yet.'}
            </p>
          </div>
        ) : (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Featured 16:9 Lazy Player */}
            <div className="lg:col-span-8 space-y-4">
              <div className="relative aspect-video rounded-2xl overflow-hidden bg-black border border-white/10">
                {playing && embedUrl ? (
                  <iframe
                    src={embedUrl}
                    title={current.title}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="w-full h-full border-0"
                  />
                ) : current.sourceType === 'mp4' ? (
                  <video
                    src={current.sourceUrl}
                    poster={current.thumbnailUrl || SALIKRAM_ASSET_URLS.banners.videos}
                    controls
                    playsInline
                    preload="none"
                    className="w-full h-full object-contain bg-black"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setPlaying(true)}
                    className="group relative w-full h-full text-left"
                    aria-label={`Play ${current.title}`}
                  >
                    <V2ResilientImg src={current.thumbnailUrl} alt={current.title} className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-[#081B32]/40 flex items-center justify-center">
                      <span className="w-16 h-16 rounded-full bg-[#FF7000] group-hover:scale-105 text-white flex items-center justify-center shadow-2xl transition-transform">
                        <Play className="w-7 h-7 ml-1 fill-white" />
                      </span>
                    </div>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5 max-w-2xl">
                  <p className="text-xs font-semibold text-[#FF7000] uppercase tracking-wider">
                    {current.category} · {current.duration}
                    {current.views > 0 ? ` · ${current.views.toLocaleString()} views` : ''}
                  </p>
                  <h2 className="font-v2-serif font-bold text-2xl sm:text-3xl text-white">{current.title}</h2>
                  <p className="text-sm text-slate-300 leading-relaxed">{current.description}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => navigator.clipboard?.writeText(window.location.href)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold"
                  >
                    <Share2 className="w-3.5 h-3.5" /> Share
                  </button>
                  {current.sourceUrl && (
                    <a
                      href={current.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF7000] hover:bg-[#DE5800] text-white text-xs font-semibold"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Watch Source
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* Dark Playlist Panel */}
            <aside className="lg:col-span-4 rounded-2xl bg-[#0D223B] border border-white/10 overflow-hidden">
              <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
                <h3 className="font-v2-serif font-bold text-base">Playlist</h3>
                <span className="text-xs text-slate-400 tabular-nums">{data.videos.length} videos</span>
              </div>
              <div className="divide-y divide-white/10 max-h-[430px] overflow-y-auto">
                {data.videos.map((v, idx) => {
                  const active = current.id === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        setActiveVideo(v);
                        setPlaying(false);
                      }}
                      className={`w-full text-left p-3 flex items-center gap-3 transition-colors ${
                        active ? 'bg-[#FF7000]/18 border-l-2 border-[#FF7000]' : 'hover:bg-white/5'
                      }`}
                    >
                      <span className="text-xs text-slate-400 w-4 tabular-nums shrink-0">{idx + 1}</span>
                      <div className="w-20 h-12 rounded-md overflow-hidden shrink-0 bg-black">
                        <V2ResilientImg src={v.thumbnailUrl} alt={v.title} className="w-full h-full object-cover" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className={`text-xs font-semibold line-clamp-2 ${active ? 'text-[#FF9E44]' : 'text-white'}`}>
                          {v.title}
                        </p>
                        <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">{v.duration}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>
          </section>
        )}

        {/* Landscape Videos 3-Col */}
        {filtered.length > 0 && (
          <section className="space-y-6">
            <V2SectionHeading title={t('videos.landscape')} dark />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {filtered.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setActiveVideo(v);
                    setPlaying(false);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="text-left group space-y-2.5"
                >
                  <div className="relative aspect-video rounded-xl overflow-hidden bg-black">
                    <V2ResilientImg src={v.thumbnailUrl} alt={v.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                    <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/80 text-[11px] tabular-nums">
                      {v.duration}
                    </span>
                  </div>
                  <h3 className="font-v2-serif font-semibold text-base group-hover:text-[#FF7000] line-clamp-2">{v.title}</h3>
                  <p className="text-xs text-slate-400">{v.category}</p>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
