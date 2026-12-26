import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Maximize2, X } from 'lucide-react';
import type { PublicBootstrapData } from '../../api';
import type { V2SiteConfig } from '../../../shared/v2Types';
import { SALIKRAM_ASSET_URLS } from '../../../shared/salikramTemplateAssets';
import { useV2I18n } from '../../i18n/v2I18n';
import { Link } from '../../router';
import { V2HeroBanner, V2ResilientImg, V2SectionHeading } from '../components/V2EditorialUI';

export function V2PhotographyPage({
  data,
  v2Config,
  albumSlug,
}: {
  data: PublicBootstrapData;
  v2Config: V2SiteConfig;
  albumSlug?: string;
}) {
  const { t } = useV2I18n();
  const [filter, setFilter] = useState('All');
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const allPhotos = useMemo(() => {
    const out: Array<{ id: string; title: string; caption?: string; category: string; imageUrl: string; albumTitle: string }> = [];
    for (const al of data.albums) {
      if (albumSlug && al.slug !== albumSlug) continue;
      if (Array.isArray(al.photos) && al.photos.length > 0) {
        for (const ph of al.photos) {
          out.push({
            id: ph.id,
            title: ph.title || al.title,
            caption: ph.caption || al.description,
            category: al.category || 'Landscape',
            imageUrl: ph.imageUrl,
            albumTitle: al.title,
          });
        }
      } else if (al.coverImage) {
        out.push({
          id: al.id,
          title: al.title,
          caption: al.description,
          category: al.category || 'Landscape',
          imageUrl: al.coverImage,
          albumTitle: al.title,
        });
      }
    }
    return out;
  }, [data.albums, albumSlug]);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(allPhotos.map((p) => p.category).filter(Boolean)))],
    [allPhotos]
  );

  const visiblePhotos = useMemo(
    () => (filter === 'All' ? allPhotos : allPhotos.filter((p) => p.category === filter)),
    [allPhotos, filter]
  );

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight') setLightboxIdx((i) => (i === null ? null : (i + 1) % visiblePhotos.length));
      if (e.key === 'ArrowLeft') setLightboxIdx((i) => (i === null ? null : (i - 1 + visiblePhotos.length) % visiblePhotos.length));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx, visiblePhotos.length]);

  const activePhoto = lightboxIdx !== null ? visiblePhotos[lightboxIdx] : null;

  return (
    <div className="bg-[#081B32] sm:bg-[#FCFBF9] sm:dark:bg-[#071526] text-white sm:text-[#0B1930] sm:dark:text-slate-100">
      <V2HeroBanner
        image={v2Config.assets.photographyBanner}
        fallbackImage={SALIKRAM_ASSET_URLS.banners.photography}
        eyebrow="PHOTOGRAPHY"
        title={t('photos.title')}
        subtitle="Light, landscapes, portraits and everyday moments across Nepal."
        heightClass="min-h-[250px] sm:min-h-[300px]"
      />

      {/* Horizontal Scrollable Filter Pills */}
      <div className="border-b border-white/10 sm:border-[#E5E7EB] sm:dark:border-[#1C3554] bg-[#0B1E35] sm:bg-white sm:dark:bg-[#0B1E35]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex items-center sm:justify-center gap-2 overflow-x-auto no-scrollbar">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                filter === cat
                  ? 'bg-[#FF7000] text-white'
                  : 'text-slate-300 sm:text-[#374151] sm:dark:text-slate-300 hover:bg-white/10 sm:hover:bg-[#FFF1E5] sm:dark:hover:bg-white/10'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-12">
        {/* Asymmetric Mosaic (2-col mobile matching 16-Mobile-Views, rich editorial grid desktop) */}
        {visiblePhotos.length === 0 ? (
          <div className="rounded-2xl border border-[#E5E7EB] dark:border-[#1C3554] bg-white/60 dark:bg-[#0D223B]/60 px-6 py-14 text-center">
            <p className="text-sm text-[#64748B] dark:text-slate-400">
              {v2Config.emptyStates?.photography || 'New photographs will appear here soon.'}
            </p>
          </div>
        ) : (
          <div className="columns-2 md:columns-3 gap-4 space-y-4">
            {visiblePhotos.map((ph, idx) => (
              <div
                key={ph.id}
                className="relative group break-inside-avoid rounded-xl overflow-hidden bg-[#0D223B] cursor-pointer"
                onClick={() => setLightboxIdx(idx)}
              >
                <V2ResilientImg
                  src={ph.imageUrl}
                  alt={ph.title}
                  className={`w-full object-cover group-hover:scale-[1.03] transition-transform duration-300 ${
                    idx % 4 === 0 ? 'aspect-[3/4]' : 'aspect-[4/3]'
                  }`}
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#081B32]/90 via-[#081B32]/40 to-transparent p-3 opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-between gap-2 text-white">
                  <div className="min-w-0">
                    <p className="font-v2-serif font-semibold text-sm truncate">{ph.title}</p>
                    <p className="text-[11px] text-slate-300 truncate">{ph.category}</p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Expand ${ph.title}`}
                    className="p-1.5 rounded-lg bg-white/15 hover:bg-[#FF7000] transition-colors shrink-0"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {(v2Config.assets.cultureGalleryPhotoUrl || v2Config.assets.mountainGalleryPhotoUrl) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-6 border-t border-white/10 sm:border-[#E5E7EB] sm:dark:border-[#1C3554]">
            {v2Config.assets.cultureGalleryPhotoUrl && (
              <Link href="/gallery/kalinchok-january-2026" className="group rounded-2xl overflow-hidden bg-[#0D223B] sm:bg-white sm:dark:bg-[#0D223B] border border-white/10 sm:border-[#E5E7EB] sm:dark:border-[#1C3554]">
                <div className="aspect-[16/10] w-full overflow-hidden">
                  <V2ResilientImg
                    src={v2Config.assets.cultureGalleryPhotoUrl}
                    alt={v2Config.imageFraming?.cultureGalleryPhotoUrl?.altText || 'A bell suspended against distant hills'}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="p-4">
                  <p className="text-xs font-semibold text-[#FF7000] uppercase tracking-wider">Culture Highlight · Kalinchok</p>
                  <p className="font-v2-serif font-semibold text-base mt-0.5">School visit to Kalinchok, 17–18 January 2026</p>
                </div>
              </Link>
            )}
            {v2Config.assets.mountainGalleryPhotoUrl && (
              <Link href="/gallery/on-the-way-to-mustang-2020" className="group rounded-2xl overflow-hidden bg-[#0D223B] sm:bg-white sm:dark:bg-[#0D223B] border border-white/10 sm:border-[#E5E7EB] sm:dark:border-[#1C3554]">
                <div className="aspect-[16/10] w-full overflow-hidden">
                  <V2ResilientImg
                    src={v2Config.assets.mountainGalleryPhotoUrl}
                    alt={v2Config.imageFraming?.mountainGalleryPhotoUrl?.altText || 'Snow and clouds above a wooded valley'}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="p-4">
                  <p className="text-xs font-semibold text-[#FF7000] uppercase tracking-wider">Mountain Highlight · On the way to Mustang</p>
                  <p className="font-v2-serif font-semibold text-base mt-0.5">Grade 12 tour, on the way to Mustang, March 2020</p>
                </div>
              </Link>
            )}
          </div>
        )}

        {/* Photo Albums Strip */}
        {data.albums.length > 0 && (
          <div className="space-y-6 pt-8 border-t border-white/10 sm:border-[#E5E7EB] sm:dark:border-[#1C3554]">
            <V2SectionHeading title={t('photos.albums')} />
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              {data.albums.slice(0, 5).map((al) => (
                <Link key={al.id} href={`/gallery/${al.slug}`} className="group space-y-2">
                  <div className="aspect-[4/3] rounded-xl overflow-hidden bg-[#0D223B]">
                    <V2ResilientImg
                      src={al.coverImage}
                      alt={al.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <p className="font-v2-serif font-semibold text-sm truncate group-hover:text-[#FF7000]">{al.title}</p>
                  <p className="text-xs text-slate-400 tabular-nums">{al.photoCount || 0} photos</p>
                </Link>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Dark Immersive Lightbox */}
      {activePhoto && lightboxIdx !== null && (
        <div
          className="fixed inset-0 z-50 bg-[#040E1A]/95 backdrop-blur-sm flex flex-col justify-between p-4 sm:p-6 text-white"
          role="dialog"
          aria-modal="true"
          aria-label={activePhoto.title}
        >
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="font-v2-serif font-bold text-lg truncate">{activePhoto.title}</p>
              <p className="text-xs text-slate-300">{activePhoto.albumTitle} · {lightboxIdx + 1} / {visiblePhotos.length}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={activePhoto.imageUrl}
                download
                className="p-2 rounded-lg bg-white/10 hover:bg-[#FF7000] transition-colors"
                aria-label="Download photo"
              >
                <Download className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={() => setLightboxIdx(null)}
                aria-label="Close lightbox"
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="relative flex-1 flex items-center justify-center my-4 min-h-0">
            <button
              type="button"
              onClick={() => setLightboxIdx((lightboxIdx - 1 + visiblePhotos.length) % visiblePhotos.length)}
              aria-label="Previous photo"
              className="absolute left-2 sm:left-4 p-2.5 rounded-full bg-black/50 hover:bg-[#FF7000] transition-colors"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
            <img
              src={activePhoto.imageUrl}
              alt={activePhoto.title}
              referrerPolicy="no-referrer"
              onError={(e) => {
                const el = e.currentTarget;
                if (el.dataset.fb !== '1') {
                  el.dataset.fb = '1';
                  el.src = SALIKRAM_ASSET_URLS.banners.photography;
                }
              }}
              className="max-h-full max-w-full object-contain rounded-lg"
            />
            <button
              type="button"
              onClick={() => setLightboxIdx((lightboxIdx + 1) % visiblePhotos.length)}
              aria-label="Next photo"
              className="absolute right-2 sm:right-4 p-2.5 rounded-full bg-black/50 hover:bg-[#FF7000] transition-colors"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>

          {activePhoto.caption && (
            <p className="text-center text-sm text-slate-300 max-w-2xl mx-auto">{activePhoto.caption}</p>
          )}
        </div>
      )}
    </div>
  );
}
