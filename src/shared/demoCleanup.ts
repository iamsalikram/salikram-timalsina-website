import type {
  AdCampaignRecord,
  AdItemRecord,
  AdSlotRecord,
  AnnouncementRecord,
  ArticleRecord,
  CommentRecord,
  DocumentRecord,
  GalleryAlbumRecord,
  MediaAssetRecord,
  MessageRecord,
  SubscriberRecord,
  VideoRecord,
} from './types';

export type DemoEntityType =
  | 'article'
  | 'video'
  | 'album'
  | 'document'
  | 'announcement'
  | 'comment'
  | 'message'
  | 'subscriber'
  | 'ad_item'
  | 'ad_slot'
  | 'ad_campaign'
  | 'media';

export interface DemoCleanupCandidate {
  entityType: DemoEntityType;
  id: string;
  title: string;
  subtitle: string;
  status: string;
  reason: string;
  archiveSupported: boolean;
  alreadyArchived: boolean;
}

export interface DemoScanResult {
  scannedAt: string;
  totalCandidates: number;
  activeCandidates: number;
  byCategory: Record<string, number>;
  candidates: DemoCleanupCandidate[];
}

export const SEEDED_ARTICLE_IDS = new Set([
  'art-1',
  'art-2',
  'art-3',
  'art-4',
  'art-5',
  'art-6',
  'art-7',
  'art-8',
  'art-9',
]);
export const SEEDED_VIDEO_IDS = new Set(['vid-1', 'vid-2', 'vid-3', 'vid-4']);
export const SEEDED_ALBUM_IDS = new Set(['alb-1', 'alb-2', 'alb-3']);
export const SEEDED_DOCUMENT_IDS = new Set(['doc-1', 'doc-2', 'doc-3']);
export const SEEDED_ANNOUNCEMENT_IDS = new Set(['ann-1', 'ann-2', 'ann-3']);
export const SEEDED_COMMENT_IDS = new Set(['cmt-1', 'cmt-2', 'cmt-3']);
export const SEEDED_MESSAGE_IDS = new Set(['msg-1', 'msg-2']);
export const SEEDED_SUBSCRIBER_IDS = new Set(['sub-1', 'sub-2', 'sub-3']);
export const SEEDED_AD_SLOT_IDS = new Set(['ad-1', 'ad-2', 'ad-3', 'ad-4', 'ad-5', 'ad-6', 'ad-7']);

function hasPlaceholderPattern(text?: string | null): boolean {
  if (!text) return false;
  const lower = text.toLowerCase();
  return (
    lower.includes('example.com') ||
    lower.includes('placeholder') ||
    lower.includes('lorem ipsum') ||
    lower.includes('dqw4w9wgxcq') ||
    lower.includes('demo sample')
  );
}

export function scanDemoCandidates(input: {
  articles?: ArticleRecord[];
  videos?: VideoRecord[];
  albums?: GalleryAlbumRecord[];
  documents?: DocumentRecord[];
  announcements?: AnnouncementRecord[];
  comments?: CommentRecord[];
  messages?: MessageRecord[];
  subscribers?: SubscriberRecord[];
  adItems?: AdItemRecord[];
  adSlots?: AdSlotRecord[];
  adCampaigns?: AdCampaignRecord[];
  media?: MediaAssetRecord[];
}): DemoScanResult {
  const candidates: DemoCleanupCandidate[] = [];

  for (const a of input.articles || []) {
    const isSeededId = SEEDED_ARTICLE_IDS.has(a.id);
    const isSample = Boolean(a.meta?.homeImportJobId) || hasPlaceholderPattern(a.title) || hasPlaceholderPattern(a.excerpt);
    if (isSeededId || isSample) {
      candidates.push({
        entityType: 'article',
        id: a.id,
        title: a.title,
        subtitle: `Article · /articles/${a.slug}`,
        status: a.status,
        reason: isSeededId ? 'Initial template demonstration article' : a.meta?.homeImportJobId ? 'Home import sample item' : 'Placeholder copy detected',
        archiveSupported: true,
        alreadyArchived: a.status === 'archived' || a.status === 'trashed' || a.status === 'draft',
      });
    }
  }

  for (const v of input.videos || []) {
    const isSeededId = SEEDED_VIDEO_IDS.has(v.id);
    const isSample = hasPlaceholderPattern(v.sourceUrl) || hasPlaceholderPattern(v.title);
    if (isSeededId || isSample) {
      candidates.push({
        entityType: 'video',
        id: v.id,
        title: v.title,
        subtitle: `Video · ${v.category}`,
        status: v.status,
        reason: isSeededId ? 'Initial template demonstration video' : 'Sample embed URL / placeholder',
        archiveSupported: true,
        alreadyArchived: v.status !== 'published',
      });
    }
  }

  for (const al of input.albums || []) {
    const isSeededId = SEEDED_ALBUM_IDS.has(al.id);
    if (isSeededId || hasPlaceholderPattern(al.title)) {
      candidates.push({
        entityType: 'album',
        id: al.id,
        title: al.title,
        subtitle: `Gallery Album · ${al.photos?.length ?? al.photoCount ?? 0} photos`,
        status: al.status,
        reason: isSeededId ? 'Initial template demonstration album' : 'Sample gallery title',
        archiveSupported: true,
        alreadyArchived: al.status !== 'published',
      });
    }
  }

  for (const d of input.documents || []) {
    const isSeededId = SEEDED_DOCUMENT_IDS.has(d.id);
    if (isSeededId || hasPlaceholderPattern(d.title) || hasPlaceholderPattern(d.fileUrl)) {
      candidates.push({
        entityType: 'document',
        id: d.id,
        title: d.title,
        subtitle: `Document · ${d.fileName}`,
        status: d.status,
        reason: isSeededId ? 'Initial template demonstration document' : 'Placeholder file reference',
        archiveSupported: true,
        alreadyArchived: d.status !== 'published',
      });
    }
  }

  for (const ann of input.announcements || []) {
    const isSeededId = SEEDED_ANNOUNCEMENT_IDS.has(ann.id);
    if (isSeededId || hasPlaceholderPattern(ann.text)) {
      candidates.push({
        entityType: 'announcement',
        id: ann.id,
        title: `${ann.label}: ${ann.text}`,
        subtitle: `Announcement · ${ann.href}`,
        status: ann.active ? 'active' : 'paused',
        reason: isSeededId ? 'Initial template ticker announcement' : 'Placeholder announcement text',
        archiveSupported: true,
        alreadyArchived: !ann.active,
      });
    }
  }

  for (const c of input.comments || []) {
    const isSeededId = SEEDED_COMMENT_IDS.has(c.id);
    if (isSeededId || hasPlaceholderPattern(c.authorEmail) || hasPlaceholderPattern(c.content)) {
      candidates.push({
        entityType: 'comment',
        id: c.id,
        title: `${c.authorName} on ${c.targetTitle}`,
        subtitle: c.content.slice(0, 70),
        status: c.status,
        reason: isSeededId ? 'Initial demonstration reader comment' : 'Example email / test comment',
        archiveSupported: true,
        alreadyArchived: c.status === 'spam' || c.status === 'trashed',
      });
    }
  }

  for (const m of input.messages || []) {
    const isSeededId = SEEDED_MESSAGE_IDS.has(m.id);
    if (isSeededId || hasPlaceholderPattern(m.senderEmail) || hasPlaceholderPattern(m.subject)) {
      candidates.push({
        entityType: 'message',
        id: m.id,
        title: `${m.senderName} — ${m.subject}`,
        subtitle: m.senderEmail,
        status: m.status,
        reason: isSeededId ? 'Initial demonstration contact inquiry' : 'Example sender email / test inquiry',
        archiveSupported: true,
        alreadyArchived: m.status === 'archived' || m.status === 'spam',
      });
    }
  }

  for (const s of input.subscribers || []) {
    const isSeededId = SEEDED_SUBSCRIBER_IDS.has(s.id);
    if (isSeededId || hasPlaceholderPattern(s.email)) {
      candidates.push({
        entityType: 'subscriber',
        id: s.id,
        title: s.email,
        subtitle: s.name ? `${s.name} · ${s.groupName}` : s.groupName,
        status: s.status,
        reason: isSeededId ? 'Initial demonstration subscriber' : 'Example domain subscriber',
        archiveSupported: true,
        alreadyArchived: s.status === 'unsubscribed' || s.status === 'suppressed',
      });
    }
  }

  for (const item of input.adItems || []) {
    if (
      hasPlaceholderPattern(item.linkUrl) ||
      hasPlaceholderPattern(item.advertiserName) ||
      hasPlaceholderPattern(item.name)
    ) {
      candidates.push({
        entityType: 'ad_item',
        id: item.id,
        title: item.name,
        subtitle: `Ad Creative · ${item.advertiserName || item.slotKey}`,
        status: item.status,
        reason: 'Sample / placeholder advertiser creative',
        archiveSupported: true,
        alreadyArchived: item.status !== 'active',
      });
    }
  }

  for (const slot of input.adSlots || []) {
    if (
      slot.mode === 'placeholder' ||
      (SEEDED_AD_SLOT_IDS.has(slot.id) && !slot.customImageUrl && !slot.adsenseSlotId && slot.enabled)
    ) {
      candidates.push({
        entityType: 'ad_slot',
        id: slot.id,
        title: `Ad Slot: ${slot.name}`,
        subtitle: `${slot.slotKey} · Mode: ${slot.mode}`,
        status: slot.enabled ? 'enabled' : 'disabled',
        reason: slot.mode === 'placeholder' ? 'Slot set to reference placeholder mode' : 'Empty legacy ad slot still enabled',
        archiveSupported: true,
        alreadyArchived: !slot.enabled && slot.mode === 'disabled',
      });
    }
  }

  for (const camp of input.adCampaigns || []) {
    if (hasPlaceholderPattern(camp.name) || hasPlaceholderPattern(camp.advertiser) || hasPlaceholderPattern(camp.contactDetails)) {
      candidates.push({
        entityType: 'ad_campaign',
        id: camp.id,
        title: camp.name,
        subtitle: `Campaign · ${camp.advertiser}`,
        status: camp.status,
        reason: 'Sample / placeholder sponsor campaign',
        archiveSupported: true,
        alreadyArchived: camp.status === 'paused' || camp.status === 'completed',
      });
    }
  }

  const byCategory: Record<string, number> = {};
  for (const c of candidates) {
    byCategory[c.entityType] = (byCategory[c.entityType] || 0) + 1;
  }

  return {
    scannedAt: new Date().toISOString(),
    totalCandidates: candidates.length,
    activeCandidates: candidates.filter((c) => !c.alreadyArchived).length,
    byCategory,
    candidates,
  };
}
