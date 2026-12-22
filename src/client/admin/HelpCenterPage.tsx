import React, { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, HelpCircle, Palette, Search, ShieldCheck, Upload, X } from 'lucide-react';
import type { AdminModuleKey } from '../../shared/types';
import { CMS_BTN_PRIMARY, CMS_BTN_SECONDARY, CmsCard, CmsPageHeader } from '../components/admin/CmsUi';

const HELP_ARTICLES: Array<{
  id: string;
  category: string;
  title: string;
  summary: string;
  steps: string[];
  targetModule?: AdminModuleKey;
  targetLabel?: string;
}> = [
  {
    id: 'draft-vs-publish',
    category: 'Getting Started',
    title: 'How Save Draft and Publish work',
    summary: 'Save Draft keeps your edits private so you can test them safely. Publish makes them live for visitors.',
    steps: [
      'Open any page inside Website Designer or Welcome Page Manager.',
      'Make your edits and click Save Draft. Your live website stays untouched.',
      'Click Preview to see how your saved draft looks on desktop, tablet, and mobile.',
      'When you are happy with the result, click Publish to update the live website.',
    ],
    targetModule: 'website-designer',
    targetLabel: 'Open Website Designer',
  },
  {
    id: 'logos-icons',
    category: 'Branding & Media',
    title: 'How to upload and replace logos & icons',
    summary: 'Upload separate logos for light backgrounds, dark backgrounds, mobile headers, welcome screen, footer, and emails.',
    steps: [
      'Open Website Designer → Site Identity.',
      'Choose the Logos tab or Website Icons tab.',
      'Click Upload Image to add a new PNG/SVG/ICO file, or Choose from Media Library to reuse an existing file.',
      'Preview the logo on light and dark backgrounds, then click Save Draft and Publish.',
    ],
    targetModule: 'site-identity',
    targetLabel: 'Open Site Identity',
  },
  {
    id: 'welcome-page',
    category: 'Design & Layout',
    title: 'How to customise the Welcome Page',
    summary: 'Edit greeting text, portrait, background image, clock, Nepali date, weather, and entrance animation.',
    steps: [
      'Go to Website Designer → Welcome Page.',
      'Use the Content, Images, Appearance, Information, Entrance Animation, and Behaviour tabs.',
      'Changes appear in the live Welcome preview immediately.',
      'Click Publish Live when ready.',
    ],
    targetModule: 'welcome-page',
    targetLabel: 'Open Welcome Page',
  },
  {
    id: 'homepage-sections',
    category: 'Design & Layout',
    title: 'How to edit and reorder Homepage sections',
    summary: 'Drag and drop sections or use Move Up / Move Down buttons, and toggle section visibility.',
    steps: [
      'Open Website Designer → Visual Page Designer and click Edit Design on Homepage.',
      'Use the left Sections panel to reorder or show/hide blocks.',
      'Click any heading, image, or button to edit its settings on the right.',
      'Use Undo / Redo freely, then Save Draft or Publish.',
    ],
    targetModule: 'website-designer',
    targetLabel: 'Open Visual Page Designer',
  },
  {
    id: 'articles',
    category: 'Publishing',
    title: 'How to write and publish articles',
    summary: 'Use the clean distraction-free editor with rich formatting, featured images, and Nepali/English support.',
    steps: [
      'Click Create New in the top bar and choose New Article.',
      'Add a clear headline, optional subtitle, featured image, and article text.',
      'Expand Settings to pick a category, tags, language, excerpt, or scheduled publish date.',
      'Save Draft to review later, or Publish to share immediately.',
    ],
    targetModule: 'articles',
    targetLabel: 'Open Articles',
  },
  {
    id: 'education-resources',
    category: 'Education',
    title: 'How to upload study notes and PDFs',
    summary: 'Organise learning resources by grade, subject, resource type, and downloadable attachments.',
    steps: [
      'Open Education → Learning Resources.',
      'Click Add Resource and attach your PDF, presentation, or worksheet.',
      'Add clear titles in English or Nepali so students can search easily.',
      'Publish the resource to list it in Learning Resources and Download Centre.',
    ],
    targetModule: 'documents',
    targetLabel: 'Open Learning Resources',
  },
  {
    id: 'media-safety',
    category: 'Branding & Media',
    title: 'Replacing images safely without breaking other pages',
    summary: 'Replacing an image in one field only updates that field; shared files in R2 are protected until you check usage.',
    steps: [
      'Open Media → Media Library to view all uploaded files organized by collection.',
      'Click a file to inspect where it is used before deleting.',
      'Use Crop & Reposition inside any image picker to adjust framing for desktop and mobile.',
    ],
    targetModule: 'media',
    targetLabel: 'Open Media Library',
  },
  {
    id: 'backups',
    category: 'Safety & Settings',
    title: 'How to create and restore backups',
    summary: 'Always take a snapshot before major changes so you can restore cleanly anytime.',
    steps: [
      'Open Settings → Backup and Restore.',
      'Click Create Full Backup to generate a verified snapshot.',
      'To restore, choose an existing snapshot or upload a verified backup file.',
    ],
    targetModule: 'backup',
    targetLabel: 'Open Backup & Restore',
  },
  {
    id: 'simple-advanced',
    category: 'Getting Started',
    title: 'Simple Mode vs Advanced Mode',
    summary: 'Simple Mode hides technical settings for everyday publishing. Advanced Mode reveals security, integrations, and logs.',
    steps: [
      'Use the Simple / Advanced toggle at the top of the left sidebar (or inside your profile menu).',
      'Switching modes never deletes or resets any setting.',
      'Your role permissions always stay enforced by the server.',
    ],
  },
];

export function HelpCenterPage({
  onNavigate,
  onStartTour,
}: {
  onNavigate: (mod: AdminModuleKey) => void;
  onStartTour?: () => void;
}) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return HELP_ARTICLES;
    return HELP_ARTICLES.filter((a) =>
      `${a.title} ${a.summary} ${a.category} ${a.steps.join(' ')}`.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <div className="space-y-4">
      <CmsPageHeader
        title="Help & Documentation"
        subtitle="Plain-language guides to customise, publish, and manage Salikram Timalsina — Digital Space independently."
        actions={
          onStartTour && (
            <button type="button" onClick={onStartTour} className={CMS_BTN_PRIMARY}>
              <HelpCircle className="w-4 h-4" />
              <span>Start Guided Tour</span>
            </button>
          )
        }
      />

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-[#6E7781] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search help guides (e.g. logo, welcome, backup, draft)..."
          className="w-full min-h-[36px] pl-9 pr-3 rounded-lg border border-[#D0D5DD] dark:border-[#274870] bg-white dark:bg-[#0A203B] text-[16px] md:text-[14px] text-[#1F2328] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF7000]/25 focus:border-[#FF7000]"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filtered.map((art) => (
          <CmsCard key={art.id} title={art.title} subtitle={art.category}>
            <div className="space-y-3">
              <p className="text-[14px] text-[#59636E] dark:text-slate-300 leading-normal">{art.summary}</p>
              <ol className="space-y-1.5 list-decimal list-inside text-[13px] text-[#1F2328] dark:text-slate-200 leading-relaxed">
                {art.steps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
              {art.targetModule && (
                <button
                  type="button"
                  onClick={() => onNavigate(art.targetModule!)}
                  className={CMS_BTN_SECONDARY}
                >
                  <span>{art.targetLabel || 'Open Module'}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#FF7000]" />
                </button>
              )}
            </div>
          </CmsCard>
        ))}
      </div>
    </div>
  );
}

const TOUR_STEPS = [
  {
    title: 'Welcome to your redesigned CMS',
    body: 'All tools are now neatly organised into 10 clear sidebar groups. Click any group to expand it — only one opens at a time so the menu stays calm and readable.',
    icon: CheckCircle2,
  },
  {
    title: 'Customise every page visually',
    body: 'Open Website Designer to see all 14 public pages as cards, edit sections with drag-and-drop, and preview changes before publishing live.',
    icon: Palette,
  },
  {
    title: 'Upload & replace images safely',
    body: 'Every image slot shows recommended dimensions and lets you upload, pick from your Media Library, crop, and preview on desktop and mobile.',
    icon: Upload,
  },
  {
    title: 'Save Draft keeps changes private',
    body: 'Use Save Draft while experimenting. Only when you click Publish do visitors see your updates on the live website.',
    icon: ShieldCheck,
  },
  {
    title: 'Find anything instantly with Ctrl+K / Cmd+K',
    body: 'Use the top search bar to jump straight to any article, photo, setting, or tool. Switch between Simple Mode and Advanced Mode anytime.',
    icon: BookOpen,
  },
];

export function FirstUseTourModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [step, setStep] = useState(0);
  if (!open) return null;
  const current = TOUR_STEPS[step];
  const Icon = current.icon;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Administration Console Guided Tour"
    >
      <div className="fixed inset-0 bg-slate-950/55" onClick={onClose} />
      <div className="relative z-10 w-full max-w-md rounded-xl bg-white dark:bg-[#0A203B] border border-[#D1D9E0] dark:border-[#1B3657] shadow-xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#FFF1E5] dark:bg-[#FF7000]/20 text-[#FF7000] flex items-center justify-center">
            <Icon className="w-5 h-5" />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guided tour"
            className="w-8 h-8 rounded-md hover:bg-[#F6F8FA] dark:hover:bg-[#122D4F] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="text-[12px] font-medium text-[#C24900] dark:text-[#FF9C4D]">
            Step {step + 1} of {TOUR_STEPS.length}
          </div>
          <h2 className="text-[18px] font-semibold text-[#1F2328] dark:text-white leading-snug">
            {current.title}
          </h2>
          <p className="text-[14px] text-[#59636E] dark:text-slate-300 leading-relaxed">
            {current.body}
          </p>
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="text-[13px] font-medium text-[#59636E] dark:text-slate-400 hover:underline min-h-[34px] px-1 cursor-pointer"
          >
            Skip tour
          </button>
          <div className="flex items-center gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep((s) => s - 1)}
                className={CMS_BTN_SECONDARY}
              >
                Back
              </button>
            )}
            {step < TOUR_STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => s + 1)}
                className={CMS_BTN_PRIMARY}
              >
                Next
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setStep(0);
                  onClose();
                }}
                className={CMS_BTN_PRIMARY}
              >
                Finish Tour
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
