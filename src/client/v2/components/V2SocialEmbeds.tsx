import React, { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { isTrustedIframeEmbedUrl, parseSocialPostUrl } from '../../../shared/socialEmbeds';
import type { SocialPostRecord } from '../../../shared/v2Types';
import { V2ResilientImg, V2SocialIcon } from './V2EditorialUI';

export function V2SocialEmbedPostCard({ post }: { post: SocialPostRecord }) {
  const [iframeFailed, setIframeFailed] = useState(false);
  const parsed = parseSocialPostUrl(post.postUrl);
  const canEmbedIframe =
    !iframeFailed &&
    parsed.ok &&
    parsed.supportsIframe &&
    Boolean(parsed.embedSrc) &&
    isTrustedIframeEmbedUrl(parsed.embedSrc);

  const iframeHeightClass =
    parsed.platform === 'youtube'
      ? 'aspect-video'
      : parsed.platform === 'instagram' || parsed.platform === 'tiktok'
        ? 'h-[360px]'
        : 'h-[280px]';

  return (
    <article className="rounded-xl border border-[#E5E7EB] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] overflow-hidden shadow-2xs">
      <div className="px-3.5 py-2.5 border-b border-[#E5E7EB]/80 dark:border-[#1C3554] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-7 h-7 rounded-full bg-[#FFF1E5] dark:bg-[#FF7000]/15 text-[#FF7000] flex items-center justify-center shrink-0">
            <V2SocialIcon platform={post.platform} className="w-3.5 h-3.5" />
          </span>
          <div className="min-w-0 leading-tight">
            <p className="text-xs font-semibold text-[#0B1930] dark:text-white capitalize truncate">
              {parsed.ok ? parsed.label : post.platform}
            </p>
            {post.handle && (
              <p className="text-[11px] text-[#64748B] dark:text-slate-400 truncate">{post.handle}</p>
            )}
          </div>
        </div>
        {parsed.ok && parsed.canonicalUrl && (
          <a
            href={parsed.canonicalUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open ${parsed.label} post`}
            className="text-xs font-medium text-[#FF7000] hover:text-[#DE5800] inline-flex items-center gap-1 shrink-0"
          >
            <span>Open</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>

      {canEmbedIframe && parsed.embedSrc ? (
        <div className="w-full bg-slate-950/5 dark:bg-black/30">
          <iframe
            src={parsed.embedSrc}
            title={post.caption ? `${parsed.label}: ${post.caption.slice(0, 60)}` : `${parsed.label} post`}
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            onError={() => setIframeFailed(true)}
            className={`w-full border-0 ${iframeHeightClass}`}
          />
        </div>
      ) : post.mediaUrl ? (
        <div className="aspect-[16/10] w-full bg-slate-100 dark:bg-[#081B32] overflow-hidden">
          <V2ResilientImg
            src={post.mediaUrl}
            alt={post.caption || `${post.platform} post`}
            className="w-full h-full object-cover"
          />
        </div>
      ) : null}

      {(post.caption || parsed.ok) && (
        <div className="p-3.5 space-y-2">
          {post.caption && (
            <p className="text-[13px] leading-relaxed text-[#374151] dark:text-slate-300 line-clamp-4">
              {post.caption}
            </p>
          )}
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#64748B] dark:text-slate-400">
            <span>{post.postedAt ? post.postedAt.slice(0, 10) : ''}</span>
            {parsed.ok && parsed.canonicalUrl && (
              <a
                href={parsed.canonicalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#FF7000] hover:underline inline-flex items-center gap-1"
              >
                <span>View post</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
