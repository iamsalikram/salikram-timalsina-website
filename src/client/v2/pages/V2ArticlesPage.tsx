import React, { useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import type { PublicBootstrapData } from '../../api';
import type { V2SiteConfig } from '../../../shared/v2Types';
import { useV2I18n } from '../../i18n/v2I18n';
import { Link } from '../../router';
import {
  V2HeroBanner,
  V2InlineNewsletter,
  V2ResilientImg,
  V2SectionHeading,
} from '../components/V2EditorialUI';

export function V2ArticlesPage({
  data,
  v2Config,
  previewBlocked = false,
}: {
  data: PublicBootstrapData;
  v2Config: V2SiteConfig;
  previewBlocked?: boolean;
}) {
  const { t } = useV2I18n();
  const [selectedCat, setSelectedCat] = useState('All');
  const [searchQ, setSearchQ] = useState('');
  const [page, setPage] = useState(1);
  const perPage = 6;

  const categories = useMemo(() => {
    const unique = Array.from(new Set(data.articles.map((a) => a.category).filter(Boolean)));
    return ['All', ...unique];
  }, [data.articles]);

  const featured = data.articles.find((a) => a.featured) || data.articles[0];

  const filtered = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return data.articles.filter((a) => {
      if (selectedCat !== 'All' && a.category !== selectedCat) return false;
      if (q && !`${a.title} ${a.excerpt} ${a.category} ${a.tags.join(' ')}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data.articles, selectedCat, searchQ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const paged = filtered.slice((page - 1) * perPage, page * perPage);
  const popular = useMemo(
    () => [...data.articles].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 3),
    [data.articles]
  );
  const topics = useMemo(
    () => Array.from(new Set(data.articles.flatMap((a) => a.tags || []))).slice(0, 12),
    [data.articles]
  );

  return (
    <div>
      {/* Featured Article Hero or Configured Articles Fallback Banner */}
      {featured ? (
        <V2HeroBanner
          image={featured.coverImage || v2Config.assets.articlesFallbackUrl || v2Config.assets.homepageHero}
          eyebrow={t('articles.featured')}
          title={featured.title}
          subtitle={featured.excerpt}
          ctaLabel={t('articles.readArticle')}
          ctaHref={`/articles/${featured.slug}`}
          lightScrim
          heightClass="min-h-[300px] sm:min-h-[360px]"
        />
      ) : (
        <V2HeroBanner
          image={v2Config.assets.articlesFallbackUrl || v2Config.assets.homepageHero}
          eyebrow={t('nav.articles')}
          title={t('articles.latest')}
          subtitle="Essays, field notes and educational reflections from Nepal."
          lightScrim
          heightClass="min-h-[260px] sm:min-h-[320px]"
        />
      )}

      {/* Category Filter Tabs */}
      <div className="border-b border-[#E5E7EB] dark:border-[#1C3554] bg-white dark:bg-[#0B1E35]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center gap-2 overflow-x-auto no-scrollbar">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setSelectedCat(cat);
                setPage(1);
              }}
              className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                selectedCat === cat
                  ? 'bg-[#FF7000] text-white'
                  : 'text-[#374151] dark:text-slate-300 hover:bg-[#FFF1E5] dark:hover:bg-white/10'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content + Sidebar */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-8 space-y-6">
            <V2SectionHeading title={t('articles.latest')} />
            {paged.length === 0 ? (
              <div className="rounded-2xl border border-[#E5E7EB] dark:border-[#1C3554] bg-white/60 dark:bg-[#0D223B]/60 px-6 py-12 text-center">
                <p className="text-sm text-[#64748B] dark:text-slate-400">
                  {v2Config.emptyStates?.articles || 'No articles published yet.'}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#E5E7EB] dark:divide-[#1C3554]">
                {paged.map((art) => (
                  <article key={art.id} className="py-6 flex flex-col sm:flex-row gap-5 group">
                    <Link
                      href={`/articles/${art.slug}`}
                      className="sm:w-56 aspect-[16/10] rounded-xl overflow-hidden bg-[#0D223B] shrink-0"
                    >
                      <V2ResilientImg
                        src={art.coverImage || v2Config.assets.articlesFallbackUrl || ''}
                        alt={art.title}
                        fallbackTitle={art.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </Link>
                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                      <div>
                        <p className="text-xs text-[#64748B] dark:text-slate-400 mb-1.5">
                          <span className="text-[#FF7000] font-semibold uppercase tracking-wider">{art.category}</span>
                          <span className="mx-2" aria-hidden="true">·</span>
                          <span>{art.publishedAt || 'Recent'}</span>
                          <span className="mx-2" aria-hidden="true">·</span>
                          <span>{art.readingTime}</span>
                        </p>
                        <Link href={`/articles/${art.slug}`}>
                          <h3 className="font-v2-serif font-bold text-xl text-[#0B1930] dark:text-white group-hover:text-[#FF7000] transition-colors leading-snug mb-2">
                            {art.title}
                          </h3>
                        </Link>
                        <p className="text-sm text-[#374151] dark:text-slate-300 line-clamp-2 leading-relaxed">
                          {art.excerpt}
                        </p>
                      </div>
                      <Link
                        href={`/articles/${art.slug}`}
                        className="inline-flex items-center gap-1 text-sm font-semibold text-[#FF7000] hover:text-[#DE5800] w-fit"
                      >
                        <span>{t('articles.readMore')}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {totalPages > 1 && (
              <div className="flex items-center gap-2 pt-4">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setPage(n)}
                    className={`w-9 h-9 rounded-lg text-sm font-semibold tabular-nums transition-colors ${
                      n === page
                        ? 'bg-[#FF7000] text-white'
                        : 'border border-[#E5E7EB] dark:border-[#1C3554] text-[#374151] dark:text-slate-300 hover:border-[#FF7000]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Sidebar */}
          <aside className="lg:col-span-4 space-y-8">
            <div className="space-y-3">
              <V2SectionHeading title={t('articles.search')} />
              <div className="relative">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQ}
                  onChange={(e) => {
                    setSearchQ(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Keyword or topic..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] text-sm focus:outline-none focus:ring-2 focus:ring-[#FF7000]/40"
                />
              </div>
            </div>

            {popular.length > 0 && (
              <div className="space-y-4">
                <V2SectionHeading title={t('articles.popularReads')} />
                <div className="space-y-3">
                  {popular.map((p, idx) => (
                    <Link key={p.id} href={`/articles/${p.slug}`} className="flex items-start gap-3 group">
                      <span className="w-7 h-7 rounded-lg bg-[#FFF1E5] dark:bg-[#FF7000]/20 text-[#FF7000] font-v2-serif font-bold text-sm flex items-center justify-center shrink-0 tabular-nums">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="font-v2-serif font-semibold text-sm text-[#0B1930] dark:text-white group-hover:text-[#FF7000] line-clamp-2">
                          {p.title}
                        </p>
                        <p className="text-xs text-[#64748B] dark:text-slate-400">{p.readingTime}</p>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {topics.length > 0 && (
              <div className="space-y-3">
                <V2SectionHeading title={t('articles.topics')} />
                <div className="flex flex-wrap gap-2">
                  {topics.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => {
                        setSearchQ(tag);
                        setPage(1);
                      }}
                      className="px-3 py-1 rounded-full text-xs font-medium bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] text-[#374151] dark:text-slate-300 hover:border-[#FF7000] hover:text-[#FF7000] transition-colors"
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="bg-[#FFF1E5]/70 dark:bg-[#0D223B] border border-[#FF7000]/20 dark:border-[#1C3554] rounded-2xl p-6 space-y-3">
              <h3 className="font-v2-serif font-bold text-lg text-[#0B1930] dark:text-white">
                {t('home.subscribeTitle')}
              </h3>
              <p className="text-xs text-[#374151] dark:text-slate-300">
                Get newly published essays and reflections right in your inbox.
              </p>
              <V2InlineNewsletter
                turnstileSiteKey={data.turnstileSiteKey || undefined}
                previewBlocked={previewBlocked}
                compact
              />
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}
