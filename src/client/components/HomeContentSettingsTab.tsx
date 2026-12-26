import React from 'react';
import { ExternalLink, RotateCcw, Save } from 'lucide-react';
import type {
  ArticleRecord,
  CategoryTileItem,
  DocumentRecord,
  GalleryAlbumRecord,
  HomeBlock,
  MediaAssetRecord,
  VideoRecord,
} from '../../shared/types';
import type { AdminModuleKey } from './AdminShell';

function MediaUrlPicker({
  label,
  value,
  mediaAssets,
  onChange,
}: {
  label: string;
  value: string;
  mediaAssets: MediaAssetRecord[];
  onChange: (nextUrl: string) => void;
}) {
  const imageAssets = mediaAssets.filter((m) => m.mimeType.startsWith('image/'));
  return (
    <div className="space-y-1">
      <label className="text-[10.5px] font-semibold text-slate-500">{label}</label>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="/assets/salikram/... or https://..."
          className="w-full px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent font-mono text-[11px]"
        />
        <select
          value={imageAssets.some((a) => a.url === value) ? value : ''}
          onChange={(e) => {
            if (e.target.value) onChange(e.target.value);
          }}
          className="w-full px-2 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-white dark:bg-[#03162D] text-[11px]"
        >
          <option value="">Choose from Media Library...</option>
          {imageAssets.map((a) => (
            <option key={a.id} value={a.url}>
              {a.fileName} ({a.folder})
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

function EmptyBehaviorControls({
  block,
  onUpdate,
}: {
  block: HomeBlock;
  onUpdate: (key: string, val: unknown) => void;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[#E2E8F0] dark:border-[#123661]">
      <div>
        <label className="text-[10.5px] font-semibold text-slate-500">When No Content Exists</label>
        <select
          value={(block.content.emptyBehavior as string) || 'hide'}
          onChange={(e) => onUpdate('emptyBehavior', e.target.value)}
          className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-white dark:bg-[#03162D]"
        >
          <option value="hide">Hide cleanly (sibling expands full width)</option>
          <option value="message">Show helpful empty-state message</option>
          <option value="fallback">Show fallback items if available</option>
        </select>
      </div>
      <div>
        <label className="text-[10.5px] font-semibold text-slate-500">Custom Empty Message</label>
        <input
          type="text"
          value={(block.content.emptyMessage as string) || ''}
          onChange={(e) => onUpdate('emptyMessage', e.target.value)}
          placeholder="Optional empty-state notice..."
          className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
        />
      </div>
    </div>
  );
}

export function HomeContentSettingsTab({
  blocks,
  articles,
  videos,
  albums,
  documents,
  mediaAssets,
  onUpdateBlockContent,
  onResetSection,
  onSaveDraft,
  onNavigateModule,
}: {
  blocks: HomeBlock[];
  articles: ArticleRecord[];
  videos: VideoRecord[];
  albums: GalleryAlbumRecord[];
  documents: DocumentRecord[];
  mediaAssets: MediaAssetRecord[];
  onUpdateBlockContent: (id: string, key: string, val: unknown) => void;
  onResetSection: (id: string) => void;
  onSaveDraft: () => void;
  onNavigateModule?: (mod: AdminModuleKey, opts?: { fromHomeManager?: boolean }) => void;
}) {
  const byType = (type: HomeBlock['type']) => blocks.find((b) => b.type === type);

  const renderHeaderActions = (
    blk: HomeBlock,
    moduleShortcut?: { key: AdminModuleKey; label: string }
  ) => (
    <div className="flex items-center gap-2 flex-wrap">
      {moduleShortcut && onNavigateModule && (
        <button
          type="button"
          onClick={() => onNavigateModule(moduleShortcut.key, { fromHomeManager: true })}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-[#0A2547] text-[#155EEF] dark:text-[#38BDF8] text-[10.5px] font-semibold hover:underline"
        >
          <span>{moduleShortcut.label}</span>
          <ExternalLink className="w-3 h-3" />
        </button>
      )}
      <button
        type="button"
        onClick={() => onResetSection(blk.id)}
        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#CBD5E1] dark:border-[#183E6B] text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 hover:border-[#155EEF]"
        title="Restore this section to default settings"
      >
        <RotateCcw className="w-3 h-3" />
        <span>Reset</span>
      </button>
    </div>
  );

  const hero = byType('hero');
  const ticker = byType('ticker');
  const featured = byType('featured_article');
  const about = byType('about_me');
  const articlesFeed = byType('articles_feed');
  const popularVideos = byType('popular_videos');
  const galleryHighlights = byType('gallery_highlights');
  const documentsResources = byType('documents_resources');
  const newsletter = byType('newsletter');
  const categoriesBlock = byType('categories');
  const headerBlock = byType('header');
  const footerBlock = byType('footer');
  const pairedRows = (['paired_row_1', 'paired_row_2', 'paired_row_3'] as const)
    .map((t) => byType(t))
    .filter((x): x is HomeBlock => Boolean(x));
  const adBlocks = (['ad_header', 'ad_content', 'ad_footer'] as const)
    .map((t) => byType(t))
    .filter((x): x is HomeBlock => Boolean(x));

  return (
    <div className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-4 sm:p-5 space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display font-bold text-sm">Homepage Content Settings</h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Configure copy, Media Library assets, feed item limits, card visibility toggles, paired column ratios, and direct module links.
          </p>
        </div>
        <button
          type="button"
          onClick={onSaveDraft}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#155EEF] hover:bg-[#0F4CD6] text-white font-semibold"
        >
          <Save className="w-3.5 h-3.5" />
          <span>Save Content Draft</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* HERO SECTION */}
        {hero && (
          <div className="lg:col-span-2 p-4 rounded-xl border border-[#E2E8F0] dark:border-[#123661] space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="font-display font-bold text-xs text-[#155EEF] dark:text-[#38BDF8]">{hero.label}</div>
              {renderHeaderActions(hero, { key: 'media', label: 'Manage Media Library' })}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">First Name</label>
                <input
                  type="text"
                  value={(hero.content.firstName as string) || ''}
                  onChange={(e) => onUpdateBlockContent(hero.id, 'firstName', e.target.value)}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">Last Name</label>
                <input
                  type="text"
                  value={(hero.content.lastName as string) || ''}
                  onChange={(e) => onUpdateBlockContent(hero.id, 'lastName', e.target.value)}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
              <div className="md:col-span-2">
                <label className="text-[10.5px] font-semibold text-slate-500">Tagline Quote</label>
                <input
                  type="text"
                  value={(hero.content.quote as string) || ''}
                  onChange={(e) => onUpdateBlockContent(hero.id, 'quote', e.target.value)}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
              <div className="md:col-span-2">
                <label className="text-[10.5px] font-semibold text-slate-500">Hero Description</label>
                <textarea
                  rows={2}
                  value={(hero.content.description as string) || ''}
                  onChange={(e) => onUpdateBlockContent(hero.id, 'description', e.target.value)}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
              <MediaUrlPicker
                label="Hero Portrait Image"
                value={(hero.content.portraitImage as string) || ''}
                mediaAssets={mediaAssets}
                onChange={(v) => onUpdateBlockContent(hero.id, 'portraitImage', v)}
              />
              <MediaUrlPicker
                label="Hero Backdrop Image (Optional)"
                value={(hero.content.backgroundImage as string) || ''}
                mediaAssets={mediaAssets}
                onChange={(v) => onUpdateBlockContent(hero.id, 'backgroundImage', v)}
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10.5px] font-semibold text-slate-500">Primary CTA Label</label>
                  <input
                    type="text"
                    value={(hero.content.primaryCtaLabel as string) || ''}
                    onChange={(e) => onUpdateBlockContent(hero.id, 'primaryCtaLabel', e.target.value)}
                    className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] font-semibold text-slate-500">Primary CTA Link</label>
                  <input
                    type="text"
                    value={(hero.content.primaryCtaHref as string) || ''}
                    onChange={(e) => onUpdateBlockContent(hero.id, 'primaryCtaHref', e.target.value)}
                    className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10.5px] font-semibold text-slate-500">Secondary CTA Label</label>
                  <input
                    type="text"
                    value={(hero.content.secondaryCtaLabel as string) || ''}
                    onChange={(e) => onUpdateBlockContent(hero.id, 'secondaryCtaLabel', e.target.value)}
                    className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] font-semibold text-slate-500">Secondary CTA Link</label>
                  <input
                    type="text"
                    value={(hero.content.secondaryCtaHref as string) || ''}
                    onChange={(e) => onUpdateBlockContent(hero.id, 'secondaryCtaHref', e.target.value)}
                    className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 md:col-span-2 items-center">
                <div>
                  <label className="text-[10.5px] font-semibold text-slate-500">Portrait Crop Focus</label>
                  <select
                    value={(hero.content.cropMode as string) || 'top'}
                    onChange={(e) => onUpdateBlockContent(hero.id, 'cropMode', e.target.value)}
                    className="w-full mt-0.5 px-2 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-white dark:bg-[#03162D]"
                  >
                    <option value="top">Top</option>
                    <option value="center">Center</option>
                    <option value="bottom">Bottom</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10.5px] font-semibold text-slate-500">
                    Backdrop Overlay ({Number(hero.content.overlayOpacity ?? 0.72).toFixed(2)})
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={0.95}
                    step={0.05}
                    value={Number(hero.content.overlayOpacity ?? 0.72)}
                    onChange={(e) => onUpdateBlockContent(hero.id, 'overlayOpacity', Number(e.target.value))}
                    className="w-full mt-2"
                  />
                </div>
                <label className="flex items-center justify-between pt-4 px-2">
                  <span className="font-medium">Show Decorative Waves</span>
                  <input
                    type="checkbox"
                    checked={hero.content.showWaves !== false}
                    onChange={(e) => onUpdateBlockContent(hero.id, 'showWaves', e.target.checked)}
                  />
                </label>
              </div>
            </div>
          </div>
        )}

        {/* FEATURED ARTICLE */}
        {featured && (
          <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#123661] space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="font-display font-bold text-xs text-[#155EEF] dark:text-[#38BDF8]">{featured.label}</div>
              {renderHeaderActions(featured, { key: 'articles', label: 'Manage Articles' })}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">Section Heading</label>
                <input
                  type="text"
                  value={(featured.content.heading as string) || ''}
                  onChange={(e) => onUpdateBlockContent(featured.id, 'heading', e.target.value)}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">Selection Mode</label>
                <select
                  value={(featured.content.mode as string) || 'manual'}
                  onChange={(e) => onUpdateBlockContent(featured.id, 'mode', e.target.value)}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-white dark:bg-[#03162D]"
                >
                  <option value="manual">Manual / Featured Flag</option>
                  <option value="latest">Auto Latest Published Article</option>
                </select>
              </div>
            </div>
            <div>
              <label className="text-[10.5px] font-semibold text-slate-500">Selected Article</label>
              <select
                value={(featured.content.articleSlug as string) || ''}
                onChange={(e) => onUpdateBlockContent(featured.id, 'articleSlug', e.target.value)}
                className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-white dark:bg-[#03162D]"
              >
                <option value="">Auto (First Featured Article)</option>
                {articles.map((a) => (
                  <option key={a.id} value={a.slug}>
                    {a.title} ({a.status})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[11px]">
              {(
                [
                  ['showBadge', 'Category Badge'],
                  ['showImage', 'Cover Image'],
                  ['showExcerpt', 'Excerpt'],
                  ['showDate', 'Date'],
                  ['showReadingTime', 'Reading Time'],
                ] as const
              ).map(([field, lbl]) => (
                <label key={field} className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={featured.content[field] !== false}
                    onChange={(e) => onUpdateBlockContent(featured.id, field, e.target.checked)}
                  />
                  <span>{lbl}</span>
                </label>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">Title Override</label>
                <input
                  type="text"
                  value={(featured.content.titleOverride as string) || ''}
                  onChange={(e) => onUpdateBlockContent(featured.id, 'titleOverride', e.target.value)}
                  placeholder="Use article title"
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">CTA Label (Optional)</label>
                <input
                  type="text"
                  value={(featured.content.ctaLabel as string) || ''}
                  onChange={(e) => onUpdateBlockContent(featured.id, 'ctaLabel', e.target.value)}
                  placeholder="Read Article"
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
            </div>
            <MediaUrlPicker
              label="Featured Image Override"
              value={(featured.content.imageOverride as string) || ''}
              mediaAssets={mediaAssets}
              onChange={(v) => onUpdateBlockContent(featured.id, 'imageOverride', v)}
            />
            <EmptyBehaviorControls block={featured} onUpdate={(k, v) => onUpdateBlockContent(featured.id, k, v)} />
          </div>
        )}

        {/* ABOUT ME */}
        {about && (
          <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#123661] space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="font-display font-bold text-xs text-[#155EEF] dark:text-[#38BDF8]">{about.label}</div>
              {renderHeaderActions(about, { key: 'pages', label: 'Manage About Page' })}
            </div>
            <div>
              <label className="text-[10.5px] font-semibold text-slate-500">Section Heading</label>
              <input
                type="text"
                value={(about.content.heading as string) || ''}
                onChange={(e) => onUpdateBlockContent(about.id, 'heading', e.target.value)}
                className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
              />
            </div>
            <MediaUrlPicker
              label="Portrait Image"
              value={(about.content.portraitImage as string) || ''}
              mediaAssets={mediaAssets}
              onChange={(v) => onUpdateBlockContent(about.id, 'portraitImage', v)}
            />
            <div>
              <label className="text-[10.5px] font-semibold text-slate-500">Personal Bio Summary</label>
              <textarea
                rows={3}
                value={(about.content.bio as string) || ''}
                onChange={(e) => onUpdateBlockContent(about.id, 'bio', e.target.value)}
                className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">Button Label</label>
                <input
                  type="text"
                  value={(about.content.ctaLabel as string) || ''}
                  onChange={(e) => onUpdateBlockContent(about.id, 'ctaLabel', e.target.value)}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">Button Link</label>
                <input
                  type="text"
                  value={(about.content.ctaHref as string) || ''}
                  onChange={(e) => onUpdateBlockContent(about.id, 'ctaHref', e.target.value)}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent font-mono"
                />
              </div>
            </div>
          </div>
        )}

        {/* ARTICLES FEED */}
        {articlesFeed && (
          <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#123661] space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="font-display font-bold text-xs text-[#155EEF] dark:text-[#38BDF8]">{articlesFeed.label}</div>
              {renderHeaderActions(articlesFeed, { key: 'articles', label: 'Manage Articles' })}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-[10px] font-semibold text-slate-500">Tab 1</label>
                <input
                  type="text"
                  value={(articlesFeed.content.tab1Label as string) || 'Latest Articles'}
                  onChange={(e) => onUpdateBlockContent(articlesFeed.id, 'tab1Label', e.target.value)}
                  className="w-full mt-0.5 px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
              <div>
                <label className="text-[10px] font-semibold text-slate-500">Tab 2</label>
                <input
                  type="text"
                  value={(articlesFeed.content.tab2Label as string) || 'Trending'}
                  onChange={(e) => onUpdateBlockContent(articlesFeed.id, 'tab2Label', e.target.value)}
                  className="w-full mt-0.5 px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
              <div>
                <label className="text-[10px] font-semibold text-slate-500">Tab 3</label>
                <input
                  type="text"
                  value={(articlesFeed.content.tab3Label as string) || 'Most Viewed'}
                  onChange={(e) => onUpdateBlockContent(articlesFeed.id, 'tab3Label', e.target.value)}
                  className="w-full mt-0.5 px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">Max Items</label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={Number(articlesFeed.content.maxItems || 3)}
                  onChange={(e) => onUpdateBlockContent(articlesFeed.id, 'maxItems', Math.max(1, Number(e.target.value) || 3))}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">Card Layout</label>
                <select
                  value={(articlesFeed.content.cardLayout as string) || 'list'}
                  onChange={(e) => onUpdateBlockContent(articlesFeed.id, 'cardLayout', e.target.value)}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-white dark:bg-[#03162D]"
                >
                  <option value="list">Compact List Rows</option>
                  <option value="grid">2-Column Cards Grid</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[11px]">
              {(
                [
                  ['enableTab1', 'Enable Tab 1', true],
                  ['enableTab2', 'Enable Tab 2', true],
                  ['enableTab3', 'Enable Tab 3', true],
                  ['excludeFeatured', 'Exclude Featured', true],
                  ['showThumbnail', 'Thumbnails', true],
                  ['showCategoryBadge', 'Category Pill', false],
                  ['showDate', 'Date', true],
                  ['showReadingTime', 'Reading Time', true],
                  ['showExcerpt', 'Excerpt', false],
                ] as const
              ).map(([field, lbl, defVal]) => (
                <label key={field} className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={defVal ? articlesFeed.content[field] !== false : articlesFeed.content[field] === true}
                    onChange={(e) => onUpdateBlockContent(articlesFeed.id, field, e.target.checked)}
                  />
                  <span>{lbl}</span>
                </label>
              ))}
            </div>
            <EmptyBehaviorControls block={articlesFeed} onUpdate={(k, v) => onUpdateBlockContent(articlesFeed.id, k, v)} />
          </div>
        )}

        {/* POPULAR VIDEOS */}
        {popularVideos && (
          <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#123661] space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="font-display font-bold text-xs text-[#155EEF] dark:text-[#38BDF8]">{popularVideos.label}</div>
              {renderHeaderActions(popularVideos, { key: 'videos', label: 'Manage Videos' })}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">Heading</label>
                <input
                  type="text"
                  value={(popularVideos.content.heading as string) || 'Popular Videos'}
                  onChange={(e) => onUpdateBlockContent(popularVideos.id, 'heading', e.target.value)}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">Max Items</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={Number(popularVideos.content.maxItems || 2)}
                  onChange={(e) => onUpdateBlockContent(popularVideos.id, 'maxItems', Math.max(1, Number(e.target.value) || 2))}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">Sort Order</label>
                <select
                  value={(popularVideos.content.sortMode as string) || 'default'}
                  onChange={(e) => onUpdateBlockContent(popularVideos.id, 'sortMode', e.target.value)}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-white dark:bg-[#03162D]"
                >
                  <option value="default">Display Order</option>
                  <option value="views">Most Viewed</option>
                  <option value="latest">Latest Published</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px]">
              {(
                [
                  ['showDuration', 'Duration'],
                  ['showViews', 'View Count'],
                  ['showDate', 'Date'],
                ] as const
              ).map(([field, lbl]) => (
                <label key={field} className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={popularVideos.content[field] !== false}
                    onChange={(e) => onUpdateBlockContent(popularVideos.id, field, e.target.checked)}
                  />
                  <span>{lbl}</span>
                </label>
              ))}
              <select
                value={(popularVideos.content.cardLayout as string) || 'list'}
                onChange={(e) => onUpdateBlockContent(popularVideos.id, 'cardLayout', e.target.value)}
                className="px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-white dark:bg-[#03162D]"
              >
                <option value="list">List Layout</option>
                <option value="grid">Grid Layout</option>
              </select>
            </div>
            {videos.length > 0 && (
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">Pin Specific Video (Optional)</label>
                <select
                  value={Array.isArray(popularVideos.content.selectedVideoSlugs) ? (popularVideos.content.selectedVideoSlugs[0] as string) || '' : ''}
                  onChange={(e) =>
                    onUpdateBlockContent(popularVideos.id, 'selectedVideoSlugs', e.target.value ? [e.target.value] : [])
                  }
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-white dark:bg-[#03162D]"
                >
                  <option value="">Auto ({videos.length} available videos)</option>
                  {videos.map((v) => (
                    <option key={v.id} value={v.slug}>
                      {v.title}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <EmptyBehaviorControls block={popularVideos} onUpdate={(k, v) => onUpdateBlockContent(popularVideos.id, k, v)} />
          </div>
        )}

        {/* GALLERY HIGHLIGHTS */}
        {galleryHighlights && (
          <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#123661] space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="font-display font-bold text-xs text-[#155EEF] dark:text-[#38BDF8]">{galleryHighlights.label}</div>
              {renderHeaderActions(galleryHighlights, { key: 'gallery', label: 'Manage Gallery' })}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">Heading</label>
                <input
                  type="text"
                  value={(galleryHighlights.content.heading as string) || 'Gallery Highlights'}
                  onChange={(e) => onUpdateBlockContent(galleryHighlights.id, 'heading', e.target.value)}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">Max Photos</label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={Number(galleryHighlights.content.maxItems || 4)}
                  onChange={(e) => onUpdateBlockContent(galleryHighlights.id, 'maxItems', Math.max(1, Number(e.target.value) || 4))}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">Thumbnail Size</label>
                <select
                  value={(galleryHighlights.content.thumbSize as string) || 'md'}
                  onChange={(e) => onUpdateBlockContent(galleryHighlights.id, 'thumbSize', e.target.value)}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-white dark:bg-[#03162D]"
                >
                  <option value="md">4-Column Grid</option>
                  <option value="lg">2-Column Large Grid</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">Photo Source</label>
                <select
                  value={(galleryHighlights.content.selectionMode as string) || 'all'}
                  onChange={(e) => onUpdateBlockContent(galleryHighlights.id, 'selectionMode', e.target.value)}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-white dark:bg-[#03162D]"
                >
                  <option value="all">All Published Albums</option>
                  <option value="album">Specific Album</option>
                </select>
              </div>
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">Selected Album</label>
                <select
                  value={(galleryHighlights.content.selectedAlbumSlug as string) || ''}
                  onChange={(e) => onUpdateBlockContent(galleryHighlights.id, 'selectedAlbumSlug', e.target.value)}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-white dark:bg-[#03162D]"
                >
                  <option value="">All Albums ({albums.length})</option>
                  {albums.map((al) => (
                    <option key={al.id} value={al.slug}>
                      {al.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-[11px]">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={galleryHighlights.content.enableLightbox !== false}
                  onChange={(e) => onUpdateBlockContent(galleryHighlights.id, 'enableLightbox', e.target.checked)}
                />
                <span>Enable Lightbox Zoom</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={galleryHighlights.content.showCaptions === true}
                  onChange={(e) => onUpdateBlockContent(galleryHighlights.id, 'showCaptions', e.target.checked)}
                />
                <span>Show Captions on Thumbnails</span>
              </label>
            </div>
            <EmptyBehaviorControls block={galleryHighlights} onUpdate={(k, v) => onUpdateBlockContent(galleryHighlights.id, k, v)} />
          </div>
        )}

        {/* DOCUMENTS & RESOURCES */}
        {documentsResources && (
          <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#123661] space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="font-display font-bold text-xs text-[#155EEF] dark:text-[#38BDF8]">{documentsResources.label}</div>
              {renderHeaderActions(documentsResources, { key: 'documents', label: 'Manage Documents' })}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">Heading</label>
                <input
                  type="text"
                  value={(documentsResources.content.heading as string) || 'Documents & Resources'}
                  onChange={(e) => onUpdateBlockContent(documentsResources.id, 'heading', e.target.value)}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">Max Items</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={Number(documentsResources.content.maxItems || 3)}
                  onChange={(e) => onUpdateBlockContent(documentsResources.id, 'maxItems', Math.max(1, Number(e.target.value) || 3))}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">CTA Label</label>
                <input
                  type="text"
                  value={(documentsResources.content.ctaLabel as string) || 'View All'}
                  onChange={(e) => onUpdateBlockContent(documentsResources.id, 'ctaLabel', e.target.value)}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px]">
              {(
                [
                  ['showFileType', 'File Type', true],
                  ['showFileSize', 'File Size', true],
                  ['showDownloadIcon', 'Download Icon', true],
                  ['showDownloadsCount', 'Download Count', false],
                ] as const
              ).map(([field, lbl, defVal]) => (
                <label key={field} className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={defVal ? documentsResources.content[field] !== false : documentsResources.content[field] === true}
                    onChange={(e) => onUpdateBlockContent(documentsResources.id, field, e.target.checked)}
                  />
                  <span>{lbl}</span>
                </label>
              ))}
            </div>
            {documents.length > 0 && (
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">Pin Document First (Optional)</label>
                <select
                  value={Array.isArray(documentsResources.content.selectedDocumentSlugs) ? (documentsResources.content.selectedDocumentSlugs[0] as string) || '' : ''}
                  onChange={(e) =>
                    onUpdateBlockContent(documentsResources.id, 'selectedDocumentSlugs', e.target.value ? [e.target.value] : [])
                  }
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-white dark:bg-[#03162D]"
                >
                  <option value="">Auto ({documents.length} published documents)</option>
                  {documents.map((d) => (
                    <option key={d.id} value={d.slug}>
                      {d.title} ({d.fileType})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <EmptyBehaviorControls block={documentsResources} onUpdate={(k, v) => onUpdateBlockContent(documentsResources.id, k, v)} />
          </div>
        )}

        {/* LATEST UPDATES TICKER & NEWSLETTER */}
        {ticker && (
          <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#123661] space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="font-display font-bold text-xs text-[#155EEF] dark:text-[#38BDF8]">{ticker.label}</div>
              {renderHeaderActions(ticker, { key: 'announcements', label: 'Manage Updates Ticker' })}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">Pill Label</label>
                <input
                  type="text"
                  value={(ticker.content.pillLabel as string) || ''}
                  onChange={(e) => onUpdateBlockContent(ticker.id, 'pillLabel', e.target.value)}
                  className="w-full mt-0.5 px-2 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">Separator</label>
                <input
                  type="text"
                  value={(ticker.content.separator as string) || '◆'}
                  onChange={(e) => onUpdateBlockContent(ticker.id, 'separator', e.target.value)}
                  className="w-full mt-0.5 px-2 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">Speed (sec)</label>
                <input
                  type="number"
                  min={8}
                  max={120}
                  value={Number(ticker.content.speedSeconds || 28)}
                  onChange={(e) => onUpdateBlockContent(ticker.id, 'speedSeconds', Math.max(8, Number(e.target.value) || 28))}
                  className="w-full mt-0.5 px-2 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
            </div>
          </div>
        )}

        {newsletter && (
          <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#123661] space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="font-display font-bold text-xs text-[#155EEF] dark:text-[#38BDF8]">{newsletter.label}</div>
              {renderHeaderActions(newsletter, { key: 'newsletter', label: 'Manage Subscribers' })}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">Heading</label>
                <input
                  type="text"
                  value={(newsletter.content.heading as string) || ''}
                  onChange={(e) => onUpdateBlockContent(newsletter.id, 'heading', e.target.value)}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">Button Label</label>
                <input
                  type="text"
                  value={(newsletter.content.buttonLabel as string) || ''}
                  onChange={(e) => onUpdateBlockContent(newsletter.id, 'buttonLabel', e.target.value)}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
            </div>
            <div>
              <label className="text-[10.5px] font-semibold text-slate-500">Description</label>
              <input
                type="text"
                value={(newsletter.content.description as string) || ''}
                onChange={(e) => onUpdateBlockContent(newsletter.id, 'description', e.target.value)}
                className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
              />
            </div>
            <div>
              <label className="text-[10.5px] font-semibold text-slate-500">Email Input Placeholder</label>
              <input
                type="text"
                value={(newsletter.content.placeholder as string) || ''}
                onChange={(e) => onUpdateBlockContent(newsletter.id, 'placeholder', e.target.value)}
                className="w-full mt-0.5 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
              />
            </div>
          </div>
        )}

        {/* PAIRED ROWS & PROPORTIONS */}
        {pairedRows.length > 0 && (
          <div className="lg:col-span-2 p-4 rounded-xl border border-[#E2E8F0] dark:border-[#123661] space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <div className="font-display font-bold text-xs text-[#155EEF] dark:text-[#38BDF8]">
                  Paired Two-Column Row Proportions
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Desktop width proportions (automatically expand to full width when one sibling is empty or hidden).
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {pairedRows.map((row) => (
                <div key={row.id} className="p-3 rounded-lg border border-[#E2E8F0] dark:border-[#123661] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[11.5px]">{row.label}</span>
                    {renderHeaderActions(row)}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-semibold text-slate-500">Left Column</label>
                      <input
                        type="text"
                        value={String(row.content.leftRatio || '56%')}
                        onChange={(e) => onUpdateBlockContent(row.id, 'leftRatio', e.target.value)}
                        className="w-full mt-0.5 px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold text-slate-500">Right Column</label>
                      <input
                        type="text"
                        value={String(row.content.rightRatio || '44%')}
                        onChange={(e) => onUpdateBlockContent(row.id, 'rightRatio', e.target.value)}
                        className="w-full mt-0.5 px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent font-mono"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-1 flex-wrap">
                    {[
                      ['56%', '44%'],
                      ['50%', '50%'],
                      ['60%', '40%'],
                      ['65%', '35%'],
                    ].map(([l, r]) => (
                      <button
                        key={`${l}-${r}`}
                        type="button"
                        onClick={() => {
                          onUpdateBlockContent(row.id, 'leftRatio', l);
                          onUpdateBlockContent(row.id, 'rightRatio', r);
                        }}
                        className="px-2 py-0.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] text-[10px] hover:border-[#155EEF]"
                      >
                        {l}/{r}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* HEADER, FOOTER & AD SLOTS */}
        {(headerBlock || footerBlock || adBlocks.length > 0) && (
          <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4">
            {headerBlock && (
              <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#123661] space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="font-display font-bold text-xs text-[#155EEF] dark:text-[#38BDF8]">{headerBlock.label}</div>
                  {renderHeaderActions(headerBlock, { key: 'settings', label: 'Navigation & Site Identity' })}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10.5px] font-semibold text-slate-500">Brand Title</label>
                    <input
                      type="text"
                      value={(headerBlock.content.brandTitle as string) || ''}
                      onChange={(e) => onUpdateBlockContent(headerBlock.id, 'brandTitle', e.target.value)}
                      className="w-full mt-0.5 px-2 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                    />
                  </div>
                  <div>
                    <label className="text-[10.5px] font-semibold text-slate-500">Tagline</label>
                    <input
                      type="text"
                      value={(headerBlock.content.tagline as string) || ''}
                      onChange={(e) => onUpdateBlockContent(headerBlock.id, 'tagline', e.target.value)}
                      className="w-full mt-0.5 px-2 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                    />
                  </div>
                </div>
              </div>
            )}

            {footerBlock && (
              <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#123661] space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="font-display font-bold text-xs text-[#155EEF] dark:text-[#38BDF8]">{footerBlock.label}</div>
                  {renderHeaderActions(footerBlock, { key: 'ads', label: 'Manage Ad Slots' })}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] font-semibold text-slate-500">Column 2</label>
                    <input
                      type="text"
                      value={(footerBlock.content.quickLinksTitle as string) || 'Quick Links'}
                      onChange={(e) => onUpdateBlockContent(footerBlock.id, 'quickLinksTitle', e.target.value)}
                      className="w-full mt-0.5 px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-slate-500">Column 3</label>
                    <input
                      type="text"
                      value={(footerBlock.content.infoTitle as string) || 'Information'}
                      onChange={(e) => onUpdateBlockContent(footerBlock.id, 'infoTitle', e.target.value)}
                      className="w-full mt-0.5 px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-slate-500">Column 4</label>
                    <input
                      type="text"
                      value={(footerBlock.content.connectTitle as string) || "Let's Connect"}
                      onChange={(e) => onUpdateBlockContent(footerBlock.id, 'connectTitle', e.target.value)}
                      className="w-full mt-0.5 px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* EXPLORE BY CATEGORY TILES */}
        {categoriesBlock && (() => {
          const items = (categoriesBlock.content.items as CategoryTileItem[]) || [];
          return (
            <div className="lg:col-span-2 p-4 rounded-xl border border-[#E2E8F0] dark:border-[#123661] space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="font-display font-bold text-xs text-[#155EEF] dark:text-[#38BDF8]">
                  Explore by Category Tiles ({items.length} Cards)
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <select
                    value={(categoriesBlock.content.cardLayout as string) || 'grid-6'}
                    onChange={(e) => onUpdateBlockContent(categoriesBlock.id, 'cardLayout', e.target.value)}
                    className="px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-white dark:bg-[#03162D] text-[11px]"
                  >
                    <option value="grid-6">6-Column Desktop Grid</option>
                    <option value="grid-3">3-Column Wide Grid</option>
                    <option value="compact">Compact Horizontal</option>
                  </select>
                  <label className="flex items-center gap-1 text-[11px]">
                    <input
                      type="checkbox"
                      checked={categoriesBlock.content.showSubtitles !== false}
                      onChange={(e) => onUpdateBlockContent(categoriesBlock.id, 'showSubtitles', e.target.checked)}
                    />
                    <span>Show Subtitles</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const next = [
                        ...items,
                        {
                          id: `cat-${Date.now().toString(36)}`,
                          name: 'New Topic',
                          subtitle: 'Curated guides',
                          icon: 'layers',
                          color: '#0667FD',
                          tint: '#EFF6FF',
                          href: '/articles',
                        },
                      ];
                      onUpdateBlockContent(categoriesBlock.id, 'items', next);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#155EEF] text-white text-[11px] font-semibold"
                  >
                    + Add Category Tile
                  </button>
                  {renderHeaderActions(categoriesBlock)}
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                {items.map((item, idx) => (
                  <div key={item.id} className="p-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#123661] space-y-1.5">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-semibold text-slate-400">#{idx + 1}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => {
                            const next = [...items];
                            const [m] = next.splice(idx, 1);
                            next.splice(idx - 1, 0, m);
                            onUpdateBlockContent(categoriesBlock.id, 'items', next);
                          }}
                          className="px-1.5 py-0.5 rounded border text-[10px] disabled:opacity-40"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          disabled={idx === items.length - 1}
                          onClick={() => {
                            const next = [...items];
                            const [m] = next.splice(idx, 1);
                            next.splice(idx + 1, 0, m);
                            onUpdateBlockContent(categoriesBlock.id, 'items', next);
                          }}
                          className="px-1.5 py-0.5 rounded border text-[10px] disabled:opacity-40"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateBlockContent(
                              categoriesBlock.id,
                              'items',
                              items.filter((_, i) => i !== idx)
                            );
                          }}
                          className="px-1.5 py-0.5 rounded border border-red-200 text-red-600 text-[10px]"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                    <input
                      value={item.name}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx] = { ...item, name: e.target.value };
                        onUpdateBlockContent(categoriesBlock.id, 'items', next);
                      }}
                      placeholder="Category title"
                      className="w-full px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent font-semibold"
                    />
                    <input
                      value={item.subtitle}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx] = { ...item, subtitle: e.target.value };
                        onUpdateBlockContent(categoriesBlock.id, 'items', next);
                      }}
                      placeholder="Subtitle"
                      className="w-full px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent text-[11px]"
                    />
                    <input
                      value={item.href}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx] = { ...item, href: e.target.value };
                        onUpdateBlockContent(categoriesBlock.id, 'items', next);
                      }}
                      placeholder="/articles?category=..."
                      className="w-full px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent text-[11px] font-mono"
                    />
                    <div className="grid grid-cols-3 gap-1">
                      <select
                        value={item.icon || 'layers'}
                        onChange={(e) => {
                          const next = [...items];
                          next[idx] = { ...item, icon: e.target.value };
                          onUpdateBlockContent(categoriesBlock.id, 'items', next);
                        }}
                        className="px-1.5 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-white dark:bg-[#03162D] text-[10.5px]"
                      >
                        {['home', 'calendar', 'plane', 'monitor', 'camera', 'layers'].map((ic) => (
                          <option key={ic} value={ic}>{ic}</option>
                        ))}
                      </select>
                      <input
                        value={item.color || '#0667FD'}
                        onChange={(e) => {
                          const next = [...items];
                          next[idx] = { ...item, color: e.target.value };
                          onUpdateBlockContent(categoriesBlock.id, 'items', next);
                        }}
                        placeholder="#0667FD"
                        className="px-1.5 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent text-[10.5px] font-mono"
                      />
                      <input
                        value={item.tint || '#EFF6FF'}
                        onChange={(e) => {
                          const next = [...items];
                          next[idx] = { ...item, tint: e.target.value };
                          onUpdateBlockContent(categoriesBlock.id, 'items', next);
                        }}
                        placeholder="#EFF6FF"
                        className="px-1.5 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent text-[10.5px] font-mono"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
