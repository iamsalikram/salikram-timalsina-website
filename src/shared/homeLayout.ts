import type {
  HomeBlock,
  HomeLayoutDocument,
  PageSidebarConfig,
  SidebarPageSettings,
  SidebarTemplateKey,
  SidebarWidgetItem,
} from './types';

export const SIDEBAR_TEMPLATE_LABELS: { key: SidebarTemplateKey; label: string }[] = [
  { key: 'articles', label: 'Articles Listing' },
  { key: 'articleDetail', label: 'Article Detail' },
  { key: 'videos', label: 'Videos Page' },
  { key: 'videoDetail', label: 'Video Detail' },
  { key: 'gallery', label: 'Gallery Listing' },
  { key: 'galleryAlbum', label: 'Gallery Album' },
  { key: 'documents', label: 'Documents & Resources' },
  { key: 'documentDetail', label: 'Document Detail' },
  { key: 'about', label: 'About Page' },
  { key: 'contact', label: 'Contact Page' },
  { key: 'search', label: 'Search Page' },
  { key: 'privacy', label: 'Privacy Policy' },
  { key: 'terms', label: 'Terms of Service' },
  { key: 'sitemap', label: 'Sitemap Page' },
  { key: 'custom', label: 'Custom Pages' },
];

export const ALL_SIDEBAR_WIDGETS: { id: SidebarWidgetItem['id']; label: string }[] = [
  { id: 'search', label: 'Search Box' },
  { id: 'about_me', label: 'About Me Card' },
  { id: 'toc', label: 'Table of Contents' },
  { id: 'categories', label: 'Categories' },
  { id: 'trending_articles', label: 'Trending Articles' },
  { id: 'recent_articles', label: 'Recent Articles' },
  { id: 'most_viewed_articles', label: 'Most Viewed Articles' },
  { id: 'related_articles', label: 'Related Articles' },
  { id: 'popular_videos', label: 'Popular Videos' },
  { id: 'latest_videos', label: 'Latest Videos' },
  { id: 'latest_documents', label: 'Latest Documents' },
  { id: 'popular_downloads', label: 'Popular Downloads' },
  { id: 'gallery_highlights', label: 'Gallery Highlights' },
  { id: 'ad_sidebar', label: 'Sidebar Advertisement' },
  { id: 'newsletter', label: 'Newsletter Subscription' },
  { id: 'social_links', label: 'Social Links' },
  { id: 'popular_tags', label: 'Popular Tags' },
  { id: 'monthly_archives', label: 'Monthly Archives' },
  { id: 'latest_updates', label: 'Latest Updates' },
  { id: 'custom_text', label: 'Custom Text / Notice' },
];

export function resolveSidebarTemplate(
  config: PageSidebarConfig | undefined,
  template: SidebarTemplateKey
): SidebarPageSettings {
  const fromTemplates = config?.templates?.[template];
  if (fromTemplates) {
    return {
      enabled: fromTemplates.enabled ?? true,
      placement: fromTemplates.placement === 'left' ? 'left' : 'right',
      sticky: fromTemplates.sticky ?? false,
      mobileBehavior: fromTemplates.mobileBehavior || 'bottom',
      widgets: Array.isArray(fromTemplates.widgets) ? fromTemplates.widgets : [],
    };
  }

  const legacyWidgets =
    template === 'articles'
      ? config?.articles
      : template === 'articleDetail'
      ? config?.articleDetail
      : template === 'videos'
      ? config?.videos
      : template === 'videoDetail'
      ? config?.videoDetail
      : template === 'documents' || template === 'documentDetail'
      ? config?.documents
      : undefined;

  if (legacyWidgets && legacyWidgets.length > 0) {
    return {
      enabled: true,
      placement: 'right',
      sticky: template === 'articleDetail',
      mobileBehavior: 'bottom',
      widgets: legacyWidgets,
    };
  }

  // Sensible defaults for remaining templates (gallery, about, contact, search, legal, custom)
  if (template === 'gallery' || template === 'galleryAlbum') {
    return {
      enabled: true,
      placement: 'right',
      sticky: false,
      mobileBehavior: 'bottom',
      widgets: [
        { id: 'categories', label: 'Categories', enabled: true, limit: 6 },
        { id: 'gallery_highlights', label: 'Gallery Highlights', enabled: true, limit: 4 },
        { id: 'ad_sidebar', label: 'Advertisement', enabled: true },
      ],
    };
  }

  if (template === 'search') {
    return {
      enabled: true,
      placement: 'right',
      sticky: false,
      mobileBehavior: 'bottom',
      widgets: [
        { id: 'recent_articles', label: 'Recent Articles', enabled: true, limit: 4 },
        { id: 'latest_documents', label: 'Latest Documents', enabled: true, limit: 3 },
        { id: 'ad_sidebar', label: 'Advertisement', enabled: true },
      ],
    };
  }

  // About, contact, privacy, terms, sitemap, custom default cleanly to optional/off until enabled
  return {
    enabled: false,
    placement: 'right',
    sticky: false,
    mobileBehavior: 'bottom',
    widgets: [
      { id: 'about_me', label: 'About Me Card', enabled: true },
      { id: 'recent_articles', label: 'Recent Articles', enabled: true, limit: 4 },
      { id: 'newsletter', label: 'Newsletter Subscription', enabled: true },
    ],
  };
}

/**
 * Normalizes and sorts blocks into top-level rows plus ordered children for paired rows.
 * Guarantees deterministic rendering order matching `block.order` in Home Manager.
 */
export interface RenderableHomeRow {
  block: HomeBlock;
  children: HomeBlock[];
}

export function buildOrderedHomeRows(blocks: HomeBlock[], includeHidden = false): RenderableHomeRow[] {
  const sorted = [...blocks].sort((a, b) => a.order - b.order);
  const blockMap = new Map<string, HomeBlock>();
  for (const b of sorted) {
    blockMap.set(b.id, b);
  }

  const childrenByParent = new Map<string, HomeBlock[]>();
  const topLevel: HomeBlock[] = [];

  for (const b of sorted) {
    if (!includeHidden && !b.visible) continue;
    const hasValidParent = b.parentId && blockMap.has(b.parentId) && (includeHidden || blockMap.get(b.parentId)?.visible);
    if (hasValidParent && b.parentId) {
      const list = childrenByParent.get(b.parentId) || [];
      list.push(b);
      childrenByParent.set(b.parentId, list);
    } else {
      topLevel.push(b);
    }
  }

  return topLevel.map((block) => ({
    block,
    children: (childrenByParent.get(block.id) || []).sort((a, b) => a.order - b.order),
  }));
}

export function resequenceBlockOrders(blocks: HomeBlock[]): HomeBlock[] {
  const sorted = [...blocks].sort((a, b) => a.order - b.order);
  return sorted.map((blk, idx) => ({ ...blk, order: idx + 1 }));
}

export function duplicateHomeBlock(blocks: HomeBlock[], blockId: string, newIdSuffix?: string): HomeBlock[] {
  const source = blocks.find((b) => b.id === blockId);
  if (!source || source.locked) return blocks;
  const suffix = newIdSuffix || `${Date.now().toString(36)}`;
  const copyId = `blk-${source.type}-${suffix}`;

  const clone: HomeBlock = {
    ...JSON.parse(JSON.stringify(source)),
    id: copyId,
    label: `${source.label} (Copy)`,
    locked: false,
    order: source.order + 0.5,
  };

  // If duplicating a paired row, also clone its direct child blocks so the copy is completely independent!
  const clonedChildren: HomeBlock[] = blocks
    .filter((b) => b.parentId === source.id)
    .sort((a, b) => a.order - b.order)
    .map((child, idx) => ({
      ...JSON.parse(JSON.stringify(child)),
      id: `blk-${child.type}-${suffix}-${idx + 1}`,
      label: `${child.label} (Copy)`,
      parentId: copyId,
      locked: false,
      order: source.order + 0.51 + idx * 0.01,
    }));

  return resequenceBlockOrders([...blocks, clone, ...clonedChildren]);
}

export function moveBlockRelative(
  blocks: HomeBlock[],
  blockId: string,
  direction: 'up' | 'down'
): HomeBlock[] {
  const sorted = [...blocks].sort((a, b) => a.order - b.order);
  const target = sorted.find((b) => b.id === blockId);
  if (!target || target.locked) return blocks;

  // Group top-level items (or siblings inside the same parentId)
  const siblings = sorted.filter((b) => (b.parentId || null) === (target.parentId || null));
  const idx = siblings.findIndex((b) => b.id === blockId);
  if (idx < 0) return blocks;

  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= siblings.length) return blocks;
  if (siblings[swapIdx].locked) return blocks;

  const a = siblings[idx];
  const b = siblings[swapIdx];

  const swapped = sorted.map((item) => {
    if (item.id === a.id) return { ...item, order: b.order };
    if (item.id === b.id) return { ...item, order: a.order };
    return item;
  });

  return resequenceBlockOrders(swapped);
}

export function getBlockVisibilityClasses(
  blk: Pick<HomeBlock, 'visibleDesktop' | 'visibleTablet' | 'visibleMobile'>,
  visibleDisplay: 'block' | 'grid' | 'flex' = 'block'
): string {
  const m = !blk.visibleMobile
    ? 'hidden'
    : visibleDisplay === 'grid'
      ? 'grid'
      : visibleDisplay === 'flex'
        ? 'flex'
        : 'block';
  const t = !blk.visibleTablet
    ? 'md:hidden'
    : visibleDisplay === 'grid'
      ? 'md:grid'
      : visibleDisplay === 'flex'
        ? 'md:flex'
        : 'md:block';
  const d = !blk.visibleDesktop
    ? 'lg:hidden'
    : visibleDisplay === 'grid'
      ? 'lg:grid'
      : visibleDisplay === 'flex'
        ? 'lg:flex'
        : 'lg:block';
  return `${m} ${t} ${d}`;
}

export function validateHomeLayoutDocument(doc: HomeLayoutDocument): string[] {
  const errors: string[] = [];
  if (!doc || !Array.isArray(doc.blocks) || doc.blocks.length === 0) {
    errors.push('Layout must contain at least one block.');
    return errors;
  }
  const seenIds = new Set<string>();
  for (const b of doc.blocks) {
    if (!b.id) errors.push('Every block must have a unique id.');
    if (seenIds.has(b.id)) errors.push(`Duplicate block id detected: ${b.id}`);
    seenIds.add(b.id);
  }
  return errors;
}

export function computePairedGridLayout(
  rowBlock: Pick<HomeBlock, 'content'>,
  renderedChildrenCount: number,
  stackedViewport = false
): {
  mode: 'collapsed' | 'single_full' | 'paired';
  gridTemplateColumns?: string;
} {
  if (renderedChildrenCount <= 0) {
    return { mode: 'collapsed' };
  }
  if (renderedChildrenCount === 1 || stackedViewport) {
    return { mode: 'single_full' };
  }
  const left = Math.max(20, Math.min(80, Number(rowBlock.content?.leftRatio) || 56));
  const right = Math.max(20, Math.min(80, Number(rowBlock.content?.rightRatio) || 44));
  return {
    mode: 'paired',
    gridTemplateColumns: `minmax(0, ${left}fr) minmax(0, ${right}fr)`,
  };
}

export interface HomeBlockDiffItem {
  id: string;
  label: string;
  type: HomeBlock['type'];
  change: 'added' | 'removed' | 'modified' | 'unchanged';
  details: string[];
}

export function diffHomeDraftVsLive(
  draft: HomeLayoutDocument,
  published: HomeLayoutDocument
): HomeBlockDiffItem[] {
  const pubMap = new Map(published.blocks.map((b) => [b.id, b]));
  const draftMap = new Map(draft.blocks.map((b) => [b.id, b]));
  const items: HomeBlockDiffItem[] = [];

  for (const d of draft.blocks) {
    const p = pubMap.get(d.id);
    if (!p) {
      items.push({ id: d.id, label: d.label, type: d.type, change: 'added', details: ['New section in draft'] });
      continue;
    }
    const details: string[] = [];
    if (d.visible !== p.visible) details.push(`Visibility: ${p.visible ? 'Shown' : 'Hidden'} → ${d.visible ? 'Shown' : 'Hidden'}`);
    if (d.order !== p.order) details.push(`Order: #${p.order} → #${d.order}`);
    if (d.parentId !== p.parentId) details.push('Row placement changed');
    if (JSON.stringify(d.content) !== JSON.stringify(p.content)) details.push('Content settings updated');
    if (JSON.stringify(d.style) !== JSON.stringify(p.style)) details.push('Design styling updated');
    if (d.visibleDesktop !== p.visibleDesktop || d.visibleTablet !== p.visibleTablet || d.visibleMobile !== p.visibleMobile) {
      details.push('Device visibility updated');
    }
    items.push({
      id: d.id,
      label: d.label,
      type: d.type,
      change: details.length > 0 ? 'modified' : 'unchanged',
      details,
    });
  }

  for (const p of published.blocks) {
    if (!draftMap.has(p.id)) {
      items.push({ id: p.id, label: p.label, type: p.type, change: 'removed', details: ['Removed from draft'] });
    }
  }
  return items;
}

