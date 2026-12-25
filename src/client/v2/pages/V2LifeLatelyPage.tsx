import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  Headphones,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import {
  buildBsMonthGrid,
  formatTimeInTimezone,
  gregorianToBs,
  toNepaliDigits,
} from '../../../shared/bikramSambat';
import type { ArticleRecord } from '../../../shared/types';
import { resolveSiteIdentity } from '../../../shared/v2Identity';
import type { LifeLatelyItemRecord, V2SiteConfig } from '../../../shared/v2Types';
import { useV2I18n } from '../../i18n/v2I18n';
import { Link } from '../../router';
import { V2HeroBanner, V2ResilientImg, V2SectionHeading } from '../components/V2EditorialUI';

const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS_NE = ['आइत', 'सोम', 'मंगल', 'बुध', 'बिहि', 'शुक्र', 'शनि'];
const BS_MONTHS_NE = [
  'वैशाख', 'जेठ', 'असार', 'साउन', 'भदौ', 'असोज', 'कार्तिक', 'मंसिर', 'पुस', 'माघ', 'फागुन', 'चैत',
];

export function V2LifeLatelyPage({
  items,
  articles,
  v2Config,
}: {
  items: LifeLatelyItemRecord[];
  articles: ArticleRecord[];
  v2Config: V2SiteConfig;
}) {
  const { locale } = useV2I18n();
  const identity = resolveSiteIdentity(v2Config, undefined, locale);
  const published = useMemo(() => items.filter((i) => i.status === 'published'), [items]);

  const quote = published.find((i) => i.itemType === 'quote') || null;
  const reading = published.filter((i) => i.itemType === 'reading');
  const listening = published.filter((i) => i.itemType === 'listening');
  const memory = published.find((i) => i.itemType === 'memory') || null;
  const places = published.filter((i) => i.itemType === 'place').slice(0, 3);
  const savedLinks = published.filter((i) => i.itemType === 'saved_link');

  const todayBs = useMemo(() => {
    const d = new Date();
    return gregorianToBs(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }, []);
  const [bsYear, setBsYear] = useState(todayBs?.year || 2083);
  const [bsMonth, setBsMonth] = useState(todayBs?.month || 9);
  const [surpriseItem, setSurpriseItem] = useState<LifeLatelyItemRecord | null>(null);
  const [now, setNow] = useState(() => new Date());

  React.useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);

  const grid = useMemo(() => buildBsMonthGrid(bsYear, bsMonth, todayBs), [bsYear, bsMonth, todayBs]);

  const savedSlugs = useMemo(() => {
    try {
      const raw = window.localStorage.getItem('st_v2_bookmarks');
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? (arr as string[]) : [];
    } catch {
      return [];
    }
  }, []);

  const bookmarkedArticles = useMemo(
    () => articles.filter((a) => savedSlugs.includes(a.slug)).slice(0, 4),
    [articles, savedSlugs]
  );

  const shiftMonth = (delta: number) => {
    let m = bsMonth + delta;
    let y = bsYear;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    if (y >= 2070 && y <= 2095) {
      setBsYear(y);
      setBsMonth(m);
    }
  };

  const handleSurprise = () => {
    if (published.length === 0) return;
    const pool = surpriseItem && published.length > 1
      ? published.filter((p) => p.id !== surpriseItem.id)
      : published;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    setSurpriseItem(pick);
  };

  const downloadQuoteCard = () => {
    if (!quote) return;
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1080;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const grad = ctx.createLinearGradient(0, 0, 1080, 1080);
    grad.addColorStop(0, '#081B32');
    grad.addColorStop(1, '#123155');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1080);
    ctx.fillStyle = '#FF7000';
    ctx.fillRect(100, 160, 80, 6);
    ctx.fillStyle = '#FF9E44';
    ctx.font = 'bold 28px Inter, sans-serif';
    ctx.fillText('PICTURE QUOTE OF THE DAY', 100, 130);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 50px Georgia, serif';
    const text = locale === 'ne' && quote.titleNe ? quote.titleNe : quote.title;
    const words = text.split(' ');
    let line = '';
    let y = 340;
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > 860 && line) {
        ctx.fillText(line, 100, y);
        line = w;
        y += 72;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, 100, y);
    ctx.fillStyle = '#CBD5E1';
    ctx.font = 'italic 30px Georgia, serif';
    ctx.fillText(`— ${String(quote.meta?.attribution || identity.displayPersonalName)}`, 100, y + 100);
    const link = document.createElement('a');
    link.download = 'quote-of-the-day.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="bg-[#FCFBF9] dark:bg-[#071526]">
      <V2HeroBanner
        image={v2Config.assets.lifeLatelyBanner}
        eyebrow={locale === 'ne' ? 'दैनिक जीवन र प्रेरणा' : 'LIFE LATELY'}
        title={locale === 'ne' ? 'आजभोलि' : 'Life Lately'}
        subtitle={
          locale === 'ne'
            ? 'दैनिक विचार, हाल पढ्दै गरेका पुस्तक, नेपाली पात्रो र विश्व समय।'
            : 'Quotes, current reads, sounds, memories, Nepali calendar & world clocks.'
        }
        heightClass="min-h-[250px] sm:min-h-[300px]"
      />

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
        {/* Top Row: Picture Quote | Reading & Listening */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7">
            <div className="relative rounded-2xl overflow-hidden shadow-lg min-h-[320px] flex items-end bg-[#081B32]">
              <V2ResilientImg
                src={quote?.imageUrl || v2Config.assets.homepageHero}
                alt="Quote backdrop"
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#081B32]/92 via-[#081B32]/55 to-[#081B32]/20" aria-hidden="true" />
              <div className="relative z-10 p-6 sm:p-8 w-full space-y-3 text-white">
                <p className="text-[11px] font-bold tracking-[0.18em] text-[#FF9E44] uppercase">
                  {locale === 'ne' ? 'आजको चित्र उद्धरण' : 'PICTURE QUOTE OF THE DAY'}
                </p>
                {quote ? (
                  <>
                    <blockquote className="font-v2-serif font-bold text-2xl sm:text-3xl leading-snug">
                      “{locale === 'ne' && quote.titleNe ? quote.titleNe : quote.title}”
                    </blockquote>
                    {quote.description && (
                      <p className="text-sm text-slate-200 max-w-xl">{quote.description}</p>
                    )}
                    <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                      <span className="font-v2-serif italic text-sm text-slate-300">
                        — {String(quote.meta?.attribution || identity.displayPersonalName)}
                      </span>
                      <button
                        type="button"
                        onClick={downloadQuoteCard}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF7000] hover:bg-[#DE5800] text-white text-xs font-semibold transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{locale === 'ne' ? 'कार्ड डाउनलोड' : 'Save Quote Card'}</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-slate-200">
                    Add a daily quote inside Admin → Life Lately to feature it here.
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-2xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] p-5 space-y-4">
              <V2SectionHeading title={locale === 'ne' ? 'हाल पढ्दै छु' : 'Currently reading'} />
              {reading.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  No active reading item added yet.
                </p>
              ) : (
                reading.slice(0, 2).map((item) => (
                  <div key={item.id} className="flex items-start gap-3">
                    <div className="w-12 h-16 rounded-lg overflow-hidden shrink-0 bg-[#081B32]">
                      <V2ResilientImg src={item.imageUrl} alt={item.title} className="w-full h-full object-cover" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-[#FF7000]">
                        <BookOpen className="w-3.5 h-3.5" />
                        <span className="text-[11px] font-semibold">{item.subtitle || 'Reading'}</span>
                      </div>
                      <p className="font-v2-serif font-bold text-sm text-[#0B1930] dark:text-white leading-snug">
                        {locale === 'ne' && item.titleNe ? item.titleNe : item.title}
                      </p>
                      <div className="h-2 rounded-full bg-[#F3F4F6] dark:bg-[#1C3554] overflow-hidden">
                        <div
                          className="h-full bg-[#FF7000] rounded-full transition-all"
                          style={{ width: `${Math.max(0, Math.min(100, item.progressPercent || 0))}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-[#64748B] dark:text-slate-400 tabular-nums">
                        {Math.max(0, Math.min(100, item.progressPercent || 0))}% {locale === 'ne' ? 'सकियो' : 'complete'}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] p-5 space-y-3">
              <V2SectionHeading title={locale === 'ne' ? 'हाल सुन्दै छु' : 'Listening lately'} />
              {listening.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  No listening selection published yet.
                </p>
              ) : (
                listening.slice(0, 2).map((item) => (
                  <div key={item.id} className="flex items-center gap-3">
                    <span className="w-11 h-11 rounded-xl bg-[#FFF1E5] dark:bg-[#FF7000]/15 text-[#FF7000] flex items-center justify-center shrink-0">
                      <Headphones className="w-5 h-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#0B1930] dark:text-white truncate">
                        {locale === 'ne' && item.titleNe ? item.titleNe : item.title}
                      </p>
                      <p className="text-xs text-[#64748B] dark:text-slate-400 truncate">
                        {item.subtitle || String(item.meta?.artist || '')}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Mid 2-Col: On This Day, Favourite Places, Surprise Me | Nepali Calendar, World Clocks, Saved List */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-6 space-y-8">
            <div className="rounded-2xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] p-5 space-y-4">
              <V2SectionHeading title={locale === 'ne' ? 'आजकै दिन' : 'On this day'} />
              {memory ? (
                <div className="flex flex-col sm:flex-row gap-4 items-start">
                  <div className="w-full sm:w-32 aspect-[4/3] rounded-xl overflow-hidden shrink-0">
                    <V2ResilientImg src={memory.imageUrl} alt={memory.title} className="w-full h-full object-cover" />
                  </div>
                  <div className="space-y-1.5 min-w-0">
                    <p className="text-xs font-bold text-[#FF7000]">{memory.displayDate}</p>
                    <h3 className="font-v2-serif font-bold text-base text-[#0B1930] dark:text-white">
                      {locale === 'ne' && memory.titleNe ? memory.titleNe : memory.title}
                    </h3>
                    <p className="text-xs text-[#64748B] dark:text-slate-400 leading-relaxed">{memory.description}</p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#64748B] dark:text-slate-400">No memory recorded for this date yet.</p>
              )}
            </div>

            <div className="space-y-4">
              <V2SectionHeading title={locale === 'ne' ? 'मनपर्ने स्थानहरू' : 'Favourite places'} />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {places.map((pl) => (
                  <Link
                    key={pl.id}
                    href={pl.href || '/travel'}
                    className="group relative rounded-xl overflow-hidden aspect-[4/3] bg-[#081B32]"
                  >
                    <V2ResilientImg
                      src={pl.imageUrl}
                      alt={pl.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#081B32]/85 via-transparent to-transparent" />
                    <div className="absolute bottom-2.5 left-3 right-3 text-white">
                      <p className="font-v2-serif font-bold text-sm">{locale === 'ne' && pl.titleNe ? pl.titleNe : pl.title}</p>
                      <p className="text-[11px] text-slate-300 truncate">{pl.subtitle}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-[#FFF1E5] dark:bg-[#FF7000]/10 border border-[#FF7000]/25 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-[#0B1930] dark:text-white">
                  <Sparkles className="w-5 h-5 text-[#FF7000]" />
                  <h3 className="font-v2-serif font-bold text-lg">{locale === 'ne' ? 'आश्चर्य छान्नुहोस्' : 'Surprise me'}</h3>
                </div>
                <button
                  type="button"
                  onClick={handleSurprise}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF7000] hover:bg-[#DE5800] text-white text-xs font-semibold transition-colors"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>{locale === 'ne' ? 'अनियमित सामग्री' : 'Pick random'}</span>
                </button>
              </div>
              {surpriseItem && (
                <div className="pt-2 border-t border-[#FF7000]/20 text-sm">
                  <p className="font-v2-serif font-bold text-[#0B1930] dark:text-white">
                    {locale === 'ne' && surpriseItem.titleNe ? surpriseItem.titleNe : surpriseItem.title}
                  </p>
                  <p className="text-xs text-[#374151] dark:text-slate-300 mt-1">{surpriseItem.description || surpriseItem.subtitle}</p>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-6 space-y-8">
            {/* Interactive Nepali BS Calendar */}
            <div className="rounded-2xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CalendarIcon className="w-5 h-5 text-[#FF7000]" />
                  <h3 className="font-v2-serif font-bold text-lg text-[#0B1930] dark:text-white">
                    {locale === 'ne' ? 'नेपाली पात्रो' : 'Nepali Calendar'}
                  </h3>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => shiftMonth(-1)}
                    aria-label="Previous BS month"
                    className="p-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#1C3554] hover:border-[#FF7000]"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs sm:text-sm font-bold text-[#0B1930] dark:text-white min-w-[100px] text-center">
                    {BS_MONTHS_NE[bsMonth - 1]} {v2Config.enableNepaliNumerals ? toNepaliDigits(bsYear) : bsYear}
                  </span>
                  <button
                    type="button"
                    onClick={() => shiftMonth(1)}
                    aria-label="Next BS month"
                    className="p-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#1C3554] hover:border-[#FF7000]"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {grid ? (
                <div className="space-y-1.5">
                  <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-[#64748B] dark:text-slate-400">
                    {(locale === 'ne' ? WEEKDAYS_NE : WEEKDAYS_EN).map((wd) => (
                      <div key={wd} className="py-1">{wd}</div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-center text-xs tabular-nums">
                    {grid.cells.map((cell, idx) => {
                      if (cell.day === null) return <div key={`empty-${idx}`} className="h-9" />;
                      const adDay = cell.adDateIso ? Number(cell.adDateIso.slice(8, 10)) : '';
                      return (
                        <div
                          key={cell.adDateIso || `day-${idx}`}
                          title={cell.adDateIso}
                          className={`h-9 rounded-lg flex flex-col items-center justify-center leading-none ${
                            cell.isToday
                              ? 'bg-[#FF7000] text-white font-bold shadow-sm'
                              : cell.isSaturday
                              ? 'text-[#DC2626] dark:text-rose-400 font-medium'
                              : 'text-[#0B1930] dark:text-slate-200 hover:bg-[#F3F4F6] dark:hover:bg-white/5'
                          }`}
                        >
                          <span>{v2Config.enableNepaliNumerals ? toNepaliDigits(cell.day) : cell.day}</span>
                          <span className={`text-[9px] mt-0.5 ${cell.isToday ? 'text-white/90' : 'text-[#64748B]'}`}>
                            {adDay}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#64748B]">Selected BS year is outside range.</p>
              )}
            </div>

            {/* World Clocks */}
            <div className="rounded-2xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-[#FF7000]" />
                <h3 className="font-v2-serif font-bold text-lg text-[#0B1930] dark:text-white">
                  {locale === 'ne' ? 'विश्व समय' : 'World Clocks'}
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {v2Config.worldClocks
                  .filter((w) => w.enabled)
                  .map((wc) => (
                    <div
                      key={wc.id}
                      className="rounded-xl bg-[#FCFBF9] dark:bg-[#081B32] border border-[#E5E7EB] dark:border-[#1C3554] p-3 text-center"
                    >
                      <p className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
                        {locale === 'ne' && wc.cityNe ? wc.cityNe : wc.city}
                      </p>
                      <p className="font-v2-serif font-bold text-lg text-[#0B1930] dark:text-white mt-1 tabular-nums">
                        {formatTimeInTimezone(now, wc.timezone, { showSeconds: false, hourFormat: '12' })}
                      </p>
                    </div>
                  ))}
              </div>
            </div>

            {/* Saved Reading List */}
            <div className="rounded-2xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Bookmark className="w-5 h-5 text-[#FF7000]" />
                <h3 className="font-v2-serif font-bold text-lg text-[#0B1930] dark:text-white">
                  {locale === 'ne' ? 'संग्रहित पठन सूची' : 'Saved reading list'}
                </h3>
              </div>
              {bookmarkedArticles.length === 0 && savedLinks.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  {locale === 'ne'
                    ? 'लेखहरू पढ्दा Save थिचेर यहाँ संग्रह गर्न सक्नुहुन्छ।'
                    : 'Bookmark any article while reading to see it saved here on your device.'}
                </p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {bookmarkedArticles.map((a) => (
                    <li key={a.id}>
                      <Link href={`/articles/${a.slug}`} className="text-[#0B1930] dark:text-slate-200 hover:text-[#FF7000] font-medium">
                        {a.title}
                      </Link>
                    </li>
                  ))}
                  {savedLinks.map((lnk) => (
                    <li key={lnk.id}>
                      <a
                        href={lnk.href || '#'}
                        target={/^https?:\/\//i.test(lnk.href || '') ? '_blank' : undefined}
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-[#0B1930] dark:text-slate-200 hover:text-[#FF7000] font-medium"
                      >
                        <span>{locale === 'ne' && lnk.titleNe ? lnk.titleNe : lnk.title}</span>
                        <ExternalLink className="w-3.5 h-3.5 text-[#64748B]" />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {(v2Config.assets.personalSpacePhotoUrl || v2Config.assets.aboutStepsPhotoUrl) && (
              <div className="rounded-2xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] p-5 space-y-3">
                <h3 className="font-v2-serif font-bold text-lg text-[#0B1930] dark:text-white">
                  {locale === 'ne' ? 'व्यक्तिगत पलहरू' : 'Personal Moments'}
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  {v2Config.assets.personalSpacePhotoUrl && (
                    <Link href="/gallery/portraits-and-everyday-moments" className="group block rounded-xl overflow-hidden bg-[#0D223B] aspect-[4/5]">
                      <V2ResilientImg
                        src={v2Config.assets.personalSpacePhotoUrl}
                        alt={v2Config.imageFraming?.personalSpacePhotoUrl?.altText || 'A puppy held against the blue sky'}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </Link>
                  )}
                  {v2Config.assets.aboutStepsPhotoUrl && (
                    <Link href="/gallery/hills-temples-quiet-moments" className="group block rounded-xl overflow-hidden bg-[#0D223B] aspect-[4/5]">
                      <V2ResilientImg
                        src={v2Config.assets.aboutStepsPhotoUrl}
                        alt={v2Config.imageFraming?.aboutStepsPhotoUrl?.altText || 'Steps up a grassy slope beneath scattered clouds'}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </Link>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
