import React, { useEffect, useState } from 'react';
import { CheckCircle2, Copy, ExternalLink, FileText, Rss, Search, XCircle } from 'lucide-react';
import {
  confirmNewsletter,
  searchPublic,
  unsubscribeNewsletter,
  type PublicBootstrapData,
} from '../api';
import { Link, useRouter } from '../router';

function SectionTitle({ eyebrow, title, subtitle }: { eyebrow: string; title: string; subtitle?: string }) {
  return (
    <div className="space-y-2 pb-6 border-b border-[#E5E7EB] dark:border-[#1C3554]">
      <p className="text-xs font-bold tracking-[0.18em] text-[#FF7000] uppercase">{eyebrow}</p>
      <h1 className="font-v2-serif font-bold text-3xl sm:text-4xl text-[#0B1930] dark:text-white">{title}</h1>
      {subtitle && <p className="text-sm text-[#64748B] dark:text-slate-400 max-w-2xl">{subtitle}</p>}
    </div>
  );
}

export function SearchPage({ data }: { data: PublicBootstrapData }) {
  const { query, navigate } = useRouter();
  const initialQ = query.get('q') || '';
  const [term, setTerm] = useState(initialQ);
  const [results, setResults] = useState<Array<{ id: string; type: string; title: string; excerpt: string; href: string; meta: string }>>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setTerm(initialQ);
    if (!initialQ.trim()) {
      setResults([]);
      return;
    }
    let active = true;
    setLoading(true);
    searchPublic(initialQ)
      .then((res) => {
        if (active) setResults(res.results || []);
      })
      .catch(() => {
        if (active) setResults([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialQ]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/search?q=${encodeURIComponent(term.trim())}`);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <SectionTitle
        eyebrow="SEARCH"
        title="Search Digital Space"
        subtitle={`Explore articles, videos, photography albums, and documents across ${data.settings.siteName || 'Salikram Timalsina — Digital Space'}.`}
      />

      <form onSubmit={handleSubmit} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Search essays, study notes, videos, places..."
            className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] text-sm text-[#0B1930] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF7000]/40"
          />
        </div>
        <button
          type="submit"
          className="px-6 h-11 rounded-xl bg-[#FF7000] hover:bg-[#DE5800] text-white text-sm font-semibold transition-colors"
        >
          Search
        </button>
      </form>

      {loading ? (
        <p className="text-sm text-[#64748B] dark:text-slate-400">Searching...</p>
      ) : initialQ.trim() && results.length === 0 ? (
        <div className="p-8 rounded-2xl border border-[#E5E7EB] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] text-center space-y-2">
          <p className="font-v2-serif font-bold text-lg text-[#0B1930] dark:text-white">No matches found</p>
          <p className="text-sm text-[#64748B] dark:text-slate-400">Try a different keyword or browse Articles, Literature, Travel, or Downloads.</p>
        </div>
      ) : (
        <div className="divide-y divide-[#E5E7EB] dark:divide-[#1C3554]">
          {results.map((item) => (
            <Link key={`${item.type}-${item.id}`} href={item.href} className="block py-5 group">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#FF7000]">
                {item.type} {item.meta ? `· ${item.meta}` : ''}
              </p>
              <h2 className="font-v2-serif font-bold text-xl text-[#0B1930] dark:text-white group-hover:text-[#FF7000] transition-colors mt-1">
                {item.title}
              </h2>
              {item.excerpt && <p className="text-sm text-[#374151] dark:text-slate-300 mt-1 line-clamp-2">{item.excerpt}</p>}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function LegalPage({
  data,
  slug,
  customHtml,
}: {
  data: PublicBootstrapData;
  slug: 'privacy-policy' | 'terms-of-service' | 'disclaimer';
  customHtml?: string;
}) {
  const matched = data.pages.find((p) => p.slug === slug) as
    | { id: string; slug: string; title: string; template: string; showInSitemap: boolean; updatedAt?: string; bodyHtml?: string }
    | undefined;
  const title =
    matched?.title ||
    (slug === 'privacy-policy'
      ? 'Privacy Policy'
      : slug === 'disclaimer'
        ? 'Disclaimer'
        : 'Terms of Use');
  const email = data.settings.contactEmail || 'info@salikramtimalsina.com.np';
  const resolvedHtml = matched?.bodyHtml || customHtml;

  return (
    <article className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
      <SectionTitle
        eyebrow="LEGAL"
        title={title}
        subtitle={`Last updated · ${matched?.updatedAt?.slice(0, 10) || new Date().toISOString().slice(0, 10)}`}
      />
      {resolvedHtml ? (
        <div
          className="prose prose-slate dark:prose-invert max-w-none text-sm sm:text-base leading-relaxed"
          dangerouslySetInnerHTML={{ __html: resolvedHtml }}
        />
      ) : slug === 'disclaimer' ? (
        <div className="space-y-4 text-sm sm:text-base text-[#374151] dark:text-slate-300 leading-relaxed">
          <p>
            The articles, literary reflections, travel notes, photographs, and videos published on{' '}
            <strong>Salikram Timalsina — Digital Space</strong> reflect personal perspectives, creative work, and observations shared for general informational and reading purposes.
          </p>
          <p>
            All original writing, photography, and media remain the intellectual property of Salikram Timalsina unless explicitly credited otherwise. External social embeds or links point to public platforms and remain subject to those respective services.
          </p>
          <p>
            If you have any questions or notices regarding attributed content, please contact{' '}
            <a href={`mailto:${email}`} className="text-[#FF7000] font-semibold underline">
              {email}
            </a>
            .
          </p>
        </div>
      ) : slug === 'terms-of-service' ? (
        <div className="space-y-4 text-sm sm:text-base text-[#374151] dark:text-slate-300 leading-relaxed">
          <p>
            By reading or interacting with <strong>Salikram Timalsina — Digital Space</strong>, you agree to use published essays, literature, travel stories, photographs, and videos respectfully for personal, non-commercial reading.
          </p>
          <p>
            Please do not republish full works, photography, or videos without permission or clear credit. Submitted comments and guestbook notes are moderated for courtesy and relevance.
          </p>
          <p>
            For permissions or inquiries, contact{' '}
            <a href={`mailto:${email}`} className="text-[#FF7000] font-semibold underline">
              {email}
            </a>
            .
          </p>
        </div>
      ) : (
        <div className="space-y-4 text-sm sm:text-base text-[#374151] dark:text-slate-300 leading-relaxed">
          <p>
            Welcome to <strong>Salikram Timalsina — Digital Space</strong>. We respect your privacy and limit data collection strictly to what you voluntarily submit through the contact form, guestbook, or newsletter subscription.
          </p>
          <p>
            Visitor clock and language preferences are handled locally in your browser. Your timezone is never stored as personal profiling data.
          </p>
          <p>
            For questions about this policy or to request removal of a submission, write to{' '}
            <a href={`mailto:${email}`} className="text-[#FF7000] font-semibold underline">
              {email}
            </a>
            .
          </p>
        </div>
      )}
    </article>
  );
}

export function SitemapPage({
  data,
  pageVisibility,
}: {
  data: PublicBootstrapData;
  pageVisibility?: Record<string, boolean>;
}) {
  const showResources = pageVisibility?.resources === true || pageVisibility?.downloads === true;
  const showSocial = pageVisibility?.social === true;
  const showLifeLately = pageVisibility?.['life-lately'] === true;

  const mainLinks = [
    { href: '/welcome', label: 'Welcome Screen' },
    { href: '/', label: 'Homepage' },
    { href: '/articles', label: 'Articles' },
    { href: '/literature', label: 'Nepali Literature' },
    { href: '/travel', label: 'Travel Diaries' },
    { href: '/gallery', label: 'Photos' },
    { href: '/videos', label: 'Videos' },
    { href: '/about', label: 'About Me' },
    { href: '/contact', label: 'Contact & Guestbook' },
    ...(showResources ? [{ href: '/resources', label: 'Learning Resources' }, { href: '/downloads', label: 'Downloads' }] : []),
    ...(showSocial ? [{ href: '/social', label: 'Social Wall' }] : []),
    ...(showLifeLately ? [{ href: '/life-lately', label: 'Life Lately' }] : []),
    { href: '/rss', label: 'RSS Feed' },
    { href: '/privacy-policy', label: 'Privacy Policy' },
    { href: '/disclaimer', label: 'Disclaimer' },
    { href: '/terms-of-service', label: 'Terms of Use' },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <SectionTitle eyebrow="NAVIGATION" title="Sitemap" subtitle="Directory of published sections, essays, and visual galleries." />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <div className="space-y-3">
          <h2 className="font-v2-serif font-bold text-lg text-[#0B1930] dark:text-white">Main Sections</h2>
          <ul className="space-y-2 text-sm">
            {mainLinks.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="text-[#374151] dark:text-slate-300 hover:text-[#FF7000]">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-3 md:col-span-2">
          <h2 className="font-v2-serif font-bold text-lg text-[#0B1930] dark:text-white">Articles ({data.articles.length})</h2>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
            {data.articles.slice(0, 20).map((a) => (
              <li key={a.id}>
                <Link href={`/articles/${a.slug}`} className="text-[#374151] dark:text-slate-300 hover:text-[#FF7000] line-clamp-1">
                  {a.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        {showResources && data.documents.length > 0 && (
          <div className="space-y-3">
            <h2 className="font-v2-serif font-bold text-lg text-[#0B1930] dark:text-white">Resources ({data.documents.length})</h2>
            <ul className="space-y-2 text-sm">
              {data.documents.slice(0, 20).map((d) => (
                <li key={d.id}>
                  <Link href={`/documents/${d.slug}`} className="text-[#374151] dark:text-slate-300 hover:text-[#FF7000] flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-[#FF7000] shrink-0" />
                    <span className="line-clamp-1">{d.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

export function RssFeedPage({ data }: { data: PublicBootstrapData }) {
  const [copied, setCopied] = useState(false);
  const feedUrl = typeof window !== 'undefined' ? `${window.location.origin}/rss.xml` : 'https://salikramtimalsina.com.np/rss.xml';

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <SectionTitle eyebrow="SYNDICATION" title="RSS Feed" subtitle="Follow new essays and dispatches in your preferred feed reader." />
      <div className="p-5 rounded-2xl border border-[#E5E7EB] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-10 h-10 rounded-xl bg-[#FFF1E5] dark:bg-[#FF7000]/15 text-[#FF7000] flex items-center justify-center shrink-0">
            <Rss className="w-5 h-5" />
          </span>
          <code className="text-xs sm:text-sm font-mono text-[#0B1930] dark:text-slate-200 truncate">{feedUrl}</code>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(feedUrl).catch(() => {});
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] text-xs font-semibold hover:border-[#FF7000]"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{copied ? 'Copied' : 'Copy URL'}</span>
          </button>
          <a
            href="/rss.xml"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF7000] hover:bg-[#DE5800] text-white text-xs font-semibold"
          >
            <span>Open XML</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      <div className="divide-y divide-[#E5E7EB] dark:divide-[#1C3554]">
        {data.articles.slice(0, 12).map((a) => (
          <Link key={a.id} href={`/articles/${a.slug}`} className="block py-4 group">
            <p className="text-xs text-[#64748B] dark:text-slate-400">{a.publishedAt || 'Recent'} · {a.category}</p>
            <h2 className="font-v2-serif font-bold text-lg text-[#0B1930] dark:text-white group-hover:text-[#FF7000] mt-0.5">{a.title}</h2>
            <p className="text-sm text-[#374151] dark:text-slate-300 line-clamp-2 mt-1">{a.excerpt}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function NewsletterConfirmPage({ data }: { data: PublicBootstrapData }) {
  const { query } = useRouter();
  const token = query.get('token') || '';
  const [state, setState] = useState<'loading' | 'ok' | 'err'>(token ? 'loading' : 'err');
  const [msg, setMsg] = useState(token ? 'Confirming your subscription...' : 'Confirmation token missing.');

  useEffect(() => {
    if (!token) return;
    confirmNewsletter(token)
      .then((res) => {
        setState('ok');
        setMsg(res.message || `Thank you for subscribing to ${data.settings.siteName || 'Salikram Timalsina — Digital Space'}.`);
      })
      .catch((e) => {
        setState('err');
        setMsg((e as Error).message || 'This confirmation link is invalid or expired.');
      });
  }, [token, data.settings.siteName]);

  return (
    <div className="max-w-lg mx-auto px-6 py-20 text-center space-y-4">
      {state === 'ok' ? (
        <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
      ) : state === 'err' ? (
        <XCircle className="w-12 h-12 text-red-500 mx-auto" />
      ) : null}
      <h1 className="font-v2-serif font-bold text-3xl text-[#0B1930] dark:text-white">
        {state === 'ok' ? 'Subscription Confirmed' : state === 'err' ? 'Confirmation Failed' : 'Confirming...'}
      </h1>
      <p className="text-sm text-[#64748B] dark:text-slate-400">{msg}</p>
      <Link href="/" className="inline-flex px-6 py-2.5 rounded-full bg-[#FF7000] hover:bg-[#DE5800] text-white text-sm font-semibold">
        Return Home
      </Link>
    </div>
  );
}

export function NewsletterUnsubscribePage({ data }: { data: PublicBootstrapData }) {
  const { query } = useRouter();
  const token = query.get('token') || '';
  const [state, setState] = useState<'loading' | 'ok' | 'err'>(token ? 'loading' : 'err');
  const [msg, setMsg] = useState(token ? 'Updating your subscription preference...' : 'Unsubscribe token missing.');

  useEffect(() => {
    if (!token) return;
    unsubscribeNewsletter({ token })
      .then((res) => {
        setState('ok');
        setMsg(res.message || `You have been unsubscribed from ${data.settings.siteName || 'Salikram Timalsina — Digital Space'}.`);
      })
      .catch((e) => {
        setState('err');
        setMsg((e as Error).message || 'This unsubscribe link is invalid or expired.');
      });
  }, [token, data.settings.siteName]);

  return (
    <div className="max-w-lg mx-auto px-6 py-20 text-center space-y-4">
      {state === 'ok' ? (
        <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
      ) : state === 'err' ? (
        <XCircle className="w-12 h-12 text-red-500 mx-auto" />
      ) : null}
      <h1 className="font-v2-serif font-bold text-3xl text-[#0B1930] dark:text-white">
        {state === 'ok' ? 'Unsubscribed' : state === 'err' ? 'Link Invalid' : 'Processing...'}
      </h1>
      <p className="text-sm text-[#64748B] dark:text-slate-400">{msg}</p>
      <Link href="/" className="inline-flex px-6 py-2.5 rounded-full bg-[#FF7000] hover:bg-[#DE5800] text-white text-sm font-semibold">
        Return Home
      </Link>
    </div>
  );
}
