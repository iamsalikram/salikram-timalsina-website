import type { AutomaticInArticleAdSettings } from './types';

export interface TocHeading {
  id: string;
  level: 2 | 3 | 4;
  text: string;
}

export interface ReadingStats {
  words: number;
  characters: number;
  readingTimeLabel: string;
  paragraphs: number;
}

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

const STRIP_ENTIRE_TAGS = new Set([
  'script', 'style', 'object', 'applet', 'embed', 'form', 'textarea', 'select', 'option', 'meta', 'base', 'link', 'noscript', 'template',
]);

const ALLOWED_TAGS = new Set([
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'p', 'div', 'span', 'br', 'hr',
  'strong', 'b', 'em', 'i', 'u', 's', 'del', 'ins', 'mark', 'sub', 'sup', 'small',
  'blockquote', 'q', 'cite', 'code', 'pre', 'kbd',
  'ul', 'ol', 'li', 'dl', 'dt', 'dd',
  'a', 'img', 'figure', 'figcaption', 'picture', 'source',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'colgroup', 'col', 'caption',
  'details', 'summary', 'section', 'article', 'aside', 'header', 'footer',
  'video', 'iframe', 'input', 'label',
]);

const ALLOWED_GLOBAL_ATTRS = new Set([
  'id', 'class', 'title', 'dir', 'lang', 'role', 'tabindex',
  'aria-label', 'aria-labelledby', 'aria-hidden',
]);

const ALLOWED_TAG_ATTRS: Record<string, Set<string>> = {
  a: new Set(['href', 'target', 'rel', 'download']),
  img: new Set(['src', 'alt', 'width', 'height', 'loading', 'decoding']),
  video: new Set(['src', 'poster', 'controls', 'preload', 'width', 'height']),
  source: new Set(['src', 'type']),
  iframe: new Set(['src', 'title', 'width', 'height', 'allow', 'allowfullscreen', 'frameborder', 'loading']),
  td: new Set(['colspan', 'rowspan', 'scope']),
  th: new Set(['colspan', 'rowspan', 'scope']),
  col: new Set(['span']),
  colgroup: new Set(['span']),
  ol: new Set(['start', 'type', 'reversed']),
  li: new Set(['value', 'data-checked', 'data-type']),
  ul: new Set(['data-type']),
  input: new Set(['type', 'checked', 'disabled']),
  div: new Set([
    'data-cms-ad', 'data-ad-id', 'data-ad-slot', 'data-ad-align', 'data-ad-label',
    'data-cms-callout', 'data-callout-type', 'data-cms-button', 'data-cms-gallery',
    'data-cms-doc', 'data-cms-toc', 'data-cms-related',
  ]),
  section: new Set(['data-cms-ad', 'data-cms-callout']),
  p: new Set(['data-placeholder']),
};

const SAFE_STYLE_PROPS = new Set([
  'color', 'background-color', 'text-align', 'font-weight', 'font-style', 'text-decoration',
  'width', 'max-width', 'height', 'border-radius', 'margin', 'margin-left', 'margin-right',
  'margin-top', 'margin-bottom', 'padding', 'border', 'border-color',
]);

function isSafeCssValue(val: string): boolean {
  const lower = val.toLowerCase();
  if (lower.includes('expression(') || lower.includes('javascript:') || lower.includes('vbscript:') || lower.includes('url(') || lower.includes('behavior:')) {
    return false;
  }
  return /^[#a-z0-9\s.,%()\-_/]+$/i.test(val);
}

function sanitizeInlineStyle(raw: string): string {
  const out: string[] = [];
  for (const part of raw.split(';')) {
    const colon = part.indexOf(':');
    if (colon <= 0) continue;
    const prop = part.slice(0, colon).trim().toLowerCase();
    const val = part.slice(colon + 1).trim();
    if (!SAFE_STYLE_PROPS.has(prop)) continue;
    if (!val || !isSafeCssValue(val)) continue;
    out.push(`${prop}: ${val}`);
  }
  return out.join('; ');
}

export function sanitizeCmsUrl(url: string, allowRelative = true): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (allowRelative && (trimmed.startsWith('/') || trimmed.startsWith('#') || trimmed.startsWith('?'))) {
    return trimmed.startsWith('//') ? '' : trimmed;
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('http://') || lower.startsWith('https://') || lower.startsWith('mailto:') || lower.startsWith('tel:')) {
    return trimmed;
  }
  return '';
}

function isAllowedIframeSrc(url: string): boolean {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'www.youtube.com' ||
      host === 'youtube.com' ||
      host === 'www.youtube-nocookie.com' ||
      host === 'player.vimeo.com'
    );
  } catch {
    return false;
  }
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function decodeBasicEntities(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function parseAttributes(rawAttrs: string): Array<{ name: string; value: string }> {
  const attrs: Array<{ name: string; value: string }> = [];
  const regex = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(rawAttrs)) !== null) {
    const name = match[1].toLowerCase();
    const rawVal = match[2] ?? match[3] ?? match[4] ?? '';
    attrs.push({ name, value: decodeBasicEntities(rawVal) });
  }
  return attrs;
}

/**
 * Workers-compatible HTML sanitizer preserving safe rich editorial HTML, tables,
 * Tiptap callouts, buttons, task lists, Nepali Devanagari Unicode text, and CMS ad nodes
 * while stripping scripts, event handlers, javascript: URLs, and unsafe embeds.
 */
export function sanitizeRichArticleHtml(html: string): string {
  if (!html || typeof html !== 'string') return '';

  // Remove HTML comments and dangerous tags with their entire body content
  let clean = html.replace(/<!--[\s\S]*?-->/g, '');
  for (const dangerous of STRIP_ENTIRE_TAGS) {
    const blockRe = new RegExp(`<${dangerous}\\b[^>]*>[\\s\\S]*?<\\/${dangerous}>`, 'gi');
    clean = clean.replace(blockRe, '');
    const openOnlyRe = new RegExp(`<${dangerous}\\b[^>]*\\/?>`, 'gi');
    clean = clean.replace(openOnlyRe, '');
  }

  // Transform tags one-by-one while leaving text nodes (including Devanagari) untouched
  return clean.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>/g, (full, slash: string, tagRaw: string, rawAttrs: string) => {
    const tag = tagRaw.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) {
      return '';
    }
    if (slash) {
      return VOID_TAGS.has(tag) ? '' : `</${tag}>`;
    }

    const attrs = parseAttributes(rawAttrs);
    const keptAttrs: string[] = [];
    const tagAllowed = ALLOWED_TAG_ATTRS[tag];
    let hasTargetBlank = false;
    let relVal = '';
    let iframeOk = tag !== 'iframe';

    for (const { name, value } of attrs) {
      if (name.startsWith('on')) continue; // strip all event handlers

      const isAllowed =
        ALLOWED_GLOBAL_ATTRS.has(name) ||
        (tagAllowed && tagAllowed.has(name)) ||
        (name.startsWith('data-cms-') && /^data-cms-[a-z0-9-]+$/.test(name));

      if (name === 'style') {
        const sanitizedStyle = sanitizeInlineStyle(value);
        if (sanitizedStyle) keptAttrs.push(`style="${escapeHtmlAttr(sanitizedStyle)}"`);
        continue;
      }

      if (!isAllowed) continue;

      if (name === 'href' || name === 'src' || name === 'poster') {
        const safe = sanitizeCmsUrl(value, name !== 'src' || !tag.includes('iframe'));
        if (!safe) {
          if (tag === 'iframe') iframeOk = false;
          continue;
        }
        if (tag === 'iframe' && name === 'src') {
          iframeOk = isAllowedIframeSrc(safe);
          if (!iframeOk) continue;
        }
        keptAttrs.push(`${name}="${escapeHtmlAttr(safe)}"`);
        continue;
      }

      if (tag === 'input' && name === 'type') {
        if (value.toLowerCase() !== 'checkbox') continue;
        keptAttrs.push('type="checkbox"');
        continue;
      }

      if (name === 'target') {
        if (value === '_blank') {
          hasTargetBlank = true;
          keptAttrs.push('target="_blank"');
        }
        continue;
      }

      if (name === 'rel') {
        relVal = value;
        continue;
      }

      if (name === 'disabled' || name === 'checked' || name === 'reversed' || name === 'allowfullscreen' || name === 'controls') {
        keptAttrs.push(name);
        continue;
      }

      keptAttrs.push(`${name}="${escapeHtmlAttr(value)}"`);
    }

    if (tag === 'iframe' && !iframeOk) {
      return '';
    }

    if (tag === 'input') {
      // Ensure task-list checkboxes stay inert read-only visually
      if (!keptAttrs.some((a) => a === 'disabled')) keptAttrs.push('disabled');
    }

    if (tag === 'a' && (hasTargetBlank || relVal)) {
      const tokens = new Set(relVal.split(/\s+/).filter(Boolean));
      if (hasTargetBlank) {
        tokens.add('noopener');
        tokens.add('noreferrer');
      }
      if (tokens.size > 0) {
        keptAttrs.push(`rel="${escapeHtmlAttr(Array.from(tokens).join(' '))}"`);
      }
    }

    const selfClose = rawAttrs.trim().endsWith('/') && VOID_TAGS.has(tag);
    const attrString = keptAttrs.length > 0 ? ` ${keptAttrs.join(' ')}` : '';
    return selfClose ? `<${tag}${attrString} />` : `<${tag}${attrString}>`;
  });
}

export function stripHtmlToPlainText(html: string): string {
  return (html || '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Counts words accurately for both Latin/English and Nepali/Devanagari scripts (\u0900-\u097F).
 */
export function computeReadingStats(html: string, manualLabel?: string): ReadingStats {
  const plain = stripHtmlToPlainText(html);
  const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
  const characters = plain.length;
  const paragraphs = (html.match(/<p\b[^>]*>/gi) || []).length;
  const minutes = Math.max(1, Math.ceil(words / 200));
  return {
    words,
    characters,
    paragraphs,
    readingTimeLabel: manualLabel?.trim() || `${minutes} min read`,
  };
}

function slugifyHeadingId(text: string, index: number): string {
  const ascii = text
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 64);
  return ascii ? `sec-${ascii}-${index}` : `section-${index}`;
}

export function extractHeadingsAndInjectIds(html: string): { html: string; headings: TocHeading[] } {
  const headings: TocHeading[] = [];
  let idx = 0;
  const updated = (html || '').replace(/<h([234])([^>]*)>([\s\S]*?)<\/h\1>/gi, (_full, levelStr: string, attrs: string, inner: string) => {
    idx += 1;
    const level = Number(levelStr) as 2 | 3 | 4;
    const text = stripHtmlToPlainText(inner);
    if (!text) return _full;
    const idMatch = attrs.match(/\bid=["']([^"']+)["']/i);
    const id = idMatch ? idMatch[1] : slugifyHeadingId(text, idx);
    headings.push({ id, level, text });
    if (idMatch) return `<h${level}${attrs}>${inner}</h${level}>`;
    return `<h${level} id="${escapeHtmlAttr(id)}"${attrs}>${inner}</h${level}>`;
  });
  return { html: updated, headings };
}

/**
 * Splits top-level HTML blocks cleanly without breaking nested tables, lists, blockquotes,
 * figures, callouts, galleries, or media containers.
 */
export function splitTopLevelHtmlBlocks(html: string): string[] {
  const blocks: string[] = [];
  const src = (html || '').trim();
  if (!src) return blocks;

  const stack: string[] = [];
  let lastIdx = 0;
  const tagRegex = /<\/?([a-zA-Z][a-zA-Z0-9-]*)[^>]*>/g;
  let match: RegExpExecArray | null;

  while ((match = tagRegex.exec(src)) !== null) {
    const token = match[0];
    const isClosing = token.startsWith('</');
    const isSelfClosing = token.endsWith('/>') || VOID_TAGS.has(match[1].toLowerCase());
    const tag = match[1].toLowerCase();

    if (stack.length === 0 && match.index > lastIdx) {
      const textChunk = src.slice(lastIdx, match.index).trim();
      if (textChunk) blocks.push(textChunk);
      lastIdx = match.index;
    }

    if (isSelfClosing) {
      if (stack.length === 0) {
        blocks.push(src.slice(lastIdx, tagRegex.lastIndex).trim());
        lastIdx = tagRegex.lastIndex;
      }
      continue;
    }

    if (!isClosing) {
      stack.push(tag);
    } else {
      // Pop matching open tag cleanly
      const popIdx = stack.lastIndexOf(tag);
      if (popIdx !== -1) {
        stack.splice(popIdx);
      }
      if (stack.length === 0) {
        const block = src.slice(lastIdx, tagRegex.lastIndex).trim();
        if (block) blocks.push(block);
        lastIdx = tagRegex.lastIndex;
      }
    }
  }

  if (lastIdx < src.length) {
    const tail = src.slice(lastIdx).trim();
    if (tail) blocks.push(tail);
  }

  return blocks.filter(Boolean);
}

export type ArticleRenderSegment =
  | { kind: 'html'; html: string }
  | { kind: 'ad'; source: 'manual' | 'auto'; placementKey: string; adId?: string; align?: 'left' | 'center' | 'right'; customLabel?: string };

function isStandaloneParagraphBlock(block: string): boolean {
  const trimmed = block.trim();
  if (!/^<p\b/i.test(trimmed) || !/<\/p>$/i.test(trimmed)) return false;
  // Never treat image-only or empty paragraphs as safe split anchor if it contains media
  if (/<(img|video|iframe|table|figure|ul|ol|blockquote)\b/i.test(trimmed)) return false;
  return stripHtmlToPlainText(trimmed).length >= 25;
}

function isProtectedStructure(block: string): boolean {
  return /^<(h[1-6]|table|ul|ol|figure|blockquote|pre|video|iframe|details)\b/i.test(block.trim()) ||
    /data-cms-(callout|gallery|doc|toc|related)/i.test(block);
}

/**
 * Structured HTML block segmenter for manual `[data-cms-ad]` placeholders and
 * safe automatic in-article advertisements. Never injects ads inside tables,
 * lists, headings, galleries, blockquotes, or code blocks.
 */
export function buildArticleRenderSegments(
  html: string,
  options: {
    allowManualAds: boolean;
    allowAutoAds: boolean;
    autoSettings: AutomaticInArticleAdSettings;
    articleWords: number;
    articleCategory?: string;
    articleTags?: string[];
    articleSlug?: string;
    maxAutoOverride?: number | null;
  }
): ArticleRenderSegment[] {
  const topBlocks = splitTopLevelHtmlBlocks(html);
  const segments: ArticleRenderSegment[] = [];

  const categoryLower = (options.articleCategory || '').toLowerCase();
  const tagsLower = (options.articleTags || []).map((t) => t.toLowerCase());
  const slugLower = (options.articleSlug || '').toLowerCase();

  const excludedByRule =
    options.autoSettings.excludedCategories.some((c) => c.toLowerCase() === categoryLower) ||
    options.autoSettings.excludedTags.some((t) => tagsLower.includes(t.toLowerCase())) ||
    options.autoSettings.excludedSlugs.some((s) => s.toLowerCase() === slugLower);

  const canRunAuto =
    options.allowAutoAds &&
    options.autoSettings.enabled &&
    !excludedByRule &&
    options.articleWords >= Math.max(50, options.autoSettings.minWordCount || 0);

  const maxAuto = Math.max(
    0,
    options.maxAutoOverride !== undefined && options.maxAutoOverride !== null
      ? options.maxAutoOverride
      : options.autoSettings.maxAdsPerArticle
  );
  const firstAfter = Math.max(1, options.autoSettings.firstAfterParagraph || 3);
  const repeatEvery = Math.max(2, options.autoSettings.repeatEveryParagraphs || 4);
  const minGap = Math.max(1, options.autoSettings.minParagraphSpacing || 2);

  let paragraphCount = 0;
  let lastAdParagraph = -999;
  let autoCount = 0;
  let htmlBuffer: string[] = [];

  const flushHtml = () => {
    if (htmlBuffer.length > 0) {
      segments.push({ kind: 'html', html: htmlBuffer.join('\n') });
      htmlBuffer = [];
    }
  };

  for (let i = 0; i < topBlocks.length; i++) {
    const block = topBlocks[i];

    // Check explicit manual [data-cms-ad] node
    if (/data-cms-ad/i.test(block)) {
      flushHtml();
      if (options.allowManualAds) {
        const adIdMatch = block.match(/data-ad-id=["']([^"']*)["']/i);
        const slotMatch = block.match(/data-ad-slot=["']([^"']*)["']/i);
        const alignMatch = block.match(/data-ad-align=["'](left|center|right)["']/i);
        const labelMatch = block.match(/data-ad-label=["']([^"']*)["']/i);
        segments.push({
          kind: 'ad',
          source: 'manual',
          placementKey: slotMatch?.[1] || 'article_manual_inline',
          adId: adIdMatch?.[1] || undefined,
          align: (alignMatch?.[1] as 'left' | 'center' | 'right') || 'center',
          customLabel: labelMatch?.[1] || undefined,
        });
        lastAdParagraph = paragraphCount;
      }
      continue;
    }

    htmlBuffer.push(block);

    if (isStandaloneParagraphBlock(block)) {
      paragraphCount += 1;

      if (canRunAuto && autoCount < maxAuto) {
        const nextBlock = topBlocks[i + 1] || '';
        // Do not place right after or immediately before headings/protected blocks if avoided
        const nextIsProtected = options.autoSettings.avoidHeadingsMediaTables && isProtectedStructure(nextBlock);
        const prevIsHeading = options.autoSettings.avoidHeadingsMediaTables && i > 0 && /^<h[1-6]\b/i.test(topBlocks[i - 1]);
        const respectsSpacing = paragraphCount - lastAdParagraph >= minGap;
        const hitsCadence =
          paragraphCount === firstAfter ||
          (paragraphCount > firstAfter && (paragraphCount - firstAfter) % repeatEvery === 0);

        // If skipManualAdSections and next block is a manual ad, skip inserting duplicate right before it
        const nextIsManualAd = options.autoSettings.skipManualAdSections && /data-cms-ad/i.test(nextBlock);

        if (hitsCadence && respectsSpacing && !nextIsProtected && !prevIsHeading && !nextIsManualAd) {
          flushHtml();
          autoCount += 1;
          lastAdParagraph = paragraphCount;
          segments.push({
            kind: 'ad',
            source: 'auto',
            placementKey: `article_auto_${Math.min(3, autoCount)}`,
            adId: options.autoSettings.defaultAdId || undefined,
            align: 'center',
          });
        }
      }
    }
  }

  flushHtml();
  return segments;
}

export function sanitizePageContent(content: Record<string, unknown> | undefined | null): Record<string, unknown> {
  if (!content || typeof content !== 'object' || Array.isArray(content)) return {};
  const next: Record<string, unknown> = { ...content };
  if (typeof next.bodyHtml === 'string') {
    next.bodyHtml = sanitizeRichArticleHtml(next.bodyHtml);
  }
  if (typeof next.intro === 'string' && /<[a-z][\s\S]*>/i.test(next.intro)) {
    next.intro = sanitizeRichArticleHtml(next.intro);
  }
  if (typeof next.journeyText === 'string' && /<[a-z][\s\S]*>/i.test(next.journeyText)) {
    next.journeyText = sanitizeRichArticleHtml(next.journeyText);
  }
  if (typeof next.closingText === 'string' && /<[a-z][\s\S]*>/i.test(next.closingText)) {
    next.closingText = sanitizeRichArticleHtml(next.closingText);
  }
  if (typeof next.portraitImage === 'string') {
    next.portraitImage = sanitizeCmsUrl(next.portraitImage) || next.portraitImage;
  }
  if (Array.isArray(next.sections)) {
    next.sections = next.sections.map((sec) => {
      if (!sec || typeof sec !== 'object') return sec;
      const obj = { ...(sec as Record<string, unknown>) };
      if (typeof obj.body === 'string' && /<[a-z][\s\S]*>/i.test(obj.body)) {
        obj.body = sanitizeRichArticleHtml(obj.body);
      }
      return obj;
    });
  }
  return next;
}

