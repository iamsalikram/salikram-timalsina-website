import type { SocialPlatformKey } from './v2Types';

export interface ParsedSocialEmbed {
  ok: boolean;
  platform: SocialPlatformKey | 'unknown';
  canonicalUrl: string;
  embedSrc: string | null;
  supportsIframe: boolean;
  embedType: 'iframe' | 'card' | 'invalid';
  label: string;
  reason?: string;
}

const ALLOWED_EMBED_HOSTS: Record<string, SocialPlatformKey> = {
  'youtube.com': 'youtube',
  'www.youtube.com': 'youtube',
  'm.youtube.com': 'youtube',
  'youtu.be': 'youtube',
  'www.youtube-nocookie.com': 'youtube',
  'youtube-nocookie.com': 'youtube',
  'instagram.com': 'instagram',
  'www.instagram.com': 'instagram',
  'facebook.com': 'facebook',
  'www.facebook.com': 'facebook',
  'm.facebook.com': 'facebook',
  'fb.watch': 'facebook',
  'tiktok.com': 'tiktok',
  'www.tiktok.com': 'tiktok',
  'x.com': 'x',
  'www.x.com': 'x',
  'twitter.com': 'x',
  'www.twitter.com': 'x',
  'linkedin.com': 'linkedin',
  'www.linkedin.com': 'linkedin',
};

const PLATFORM_LABELS: Record<SocialPlatformKey, string> = {
  youtube: 'YouTube',
  instagram: 'Instagram',
  facebook: 'Facebook',
  tiktok: 'TikTok',
  x: 'X (Twitter)',
  linkedin: 'LinkedIn',
};

export function extractYouTubeVideoId(parsed: URL): string | null {
  const host = parsed.hostname.toLowerCase();
  if (host === 'youtu.be') {
    const id = parsed.pathname.split('/').filter(Boolean)[0] || '';
    return /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : null;
  }
  const v = parsed.searchParams.get('v');
  if (v && /^[A-Za-z0-9_-]{6,20}$/.test(v)) return v;
  const parts = parsed.pathname.split('/').filter(Boolean);
  if (parts.length >= 2 && (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live')) {
    return /^[A-Za-z0-9_-]{6,20}$/.test(parts[1]) ? parts[1] : null;
  }
  return null;
}

/**
 * Validates and converts a pasted public social URL into a safe, allowlisted
 * HTTPS iframe embed or clean fallback external post card.
 * Rejects executable HTML/script payloads, non-HTTPS protocols, and unknown hosts.
 */
export function parseSocialPostUrl(rawInput: string): ParsedSocialEmbed {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) {
    return {
      ok: false,
      platform: 'unknown',
      canonicalUrl: '',
      embedSrc: null,
      supportsIframe: false,
      embedType: 'invalid',
      label: 'Empty URL',
      reason: 'Please paste a public HTTPS URL from YouTube, Instagram, Facebook, TikTok, X, or LinkedIn.',
    };
  }

  if (/[<>]/.test(trimmed) || /^javascript:/i.test(trimmed) || /^data:/i.test(trimmed)) {
    return {
      ok: false,
      platform: 'unknown',
      canonicalUrl: '',
      embedSrc: null,
      supportsIframe: false,
      embedType: 'invalid',
      label: 'Unsafe Input',
      reason: 'Raw HTML, scripts, and non-HTTPS schemes are not permitted. Paste a clean public HTTPS URL only.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      platform: 'unknown',
      canonicalUrl: '',
      embedSrc: null,
      supportsIframe: false,
      embedType: 'invalid',
      label: 'Invalid URL',
      reason: 'Invalid URL format. Include https:// at the beginning.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      ok: false,
      platform: 'unknown',
      canonicalUrl: '',
      embedSrc: null,
      supportsIframe: false,
      embedType: 'invalid',
      label: 'HTTPS Required',
      reason: 'Only secure https:// social links are supported.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  const platform = ALLOWED_EMBED_HOSTS[host];
  if (!platform) {
    return {
      ok: false,
      platform: 'unknown',
      canonicalUrl: parsed.toString(),
      embedSrc: null,
      supportsIframe: false,
      embedType: 'invalid',
      label: 'Unsupported Platform',
      reason: 'Supported platforms: YouTube, Instagram, Facebook, TikTok, X (Twitter), and LinkedIn.',
    };
  }

  const label = PLATFORM_LABELS[platform];
  const canonicalUrl = parsed.toString();

  if (platform === 'youtube') {
    const videoId = extractYouTubeVideoId(parsed);
    if (videoId) {
      return {
        ok: true,
        platform,
        canonicalUrl,
        embedSrc: `https://www.youtube-nocookie.com/embed/${videoId}`,
        supportsIframe: true,
        embedType: 'iframe',
        label,
      };
    }
    return {
      ok: true,
      platform,
      canonicalUrl,
      embedSrc: null,
      supportsIframe: false,
      embedType: 'card',
      label,
    };
  }

  if (platform === 'instagram') {
    const parts = parsed.pathname.split('/').filter(Boolean);
    const kind = parts[0];
    const shortcode = parts[1];
    if ((kind === 'p' || kind === 'reel' || kind === 'tv') && shortcode && /^[A-Za-z0-9_-]+$/.test(shortcode)) {
      return {
        ok: true,
        platform,
        canonicalUrl,
        embedSrc: `https://www.instagram.com/${kind}/${shortcode}/embed`,
        supportsIframe: true,
        embedType: 'iframe',
        label,
      };
    }
    return {
      ok: true,
      platform,
      canonicalUrl,
      embedSrc: null,
      supportsIframe: false,
      embedType: 'card',
      label,
    };
  }

  if (platform === 'facebook') {
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    if (cleanPath && cleanPath !== '/') {
      const isVideo = /\/(videos|reel|watch)|fb\.watch/i.test(canonicalUrl);
      const pluginEndpoint = isVideo
        ? 'https://www.facebook.com/plugins/video.php'
        : 'https://www.facebook.com/plugins/post.php';
      return {
        ok: true,
        platform,
        canonicalUrl,
        embedSrc: `${pluginEndpoint}?href=${encodeURIComponent(canonicalUrl)}&show_text=true&width=500`,
        supportsIframe: true,
        embedType: 'iframe',
        label,
      };
    }
    return {
      ok: true,
      platform,
      canonicalUrl,
      embedSrc: null,
      supportsIframe: false,
      embedType: 'card',
      label,
    };
  }

  if (platform === 'tiktok') {
    const match = parsed.pathname.match(/\/video\/(\d+)/);
    if (match?.[1]) {
      return {
        ok: true,
        platform,
        canonicalUrl,
        embedSrc: `https://www.tiktok.com/embed/v2/${match[1]}`,
        supportsIframe: true,
        embedType: 'iframe',
        label,
      };
    }
    return {
      ok: true,
      platform,
      canonicalUrl,
      embedSrc: null,
      supportsIframe: false,
      embedType: 'card',
      label,
    };
  }

  if (platform === 'linkedin') {
    const urnMatch = canonicalUrl.match(/(urn:li:(?:share|ugcPost|activity):\d+)/i);
    if (urnMatch?.[1]) {
      return {
        ok: true,
        platform,
        canonicalUrl,
        embedSrc: `https://www.linkedin.com/embed/feed/update/${urnMatch[1]}`,
        supportsIframe: true,
        embedType: 'iframe',
        label,
      };
    }
    return {
      ok: true,
      platform,
      canonicalUrl,
      embedSrc: null,
      supportsIframe: false,
      embedType: 'card',
      label,
    };
  }

  // X / Twitter renders best as a clean card with direct external link (avoiding untrusted third-party scripts)
  return {
    ok: true,
    platform: 'x',
    canonicalUrl,
    embedSrc: null,
    supportsIframe: false,
    embedType: 'card',
    label,
  };
}

export function isTrustedIframeEmbedUrl(src?: string | null): boolean {
  if (!src || typeof src !== 'string') return false;
  try {
    const u = new URL(src);
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    return (
      host === 'www.youtube-nocookie.com' ||
      host === 'www.instagram.com' ||
      host === 'www.facebook.com' ||
      host === 'www.tiktok.com' ||
      host === 'www.linkedin.com'
    );
  } catch {
    return false;
  }
}
