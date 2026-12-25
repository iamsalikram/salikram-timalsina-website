import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Download,
  Heart,
  Share2,
} from 'lucide-react';
import type { LiteratureWorkRecord, V2SiteConfig } from '../../../shared/v2Types';
import { resolveSiteIdentity } from '../../../shared/v2Identity';
import { likeLiteratureWork } from '../../v2Api';
import { useV2I18n } from '../../i18n/v2I18n';
import { Link } from '../../router';
import { V2ResilientImg, V2SectionHeading } from '../components/V2EditorialUI';

const GENRES = ['सबै', 'कविता', 'गजल', 'मुक्तक', 'कथा', 'निबन्ध', 'लघुकथा', 'संस्मरण', 'विचार', 'उद्धरण'];

function downloadQuoteCardPng(title: string, quoteText: string, authorName: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1080;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Warm parchment Himalayan gradient
  const grad = ctx.createLinearGradient(0, 0, 1080, 1080);
  grad.addColorStop(0, '#FCFBF9');
  grad.addColorStop(1, '#FFF1E5');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1080, 1080);

  // Outer fine frame
  ctx.strokeStyle = '#FF7000';
  ctx.lineWidth = 4;
  ctx.strokeRect(56, 56, 968, 968);

  // Decorative top rule
  ctx.fillStyle = '#FF7000';
  ctx.fillRect(120, 160, 80, 5);

  ctx.fillStyle = '#0B1930';
  ctx.font = 'bold 42px Georgia, serif';
  ctx.fillText(title, 120, 235);

  // Quote lines
  ctx.font = 'italic 38px Georgia, serif';
  ctx.fillStyle = '#1E293B';
  const lines = quoteText.split('\n').flatMap((line) => {
    const words = line.split(' ');
    const out: string[] = [];
    let cur = '';
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(test).width > 820) {
        if (cur) out.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    }
    if (cur) out.push(cur);
    return out;
  });

  let y = 390;
  for (const ln of lines.slice(0, 10)) {
    ctx.fillText(ln, 120, y);
    y += 62;
  }

  ctx.fillStyle = '#FF7000';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText(`— ${authorName}`, 120, 920);

  ctx.fillStyle = '#64748B';
  ctx.font = '24px sans-serif';
  ctx.fillText('salikramtimalsina.com.np', 120, 968);

  const a = document.createElement('a');
  a.download = `${title.replace(/\s+/g, '-').toLowerCase()}-quote.png`;
  a.href = canvas.toDataURL('image/png');
  a.click();
}

export function V2LiteraturePage({
  v2Config,
  items,
  activeSlug,
  previewBlocked = false,
}: {
  v2Config: V2SiteConfig;
  items: LiteratureWorkRecord[];
  activeSlug?: string;
  previewBlocked?: boolean;
}) {
  const { t, locale } = useV2I18n();
  const [genre, setGenre] = useState('सबै');
  const [fontScale, setFontScale] = useState(1);
  const [likedSlugs, setLikedSlugs] = useState<string[]>([]);
  const [savedSlugs, setSavedSlugs] = useState<string[]>(() => {
    try {
      return JSON.parse(window.localStorage.getItem('st_v2_saved_lit') || '[]');
    } catch {
      return [];
    }
  });

  const activeWork = activeSlug ? items.find((i) => i.slug === activeSlug) : null;
  const featured = items.find((i) => i.featured) || items[0];

  const filtered = useMemo(() => {
    if (genre === 'सबै') return items;
    return items.filter((i) => i.genre === genre);
  }, [items, genre]);

  const handleLike = async (slug: string) => {
    if (likedSlugs.includes(slug)) return;
    setLikedSlugs((prev) => [...prev, slug]);
    if (!previewBlocked) {
      await likeLiteratureWork(slug).catch(() => {});
    }
  };

  const toggleSave = (slug: string) => {
    const next = savedSlugs.includes(slug) ? savedSlugs.filter((s) => s !== slug) : [slug, ...savedSlugs];
    setSavedSlugs(next);
    try {
      window.localStorage.setItem('st_v2_saved_lit', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  // Dedicated Literature Reader View (also matches 16-Mobile-Views Literature Reader!)
  if (activeWork) {
    return (
      <article className="pb-20 sm:pb-12">
        <section className="relative w-full min-h-[220px] sm:min-h-[280px] flex items-center overflow-hidden bg-[#F7F1E5]">
          <V2ResilientImg
            src={v2Config.assets.literatureBanner}
            alt="साहित्य"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#FCFBF9]/95 via-[#FCFBF9]/80 to-transparent dark:from-[#071526]/95 dark:via-[#071526]/80" />
          <div className="relative z-10 max-w-4xl w-full mx-auto px-5 py-10 space-y-2">
            <Link href="/literature" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF7000] hover:underline">
              <ArrowLeft className="w-3.5 h-3.5" /> साहित्य सूचीमा फर्कनुहोस्
            </Link>
            <p className="text-xs font-bold tracking-wider text-[#FF7000] uppercase">{activeWork.genre}</p>
            <h1 className="font-v2-serif font-bold text-3xl sm:text-5xl text-[#0B1930] dark:text-white leading-tight">
              {activeWork.titleNe || activeWork.title}
            </h1>
            {activeWork.title && activeWork.titleNe && (
              <p className="text-sm text-[#64748B] dark:text-slate-300">{activeWork.title} · {activeWork.authorName}</p>
            )}
          </div>
        </section>

        <div className="max-w-3xl mx-auto px-5 py-12 space-y-8">
          <div
            className={`font-v2-serif text-[#0B1930] dark:text-slate-100 leading-[2.05] ${
              activeWork.isPoetry ? 'whitespace-pre-line text-lg sm:text-xl' : 'text-base sm:text-lg space-y-5'
            }`}
            style={{ fontSize: `${fontScale * (activeWork.isPoetry ? 1.2 : 1.08)}rem` }}
          >
            {activeWork.body}
          </div>

          {activeWork.quoteHighlight && (
            <div className="rounded-2xl bg-[#FFF1E5] dark:bg-[#0D223B] border border-[#FF7000]/25 p-6 space-y-4">
              <p className="font-v2-serif italic text-lg whitespace-pre-line text-[#0B1930] dark:text-white leading-relaxed">
                “{activeWork.quoteHighlight}”
              </p>
              <button
                type="button"
                onClick={() => downloadQuoteCardPng(activeWork.titleNe || activeWork.title, activeWork.quoteHighlight, activeWork.authorName)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FF7000] hover:bg-[#DE5800] text-white text-xs font-semibold transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>उद्धरण कार्ड डाउनलोड</span>
              </button>
            </div>
          )}
        </div>

        {/* Sticky Mobile/Reader Action Bar matching 16-Mobile-Views */}
        <div className="fixed bottom-0 left-0 right-0 sm:sticky sm:bottom-4 z-30 max-w-md mx-auto sm:rounded-full bg-white/95 dark:bg-[#0D223B]/95 backdrop-blur border-t sm:border border-[#E5E7EB] dark:border-[#1C3554] shadow-lg px-5 py-2.5 flex items-center justify-around text-xs font-semibold">
          <button
            type="button"
            onClick={() => handleLike(activeWork.slug)}
            className={`inline-flex items-center gap-1.5 ${likedSlugs.includes(activeWork.slug) ? 'text-[#FF7000]' : 'text-[#374151] dark:text-slate-300'}`}
          >
            <Heart className={`w-4 h-4 ${likedSlugs.includes(activeWork.slug) ? 'fill-[#FF7000]' : ''}`} />
            <span>{activeWork.likesCount + (likedSlugs.includes(activeWork.slug) ? 1 : 0)}</span>
          </button>
          <button
            type="button"
            onClick={() => toggleSave(activeWork.slug)}
            className={`inline-flex items-center gap-1.5 ${savedSlugs.includes(activeWork.slug) ? 'text-[#FF7000]' : 'text-[#374151] dark:text-slate-300'}`}
          >
            <Bookmark className={`w-4 h-4 ${savedSlugs.includes(activeWork.slug) ? 'fill-[#FF7000]' : ''}`} />
            <span>सुरक्षित</span>
          </button>
          <button
            type="button"
            onClick={() => downloadQuoteCardPng(activeWork.titleNe || activeWork.title, activeWork.quoteHighlight || activeWork.excerpt, activeWork.authorName)}
            className="inline-flex items-center gap-1.5 text-[#374151] dark:text-slate-300 hover:text-[#FF7000]"
          >
            <Share2 className="w-4 h-4" />
            <span>साझा</span>
          </button>
          <div className="inline-flex items-center gap-1 border-l border-[#E5E7EB] dark:border-[#1C3554] pl-3">
            <button type="button" onClick={() => setFontScale((s) => Math.max(0.85, s - 0.1))} className="px-1.5 py-0.5 hover:text-[#FF7000]">A-</button>
            <button type="button" onClick={() => setFontScale((s) => Math.min(1.4, s + 0.1))} className="px-1.5 py-0.5 hover:text-[#FF7000]">A+</button>
          </div>
        </div>
      </article>
    );
  }

  return (
    <div>
      {/* Watercolor Mountain / Book / Tea Banner */}
      <section className="relative w-full min-h-[260px] sm:min-h-[340px] flex items-center overflow-hidden bg-[#F7F1E5]">
        <V2ResilientImg
          src={v2Config.assets.literatureBanner}
          alt="नेपाली साहित्य"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#FCFBF9]/92 via-[#FCFBF9]/60 to-transparent dark:from-[#071526]/92 dark:via-[#071526]/70" />
        <div className="relative z-10 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <p className="text-sm font-bold tracking-normal text-[#FF7000] mb-2" lang="ne">
            {resolveSiteIdentity(v2Config, undefined, 'ne').personalNameNe}
          </p>
          <h1 className="font-v2-serif font-bold text-4xl sm:text-6xl text-[#0B1930] dark:text-white leading-tight">
            {t('lit.bannerTitle')}
          </h1>
          <p className="font-v2-serif italic text-base sm:text-lg text-[#374151] dark:text-slate-300 mt-3 max-w-lg">
            कविता, गजल, मुक्तक, कथा र जीवनका अनुभूतिहरूको संग्रह।
          </p>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
        {/* Featured Work */}
        {featured && (
          <section className="space-y-6">
            <V2SectionHeading title={t('lit.featured')} />
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] rounded-2xl overflow-hidden">
              <div className="lg:col-span-5 aspect-[16/10] lg:aspect-auto lg:h-full bg-[#0D223B]">
                <V2ResilientImg src={featured.coverImage} alt={featured.titleNe || featured.title} className="w-full h-full object-cover" />
              </div>
              <div className="lg:col-span-7 p-6 sm:p-10 space-y-4">
                <p className="text-xs font-bold text-[#FF7000] uppercase tracking-wider">{featured.genre}</p>
                <h2 className="font-v2-serif font-bold text-3xl text-[#0B1930] dark:text-white">
                  {featured.titleNe || featured.title}
                </h2>
                <p className="font-v2-serif text-base text-[#374151] dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {featured.excerpt}
                </p>
                <Link
                  href={`/literature/${featured.slug}`}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#FF7000] hover:bg-[#DE5800] text-white text-sm font-semibold transition-colors"
                >
                  <span>पूरा रचना पढ्नुहोस्</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </section>
        )}

        {/* Genre Pills */}
        <section className="space-y-4">
          <V2SectionHeading title={t('lit.browseByGenre')} />
          <div className="flex flex-wrap gap-2">
            {GENRES.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGenre(g)}
                className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${
                  genre === g
                    ? 'bg-[#FF7000] text-white'
                    : 'bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] text-[#0B1930] dark:text-slate-200 hover:border-[#FF7000]'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </section>

        {/* 2-col List | Quote Card */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-7 space-y-5">
            <V2SectionHeading title={t('lit.listTitle')} />
            {filtered.length === 0 ? (
              <div className="rounded-2xl border border-[#E5E7EB] dark:border-[#1C3554] bg-white/60 dark:bg-[#0D223B]/60 px-6 py-12 text-center">
                <p className="text-sm text-[#64748B] dark:text-slate-400">
                  {v2Config.emptyStates?.literature || 'No literary works published yet.'}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#E5E7EB] dark:divide-[#1C3554]">
                {filtered.map((item) => (
                  <Link
                    key={item.id}
                    href={`/literature/${item.slug}`}
                    className="group py-4 flex items-center justify-between gap-4 hover:bg-[#FFF1E5]/40 dark:hover:bg-white/5 -mx-2 px-2 rounded-lg transition-colors"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-xs font-semibold text-[#FF7000]">{item.genre}</p>
                      <h3 className="font-v2-serif font-bold text-lg text-[#0B1930] dark:text-white group-hover:text-[#FF7000] truncate">
                        {item.titleNe || item.title}
                      </h3>
                      <p className="text-sm text-[#64748B] dark:text-slate-400 line-clamp-1">{item.excerpt}</p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#FF7000] shrink-0" />
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 space-y-5">
            <V2SectionHeading title={t('lit.quoteCardTitle')} />
            {featured && (
              <div className="relative rounded-2xl overflow-hidden border border-[#FF7000]/25 bg-gradient-to-br from-[#FCFBF9] via-[#FFF6EE] to-[#FFF1E5] dark:from-[#0D223B] dark:to-[#102A4A] p-8 space-y-5 shadow-sm">
                <span className="inline-block w-10 h-[3px] bg-[#FF7000]" aria-hidden="true" />
                <p className="font-v2-serif italic text-xl leading-[1.9] text-[#0B1930] dark:text-white whitespace-pre-line">
                  “{featured.quoteHighlight || featured.excerpt}”
                </p>
                <p className="text-sm font-semibold text-[#FF7000]">— {featured.authorName}</p>
                <button
                  type="button"
                  onClick={() => downloadQuoteCardPng(featured.titleNe || featured.title, featured.quoteHighlight || featured.excerpt, featured.authorName)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#FF7000] hover:bg-[#DE5800] text-white text-sm font-semibold transition-colors"
                >
                  <Share2 className="w-4 h-4" />
                  <span>{t('lit.shareQuote')}</span>
                </button>
              </div>
            )}
            {v2Config.assets.literaturePortraitUrl && (
              <div className="rounded-2xl overflow-hidden border border-[#E5E7EB] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] shadow-sm">
                <div className="aspect-[4/5] w-full overflow-hidden bg-[#0D223B]">
                  <V2ResilientImg
                    src={v2Config.assets.literaturePortraitUrl}
                    alt={v2Config.imageFraming?.literaturePortraitUrl?.altText || 'A seated portrait in a patterned sweater'}
                    className="w-full h-full object-cover object-top"
                  />
                </div>
                <div className="p-4 flex items-center justify-between gap-2 text-xs text-[#64748B] dark:text-slate-400">
                  <span className="font-v2-serif font-semibold text-sm text-[#0B1930] dark:text-white">
                    {locale === 'ne' ? 'सालिकराम तिमल्सिना' : 'Salikram Timalsina'}
                  </span>
                  <span>{locale === 'ne' ? 'साहित्य कुना' : 'Literary Notes'}</span>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
