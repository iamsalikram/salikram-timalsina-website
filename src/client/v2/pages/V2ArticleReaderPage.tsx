import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  Printer,
  Share2,
  Square,
  Volume2,
} from 'lucide-react';
import { fetchPublicArticle, submitComment, type PublicBootstrapData } from '../../api';
import { extractHeadingsAndInjectIds } from '../../../shared/htmlSanitizer';
import type { ArticleRecord, CommentRecord } from '../../../shared/types';
import type { V2SiteConfig } from '../../../shared/v2Types';
import { SALIKRAM_ASSET_URLS } from '../../../shared/salikramTemplateAssets';
import { resolveSiteIdentity } from '../../../shared/v2Identity';
import { useV2I18n } from '../../i18n/v2I18n';
import { Link } from '../../router';
import { V2Signature } from '../components/V2BrandMark';
import { V2ResilientImg, V2SectionHeading } from '../components/V2EditorialUI';

export function V2ArticleReaderPage({
  data,
  v2Config,
  slug,
  previewBlocked = false,
}: {
  data: PublicBootstrapData;
  v2Config: V2SiteConfig;
  slug: string;
  previewBlocked?: boolean;
}) {
  const { locale, t } = useV2I18n();
  const identity = resolveSiteIdentity(v2Config, data.settings, locale);
  const [article, setArticle] = useState<ArticleRecord | null>(
    () => data.articles.find((a) => a.slug === slug) || null
  );
  const [comments, setComments] = useState<CommentRecord[]>([]);
  const [fontScale, setFontScale] = useState(1);
  const [speaking, setSpeaking] = useState(false);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [commentName, setCommentName] = useState('');
  const [commentEmail, setCommentEmail] = useState('');
  const [commentText, setCommentText] = useState('');
  const [commentMsg, setCommentMsg] = useState('');

  useEffect(() => {
    const found = data.articles.find((a) => a.slug === slug) || null;
    setArticle(found);
    if (typeof window !== 'undefined') {
      try {
        const savedList: string[] = JSON.parse(window.localStorage.getItem('st_v2_saved_articles') || '[]');
        setSaved(savedList.includes(slug));
      } catch {
        setSaved(false);
      }
    }
    fetchPublicArticle(slug)
      .then((res) => {
        if (res?.article) setArticle(res.article);
        if (res?.comments) setComments(res.comments);
      })
      .catch(() => {});
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [slug, data.articles]);

  const parsed = useMemo(() => {
    if (!article) return { html: '', headings: [] as Array<{ id: string; level: number; text: string }> };
    return extractHeadingsAndInjectIds(article.bodyHtml || `<p>${article.excerpt}</p>`);
  }, [article]);

  if (!article) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-v2-serif font-bold text-3xl text-[#0B1930] dark:text-white">Article not found</h1>
        <Link href="/articles" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#FF7000]">
          <ArrowLeft className="w-4 h-4" /> Back to Articles
        </Link>
      </div>
    );
  }

  const idx = data.articles.findIndex((a) => a.slug === article.slug);
  const prevArt = idx > 0 ? data.articles[idx - 1] : null;
  const nextArt = idx >= 0 && idx < data.articles.length - 1 ? data.articles[idx + 1] : null;
  const related = data.articles.filter((a) => a.slug !== article.slug).slice(0, 3);

  const toggleSpeak = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const plain = (article.bodyHtml || article.excerpt).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const utter = new SpeechSynthesisUtterance(`${article.title}. ${plain}`);
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const toggleSave = () => {
    try {
      const list: string[] = JSON.parse(window.localStorage.getItem('st_v2_saved_articles') || '[]');
      const next = list.includes(slug) ? list.filter((s) => s !== slug) : [slug, ...list];
      window.localStorage.setItem('st_v2_saved_articles', JSON.stringify(next));
      setSaved(next.includes(slug));
    } catch {
      setSaved((v) => !v);
    }
  };

  const handleShare = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: article.title, url });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentName.trim() || !commentText.trim()) return;
    if (previewBlocked) {
      setCommentMsg('Preview Mode: live comment submissions are disabled.');
      return;
    }
    try {
      await submitComment({
        targetSlug: article.slug,
        targetTitle: article.title,
        authorName: commentName.trim(),
        authorEmail: commentEmail.trim() || undefined,
        content: commentText.trim(),
      });
      setCommentMsg('Thank you! Your comment has been submitted for moderation.');
      setCommentName('');
      setCommentEmail('');
      setCommentText('');
    } catch (err) {
      setCommentMsg((err as Error).message || 'Unable to submit comment.');
    }
  };

  return (
    <article className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Breadcrumb + Header */}
      <div className="max-w-3xl mb-8 space-y-3">
        <p className="text-xs text-[#64748B] dark:text-slate-400">
          <Link href="/" className="hover:text-[#FF7000]">Home</Link>
          <span className="mx-1.5">/</span>
          <Link href="/articles" className="hover:text-[#FF7000]">Articles</Link>
          <span className="mx-1.5">/</span>
          <span className="text-[#0B1930] dark:text-slate-200">{article.category}</span>
        </p>
        <div className="flex items-center gap-2.5">
          <span className="w-6 h-[2px] bg-[#FF7000]" aria-hidden="true" />
          <span className="text-xs font-bold tracking-[0.16em] text-[#FF7000] uppercase">{article.category}</span>
        </div>
        <h1 className="font-v2-serif font-bold text-3xl sm:text-5xl leading-[1.14] text-[#0B1930] dark:text-white" style={{ textWrap: 'balance' }}>
          {article.title}
        </h1>
        {article.subtitle && (
          <p className="font-v2-serif italic text-lg sm:text-xl text-[#374151] dark:text-slate-300 leading-relaxed">
            {article.subtitle}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3 pt-2 text-xs text-[#64748B] dark:text-slate-400">
          <img
            src={identity.authorAvatarUrl}
            alt={article.authorName}
            width={36}
            height={36}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={(e) => {
              const el = e.currentTarget;
              if (el.dataset.fb !== '1' && identity.authorAvatarUrl !== SALIKRAM_ASSET_URLS.branding.authorAvatar) {
                el.dataset.fb = '1';
                el.src = SALIKRAM_ASSET_URLS.branding.authorAvatar;
                return;
              }
              el.style.display = 'none';
            }}
            className="w-9 h-9 rounded-full object-cover object-top"
          />
          <div>
            <p className="font-semibold text-sm text-[#0B1930] dark:text-white">{article.authorName}</p>
            <p className="tabular-nums">
              {article.readingTime} · {article.publishedAt || 'Published'}
              {article.views > 0 ? ` · ${article.views.toLocaleString()} views` : ''}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Reader Main Column */}
        <div className="lg:col-span-8 space-y-6">
          {article.coverImage && (
            <div className="aspect-[16/9] rounded-2xl overflow-hidden bg-[#0D223B]">
              <V2ResilientImg src={article.coverImage} alt={article.title} className="w-full h-full object-cover" />
            </div>
          )}

          {/* Bordered Reader Toolbar */}
          <div className="v2-no-print flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] text-xs font-semibold">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleSpeak}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFF1E5] dark:bg-[#FF7000]/20 text-[#FF7000] hover:bg-[#FF7000] hover:text-white transition-colors"
              >
                {speaking ? <Square className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span>{speaking ? t('reader.stop') : t('reader.listen')}</span>
              </button>
              <div className="inline-flex items-center border border-[#E5E7EB] dark:border-[#1C3554] rounded-lg overflow-hidden">
                <button
                  type="button"
                  onClick={() => setFontScale((s) => Math.max(0.85, Number((s - 0.1).toFixed(2))))}
                  aria-label="Decrease font size"
                  className="px-2.5 py-1.5 hover:bg-slate-50 dark:hover:bg-white/10"
                >
                  A-
                </button>
                <button
                  type="button"
                  onClick={() => setFontScale((s) => Math.min(1.4, Number((s + 0.1).toFixed(2))))}
                  aria-label="Increase font size"
                  className="px-2.5 py-1.5 border-l border-[#E5E7EB] dark:border-[#1C3554] hover:bg-slate-50 dark:hover:bg-white/10"
                >
                  A+
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleSave}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition-colors ${
                  saved ? 'bg-[#FFF1E5] text-[#FF7000]' : 'hover:bg-slate-100 dark:hover:bg-white/10'
                }`}
              >
                <Bookmark className={`w-3.5 h-3.5 ${saved ? 'fill-[#FF7000]' : ''}`} />
                <span>{saved ? t('reader.saved') : t('reader.save')}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <Printer className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t('reader.print')}</span>
              </button>
              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Share2 className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{copied ? 'Copied' : t('reader.share')}</span>
              </button>
            </div>
          </div>

          {/* Editorial Serif Body */}
          <div
            className="cms-article-prose font-v2-serif leading-[1.88] text-[#1E293B] dark:text-slate-200 max-w-[70ch] v2-dropcap"
            style={{ fontSize: `${fontScale * 1.08}rem` }}
            dangerouslySetInnerHTML={{ __html: parsed.html }}
          />

          {article.quoteText && (
            <blockquote className="my-8 py-5 px-6 bg-[#FFF1E5]/70 dark:bg-[#0D223B] border-l-4 border-[#FF7000] rounded-r-xl">
              <p className="font-v2-serif italic text-xl text-[#0B1930] dark:text-white leading-relaxed">
                “{article.quoteText}”
              </p>
              {article.quoteAuthor && (
                <footer className="mt-2 text-xs font-semibold text-[#FF7000]">— {article.quoteAuthor}</footer>
              )}
            </blockquote>
          )}

          {/* Comments Section */}
          {article.commentsEnabled && (
            <section className="v2-no-print pt-10 mt-10 border-t border-[#E5E7EB] dark:border-[#1C3554] space-y-6">
              <V2SectionHeading title={t('reader.comments')} />
              {comments.length > 0 && (
                <div className="space-y-4">
                  {comments.map((c) => (
                    <div key={c.id} className="p-4 rounded-xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554]">
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-semibold text-[#0B1930] dark:text-white">{c.authorName}</span>
                        <span className="text-[#64748B]">{c.createdAt}</span>
                      </div>
                      <p className="text-sm text-[#374151] dark:text-slate-300 leading-relaxed">{c.content}</p>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleComment} className="space-y-3 bg-white dark:bg-[#0D223B] p-5 rounded-xl border border-[#E5E7EB] dark:border-[#1C3554]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    value={commentName}
                    onChange={(e) => setCommentName(e.target.value)}
                    placeholder="Your name *"
                    className="px-3.5 py-2 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] bg-transparent text-sm"
                  />
                  <input
                    type="email"
                    value={commentEmail}
                    onChange={(e) => setCommentEmail(e.target.value)}
                    placeholder="Email (kept private)"
                    className="px-3.5 py-2 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] bg-transparent text-sm"
                  />
                </div>
                <textarea
                  required
                  rows={3}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Share your thoughtful reflection..."
                  className="w-full px-3.5 py-2 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] bg-transparent text-sm"
                />
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-[#FF7000] hover:bg-[#DE5800] text-white text-sm font-semibold transition-colors"
                >
                  Post Comment
                </button>
                {commentMsg && <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{commentMsg}</p>}
              </form>
            </section>
          )}

          {/* Prev / Next Navigation */}
          <div className="v2-no-print pt-8 border-t border-[#E5E7EB] dark:border-[#1C3554] grid grid-cols-1 sm:grid-cols-2 gap-4">
            {prevArt ? (
              <Link href={`/articles/${prevArt.slug}`} className="p-4 rounded-xl border border-[#E5E7EB] dark:border-[#1C3554] hover:border-[#FF7000] transition-colors">
                <span className="text-xs text-[#64748B] inline-flex items-center gap-1">
                  <ArrowLeft className="w-3.5 h-3.5" /> Previous Story
                </span>
                <p className="font-v2-serif font-semibold text-sm mt-1 text-[#0B1930] dark:text-white line-clamp-1">{prevArt.title}</p>
              </Link>
            ) : <div />}
            {nextArt && (
              <Link href={`/articles/${nextArt.slug}`} className="p-4 rounded-xl border border-[#E5E7EB] dark:border-[#1C3554] hover:border-[#FF7000] text-right transition-colors">
                <span className="text-xs text-[#64748B] inline-flex items-center gap-1">
                  Next Story <ArrowRight className="w-3.5 h-3.5" />
                </span>
                <p className="font-v2-serif font-semibold text-sm mt-1 text-[#0B1930] dark:text-white line-clamp-1">{nextArt.title}</p>
              </Link>
            )}
          </div>
        </div>

        {/* Sticky Sidebar */}
        <aside className="v2-no-print lg:col-span-4 space-y-8 lg:sticky lg:top-24 lg:self-start">
          {parsed.headings.length > 0 && (
            <div className="space-y-3">
              <V2SectionHeading title={t('reader.contents')} />
              <ul className="space-y-2 border-l border-[#E5E7EB] dark:border-[#1C3554] pl-4 text-sm">
                {parsed.headings.map((h) => (
                  <li key={h.id}>
                    <a
                      href={`#${h.id}`}
                      className="block text-[#374151] dark:text-slate-300 hover:text-[#FF7000] transition-colors"
                    >
                      {h.text}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {related.length > 0 && (
            <div className="space-y-3">
              <V2SectionHeading title={t('reader.related')} />
              <div className="space-y-3">
                {related.map((r) => (
                  <Link key={r.id} href={`/articles/${r.slug}`} className="flex items-center gap-3 group">
                    <div className="w-16 h-12 rounded-lg overflow-hidden shrink-0 bg-[#0D223B]">
                      <V2ResilientImg src={r.coverImage} alt={r.title} className="w-full h-full object-cover" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-v2-serif font-semibold text-sm text-[#0B1930] dark:text-white group-hover:text-[#FF7000] line-clamp-2">
                        {r.title}
                      </p>
                      <p className="text-[11px] text-[#64748B]">{r.readingTime}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}

          <div className="p-6 rounded-2xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] space-y-3">
            <V2SectionHeading title={t('reader.aboutAuthor')} />
            <div className="flex items-center gap-3 pt-1">
              <img
                src={identity.authorAvatarUrl}
                alt={identity.displayPersonalName}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const el = e.currentTarget;
                  if (el.dataset.fb !== '1' && identity.authorAvatarUrl !== SALIKRAM_ASSET_URLS.branding.authorAvatar) {
                    el.dataset.fb = '1';
                    el.src = SALIKRAM_ASSET_URLS.branding.authorAvatar;
                    return;
                  }
                  el.style.display = 'none';
                }}
                className="w-14 h-14 rounded-full object-cover object-top shrink-0"
              />
              <div>
                <p className="font-v2-serif font-bold text-base text-[#0B1930] dark:text-white">
                  {identity.displayPersonalName}
                </p>
                <p className="text-xs text-[#64748B]">
                  {identity.professionalTitle}
                </p>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-[#374151] dark:text-slate-300 line-clamp-4">
              {v2Config.about.bio}
            </p>
            <V2Signature
              customUrl={identity.signatureUrl}
              name={identity.displayPersonalName}
              color="currentColor"
              className="w-28 h-8 text-[#081B32] dark:text-white"
            />
            <Link href="/about" className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF7000] hover:text-[#DE5800]">
              <span>More about me</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </aside>
      </div>
    </article>
  );
}
