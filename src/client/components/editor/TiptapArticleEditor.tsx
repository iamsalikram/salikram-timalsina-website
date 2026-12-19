import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, Node, NodeViewWrapper, ReactNodeViewRenderer, mergeAttributes, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import { TextStyle } from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';
import Superscript from '@tiptap/extension-superscript';
import Subscript from '@tiptap/extension-subscript';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import { Table } from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Placeholder from '@tiptap/extension-placeholder';
import CharacterCount from '@tiptap/extension-character-count';
import Youtube from '@tiptap/extension-youtube';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  CheckSquare,
  Code,
  FileText,
  Heading2,
  Heading3,
  Heading4,
  Highlighter,
  Image as ImageIcon,
  Info,
  Italic,
  Link2,
  List,
  ListOrdered,
  Megaphone,
  Minus,
  MousePointerClick,
  Plus,
  Quote,
  Redo2,
  Replace,
  Search,
  Sparkles,
  Strikethrough,
  Subscript as SubIcon,
  Superscript as SupIcon,
  Table as TableIcon,
  Trash2,
  Underline as UnderlineIcon,
  Undo2,
  Unlink,
  Video,
  X,
} from 'lucide-react';
import type { AdItemRecord } from '../../../shared/types';
import { sanitizeCmsUrl } from '../../../shared/htmlSanitizer';
import type { createAdminClient } from '../../api';
import { MediaPickerModal } from '../admin/MediaPickerModal';
import { CMS_BTN_PRIMARY, CMS_BTN_SECONDARY, CMS_INPUT_CLS } from '../admin/CmsUi';

type AdminClient = ReturnType<typeof createAdminClient>;

/* ------------------------------------------------------------------ */
/* Custom Tiptap Block Nodes (Safe Visual Previews, Zero Ad Scripts)   */
/* ------------------------------------------------------------------ */

function CmsAdNodeView({
  node,
  updateAttributes,
  deleteNode,
  selected,
}: {
  node: { attrs: Record<string, string> };
  updateAttributes: (attrs: Record<string, string>) => void;
  deleteNode: () => void;
  selected: boolean;
}) {
  const align = node.attrs.align || 'center';
  const label = node.attrs.label || 'Manual In-Article Advertisement';
  const slot = node.attrs.slotKey || 'article_manual_inline';

  return (
    <NodeViewWrapper
      as="div"
      data-cms-ad="1"
      className={`my-5 rounded-xl border-2 border-dashed px-4 py-3.5 select-none transition-colors ${
        selected
          ? 'border-[#155EEF] bg-[#EFF4FF] dark:bg-[#0A2547]'
          : 'border-[#98A2B3] dark:border-[#1E497A] bg-[#F8FAFC] dark:bg-[#03152D]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#155EEF] text-white flex items-center justify-center shrink-0">
            <Megaphone className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[12.5px] font-bold text-[#101828] dark:text-white truncate">
              {label}
            </div>
            <div className="text-[11px] text-[#667085] dark:text-slate-400">
              Slot: <span className="font-mono">{slot}</span> · Align: {align} · Controlled by Ads Manager
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5" contentEditable={false}>
          <select
            value={align}
            aria-label="Ad alignment"
            onChange={(e) => updateAttributes({ align: e.target.value })}
            className="h-7 px-2 rounded border border-[#D0D5DD] dark:border-[#1E497A] bg-white dark:bg-[#041C3A] text-[11px] font-semibold"
          >
            <option value="center">Center</option>
            <option value="left">Left</option>
            <option value="right">Right</option>
          </select>
          <button
            type="button"
            onClick={deleteNode}
            className="h-7 px-2 rounded border border-red-200 dark:border-red-900 bg-white dark:bg-[#041C3A] text-[#B42318] dark:text-red-300 text-[11px] font-semibold hover:bg-red-50"
          >
            Remove
          </button>
        </div>
      </div>
    </NodeViewWrapper>
  );
}

const CmsAdNode = Node.create({
  name: 'cmsAd',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      adId: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-ad-id') || '',
        renderHTML: (attrs) => (attrs.adId ? { 'data-ad-id': attrs.adId } : {}),
      },
      slotKey: {
        default: 'article_manual_inline',
        parseHTML: (el) => el.getAttribute('data-ad-slot') || 'article_manual_inline',
        renderHTML: (attrs) => ({ 'data-ad-slot': attrs.slotKey || 'article_manual_inline' }),
      },
      align: {
        default: 'center',
        parseHTML: (el) => el.getAttribute('data-ad-align') || 'center',
        renderHTML: (attrs) => ({ 'data-ad-align': attrs.align || 'center' }),
      },
      label: {
        default: 'Manual In-Article Advertisement',
        parseHTML: (el) => el.getAttribute('data-ad-label') || 'Manual In-Article Advertisement',
        renderHTML: (attrs) => ({ 'data-ad-label': attrs.label || 'Manual In-Article Advertisement' }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-cms-ad]' }];
  },
  renderHTML({ HTMLAttributes }) {
    const label = HTMLAttributes['data-ad-label'] || 'Advertisement Slot';
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-cms-ad': '1', class: 'cms-manual-ad-marker' }),
      label,
    ];
  },
  addNodeView() {
    return ReactNodeViewRenderer(CmsAdNodeView);
  },
});

const CmsCalloutNode = Node.create({
  name: 'cmsCallout',
  group: 'block',
  content: 'block+',
  defining: true,
  addAttributes() {
    return {
      calloutType: {
        default: 'info',
        parseHTML: (el) => el.getAttribute('data-callout-type') || 'info',
        renderHTML: (attrs) => ({ 'data-callout-type': attrs.calloutType || 'info' }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-cms-callout]' }];
  },
  renderHTML({ HTMLAttributes }) {
    const type = HTMLAttributes['data-callout-type'] || 'info';
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-cms-callout': '1',
        class: `cms-callout cms-callout-${type}`,
      }),
      0,
    ];
  },
});

const CmsButtonNode = Node.create({
  name: 'cmsButton',
  group: 'block',
  atom: true,
  addAttributes() {
    return {
      label: {
        default: 'Read Full Brief',
        parseHTML: (el) => el.textContent?.trim() || 'Read Full Brief',
      },
      href: {
        default: '/',
        parseHTML: (el) => el.querySelector('a')?.getAttribute('href') || '/',
      },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-cms-button]' }];
  },
  renderHTML({ node }) {
    const safeHref = sanitizeCmsUrl(String(node.attrs.href || '/'), true) || '/';
    return [
      'div',
      { 'data-cms-button': '1', class: 'cms-cta-wrap' },
      ['a', { href: safeHref, class: 'cms-cta-button' }, String(node.attrs.label || 'Open Link')],
    ];
  },
});

const CmsDocNode = Node.create({
  name: 'cmsDoc',
  group: 'block',
  atom: true,
  addAttributes() {
    return {
      title: {
        default: 'Attached Document',
        parseHTML: (el) => el.getAttribute('data-doc-title') || el.textContent?.trim() || 'Attached Document',
      },
      href: {
        default: '',
        parseHTML: (el) => el.querySelector('a')?.getAttribute('href') || '',
      },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-cms-doc]' }];
  },
  renderHTML({ node }) {
    const safeHref = sanitizeCmsUrl(String(node.attrs.href || ''), true) || '#';
    const title = String(node.attrs.title || 'Attached Document');
    return [
      'div',
      { 'data-cms-doc': '1', 'data-doc-title': title, class: 'cms-doc-card' },
      ['a', { href: safeHref, target: '_blank', rel: 'noopener noreferrer' }, `Download Document: ${title}`],
    ];
  },
});

const CmsTocNode = Node.create({
  name: 'cmsToc',
  group: 'block',
  atom: true,
  parseHTML() {
    return [{ tag: 'div[data-cms-toc]' }];
  },
  renderHTML() {
    return ['div', { 'data-cms-toc': '1', class: 'cms-toc-marker' }, 'Table of Contents (Auto-generated from headings)'];
  },
});

/* ------------------------------------------------------------------ */
/* Main Visual Editor Component                                       */
/* ------------------------------------------------------------------ */

export interface TiptapArticleEditorProps {
  value: string;
  onChange: (html: string) => void;
  client: AdminClient;
  adItems?: AdItemRecord[];
  placeholder?: string;
  minHeightPx?: number;
  allowAdInsert?: boolean;
  onEditorReady?: (api: { undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean }) => void;
}

export function TiptapArticleEditor({
  value,
  onChange,
  client,
  adItems = [],
  placeholder = 'Write your article here in Nepali or English... Type "/" for quick block commands',
  minHeightPx = 540,
  allowAdInsert = true,
  onEditorReady,
}: TiptapArticleEditorProps) {
  const isComposingRef = useRef(false);
  const lastEmittedRef = useRef(value || '');

  const [sourceMode, setSourceMode] = useState(false);
  const [sourceHtml, setSourceHtml] = useState(value || '');
  const [showFindReplace, setShowFindReplace] = useState(false);
  const [findTerm, setFindTerm] = useState('');
  const [replaceTerm, setReplaceTerm] = useState('');
  const [showInsertMenu, setShowInsertMenu] = useState(false);
  const [slashMenuOpen, setSlashMenuOpen] = useState(false);

  // Sub-modals
  const [mediaOpen, setMediaOpen] = useState(false);
  const [docPickerOpen, setDocPickerOpen] = useState(false);
  const [linkModal, setLinkModal] = useState<{ open: boolean; url: string; newTab: boolean }>({
    open: false,
    url: '',
    newTab: true,
  });
  const [videoModal, setVideoModal] = useState<{ open: boolean; url: string }>({ open: false, url: '' });
  const [adModal, setAdModal] = useState<{ open: boolean; adId: string; slotKey: string; align: 'left' | 'center' | 'right'; label: string }>({
    open: false,
    adId: '',
    slotKey: 'article_manual_inline',
    align: 'center',
    label: 'Manual In-Article Advertisement',
  });
  const [buttonModal, setButtonModal] = useState<{ open: boolean; label: string; href: string }>({
    open: false,
    label: 'Read Official Notice',
    href: '/documents',
  });

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        link: false,
        underline: false,
      }),
      Underline,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Superscript,
      Subscript,
      Link.configure({
        openOnClick: false,
        HTMLAttributes: {
          rel: 'noopener noreferrer',
        },
      }),
      Image.configure({
        HTMLAttributes: {
          class: 'cms-article-img rounded-xl max-w-full h-auto my-4',
        },
      }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder }),
      CharacterCount,
      Youtube.configure({
        controls: true,
        nocookie: true,
        width: 640,
        height: 360,
      }),
      CmsAdNode,
      CmsCalloutNode,
      CmsButtonNode,
      CmsDocNode,
      CmsTocNode,
    ],
    content: value || '<p></p>',
    editorProps: {
      attributes: {
        class: 'ProseMirror focus:outline-none',
        style: `min-height: ${minHeightPx}px;`,
      },
      handleDOMEvents: {
        compositionstart: () => {
          isComposingRef.current = true;
          return false;
        },
        compositionend: (_view) => {
          isComposingRef.current = false;
          if (editor) {
            const html = editor.getHTML();
            lastEmittedRef.current = html;
            onChange(html);
          }
          return false;
        },
      },
    },
    onUpdate: ({ editor: ed }) => {
      if (isComposingRef.current) return;
      const html = ed.getHTML();
      lastEmittedRef.current = html;
      setSourceHtml(html);
      onChange(html);

      // Detect "/" at start of empty/slash-only line for quick slash command
      const { state } = ed;
      const { $from } = state.selection;
      const lineText = $from.parent.textContent || '';
      if (lineText === '/') {
        setSlashMenuOpen(true);
      } else if (slashMenuOpen && !lineText.startsWith('/')) {
        setSlashMenuOpen(false);
      }
    },
  });

  // Sync external value changes (e.g. revision restore or switching articles) without breaking cursor during typing
  useEffect(() => {
    if (!editor) return;
    if (value !== lastEmittedRef.current && value !== editor.getHTML()) {
      lastEmittedRef.current = value || '<p></p>';
      setSourceHtml(value || '');
      editor.commands.setContent(value || '<p></p>', { emitUpdate: false });
    }
  }, [value, editor]);

  useEffect(() => {
    if (!editor || !onEditorReady) return;
    onEditorReady({
      undo: () => editor.chain().focus().undo().run(),
      redo: () => editor.chain().focus().redo().run(),
      canUndo: editor.can().undo(),
      canRedo: editor.can().redo(),
    });
  }, [editor, onEditorReady, value]);

  const removeTrailingSlashTrigger = useCallback(() => {
    if (!editor) return;
    const { state } = editor;
    const { $from } = state.selection;
    if ($from.parent.textContent === '/') {
      editor
        .chain()
        .focus()
        .deleteRange({ from: $from.start(), to: $from.end() })
        .run();
    }
    setSlashMenuOpen(false);
  }, [editor]);

  const insertBlockItems = useMemo(
    () => [
      {
        id: 'h2',
        label: 'Heading 2 (Section)',
        icon: Heading2,
        action: () => editor?.chain().focus().toggleHeading({ level: 2 }).run(),
      },
      {
        id: 'h3',
        label: 'Heading 3 (Sub-section)',
        icon: Heading3,
        action: () => editor?.chain().focus().toggleHeading({ level: 3 }).run(),
      },
      {
        id: 'image',
        label: 'Image from R2 / Media Library',
        icon: ImageIcon,
        action: () => setMediaOpen(true),
      },
      ...(allowAdInsert
        ? [
            {
              id: 'ad',
              label: 'Advertisement Block ([+ Insert Ad])',
              icon: Megaphone,
              action: () =>
                setAdModal({
                  open: true,
                  adId: '',
                  slotKey: 'article_manual_inline',
                  align: 'center',
                  label: 'Manual In-Article Advertisement',
                }),
            },
          ]
        : []),
      {
        id: 'callout-info',
        label: 'Info Callout Box',
        icon: Info,
        action: () =>
          editor
            ?.chain()
            .focus()
            .insertContent({
              type: 'cmsCallout',
              attrs: { calloutType: 'info' },
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Key takeaway or official note...' }] }],
            })
            .run(),
      },
      {
        id: 'table',
        label: 'Table (3×3 with Header)',
        icon: TableIcon,
        action: () => editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
      },
      {
        id: 'checklist',
        label: 'Checklist / Task List',
        icon: CheckSquare,
        action: () => editor?.chain().focus().toggleTaskList().run(),
      },
      {
        id: 'quote',
        label: 'Editorial Blockquote',
        icon: Quote,
        action: () => editor?.chain().focus().toggleBlockquote().run(),
      },
      {
        id: 'youtube',
        label: 'YouTube / Video Embed',
        icon: Video,
        action: () => setVideoModal({ open: true, url: '' }),
      },
      {
        id: 'doc',
        label: 'Document Attachment Card',
        icon: FileText,
        action: () => setDocPickerOpen(true),
      },
      {
        id: 'button',
        label: 'Call-To-Action Button',
        icon: MousePointerClick,
        action: () => setButtonModal({ open: true, label: 'Read Full Document', href: '/documents' }),
      },
      {
        id: 'toc',
        label: 'Inline Table of Contents Marker',
        icon: Sparkles,
        action: () => editor?.chain().focus().insertContent({ type: 'cmsToc' }).run(),
      },
      {
        id: 'divider',
        label: 'Horizontal Divider',
        icon: Minus,
        action: () => editor?.chain().focus().setHorizontalRule().run(),
      },
    ],
    [editor, allowAdInsert]
  );

  const handleFindReplaceAll = () => {
    if (!findTerm || !editor) return;
    const html = editor.getHTML();
    const escaped = findTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const updated = html.replace(new RegExp(escaped, 'g'), replaceTerm);
    editor.commands.setContent(updated, { emitUpdate: true });
    setShowFindReplace(false);
  };

  if (!editor) {
    return (
      <div className="rounded-2xl border border-[#E4E7EC] dark:border-[#123661] bg-white dark:bg-[#041C3A] p-8 text-center text-sm text-slate-500">
        Loading visual editor...
      </div>
    );
  }

  const tbBtn = (active: boolean) =>
    `h-8 min-w-[32px] px-2 rounded-lg inline-flex items-center justify-center gap-1 text-[12px] font-semibold transition-colors ${
      active
        ? 'bg-[#155EEF] text-white'
        : 'text-[#344054] dark:text-slate-200 hover:bg-[#F2F4F7] dark:hover:bg-[#0A2547]'
    }`;

  const inTable = editor.isActive('table');

  return (
    <div className="rounded-2xl border border-[#E4E7EC] dark:border-[#123661] bg-white dark:bg-[#041C3A] shadow-sm overflow-visible">
      {/* Sticky Formatting Toolbar */}
      <div className="sticky top-14 z-20 rounded-t-2xl border-b border-[#E4E7EC] dark:border-[#123661] bg-[#F8FAFC]/95 dark:bg-[#03152D]/95 backdrop-blur px-2.5 py-2 flex flex-wrap items-center gap-1">
        {/* Insert Block Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowInsertMenu((v) => !v)}
            className="h-8 px-2.5 rounded-lg bg-[#155EEF] hover:bg-[#124ED1] text-white text-[12px] font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Insert</span>
          </button>
          {showInsertMenu && (
            <div className="absolute left-0 top-full mt-1.5 w-64 rounded-xl border border-[#E4E7EC] dark:border-[#123661] bg-white dark:bg-[#041C3A] shadow-xl py-1.5 z-30 max-h-80 overflow-y-auto">
              {insertBlockItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setShowInsertMenu(false);
                      item.action();
                    }}
                    className="w-full px-3 py-2 text-left text-[12.5px] font-medium text-[#101828] dark:text-slate-100 hover:bg-[#EFF4FF] dark:hover:bg-[#0A2547] flex items-center gap-2.5"
                  >
                    <Icon className="w-4 h-4 text-[#155EEF] shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <span className="w-px h-5 bg-[#E4E7EC] dark:bg-[#163B66] mx-0.5" />

        {/* Block Level Switcher */}
        <select
          aria-label="Text style"
          value={
            editor.isActive('heading', { level: 2 })
              ? 'h2'
              : editor.isActive('heading', { level: 3 })
                ? 'h3'
                : editor.isActive('heading', { level: 4 })
                  ? 'h4'
                  : 'p'
          }
          onChange={(e) => {
            const v = e.target.value;
            if (v === 'p') editor.chain().focus().setParagraph().run();
            else if (v === 'h2') editor.chain().focus().toggleHeading({ level: 2 }).run();
            else if (v === 'h3') editor.chain().focus().toggleHeading({ level: 3 }).run();
            else if (v === 'h4') editor.chain().focus().toggleHeading({ level: 4 }).run();
          }}
          className="h-8 px-2 rounded-lg border border-[#D0D5DD] dark:border-[#163B66] bg-white dark:bg-[#041C3A] text-[12px] font-semibold text-[#101828] dark:text-slate-100"
        >
          <option value="p">Paragraph</option>
          <option value="h2">Heading 2</option>
          <option value="h3">Heading 3</option>
          <option value="h4">Heading 4</option>
        </select>

        {/* Inline Marks */}
        <button type="button" title="Bold" onClick={() => editor.chain().focus().toggleBold().run()} className={tbBtn(editor.isActive('bold'))}>
          <Bold className="w-3.5 h-3.5" />
        </button>
        <button type="button" title="Italic" onClick={() => editor.chain().focus().toggleItalic().run()} className={tbBtn(editor.isActive('italic'))}>
          <Italic className="w-3.5 h-3.5" />
        </button>
        <button type="button" title="Underline" onClick={() => editor.chain().focus().toggleUnderline().run()} className={tbBtn(editor.isActive('underline'))}>
          <UnderlineIcon className="w-3.5 h-3.5" />
        </button>
        <button type="button" title="Strikethrough" onClick={() => editor.chain().focus().toggleStrike().run()} className={tbBtn(editor.isActive('strike'))}>
          <Strikethrough className="w-3.5 h-3.5" />
        </button>
        <button type="button" title="Highlight" onClick={() => editor.chain().focus().toggleHighlight({ color: '#FEF08A' }).run()} className={tbBtn(editor.isActive('highlight'))}>
          <Highlighter className="w-3.5 h-3.5" />
        </button>
        <label title="Text Color" className="h-8 px-1.5 rounded-lg hover:bg-[#F2F4F7] dark:hover:bg-[#0A2547] inline-flex items-center cursor-pointer">
          <input
            type="color"
            aria-label="Text color"
            value={editor.getAttributes('textStyle').color || '#101828'}
            onChange={(e) => editor.chain().focus().setColor(e.target.value).run()}
            className="w-4 h-4 rounded border-0 bg-transparent cursor-pointer"
          />
        </label>
        <button type="button" title="Superscript" onClick={() => editor.chain().focus().toggleSuperscript().run()} className={tbBtn(editor.isActive('superscript'))}>
          <SupIcon className="w-3.5 h-3.5" />
        </button>
        <button type="button" title="Subscript" onClick={() => editor.chain().focus().toggleSubscript().run()} className={tbBtn(editor.isActive('subscript'))}>
          <SubIcon className="w-3.5 h-3.5" />
        </button>

        <span className="w-px h-5 bg-[#E4E7EC] dark:bg-[#163B66] mx-0.5" />

        {/* Alignment */}
        <button type="button" title="Align Left" onClick={() => editor.chain().focus().setTextAlign('left').run()} className={tbBtn(editor.isActive({ textAlign: 'left' }))}>
          <AlignLeft className="w-3.5 h-3.5" />
        </button>
        <button type="button" title="Align Center" onClick={() => editor.chain().focus().setTextAlign('center').run()} className={tbBtn(editor.isActive({ textAlign: 'center' }))}>
          <AlignCenter className="w-3.5 h-3.5" />
        </button>
        <button type="button" title="Align Right" onClick={() => editor.chain().focus().setTextAlign('right').run()} className={tbBtn(editor.isActive({ textAlign: 'right' }))}>
          <AlignRight className="w-3.5 h-3.5" />
        </button>
        <button type="button" title="Justify" onClick={() => editor.chain().focus().setTextAlign('justify').run()} className={tbBtn(editor.isActive({ textAlign: 'justify' }))}>
          <AlignJustify className="w-3.5 h-3.5" />
        </button>

        <span className="w-px h-5 bg-[#E4E7EC] dark:bg-[#163B66] mx-0.5" />

        {/* Lists & Blocks */}
        <button type="button" title="Bullet List" onClick={() => editor.chain().focus().toggleBulletList().run()} className={tbBtn(editor.isActive('bulletList'))}>
          <List className="w-3.5 h-3.5" />
        </button>
        <button type="button" title="Numbered List" onClick={() => editor.chain().focus().toggleOrderedList().run()} className={tbBtn(editor.isActive('orderedList'))}>
          <ListOrdered className="w-3.5 h-3.5" />
        </button>
        <button type="button" title="Checklist" onClick={() => editor.chain().focus().toggleTaskList().run()} className={tbBtn(editor.isActive('taskList'))}>
          <CheckSquare className="w-3.5 h-3.5" />
        </button>
        <button type="button" title="Blockquote" onClick={() => editor.chain().focus().toggleBlockquote().run()} className={tbBtn(editor.isActive('blockquote'))}>
          <Quote className="w-3.5 h-3.5" />
        </button>
        <button type="button" title="Code Block" onClick={() => editor.chain().focus().toggleCodeBlock().run()} className={tbBtn(editor.isActive('codeBlock'))}>
          <Code className="w-3.5 h-3.5" />
        </button>

        <span className="w-px h-5 bg-[#E4E7EC] dark:bg-[#163B66] mx-0.5" />

        {/* Media, Links, Tables, Direct Ad */}
        <button
          type="button"
          title="Insert or Edit Link"
          onClick={() =>
            setLinkModal({
              open: true,
              url: editor.getAttributes('link').href || '',
              newTab: editor.getAttributes('link').target === '_blank',
            })
          }
          className={tbBtn(editor.isActive('link'))}
        >
          <Link2 className="w-3.5 h-3.5" />
        </button>
        {editor.isActive('link') && (
          <button type="button" title="Remove Link" onClick={() => editor.chain().focus().unsetLink().run()} className={tbBtn(false)}>
            <Unlink className="w-3.5 h-3.5" />
          </button>
        )}
        <button type="button" title="Insert Image" onClick={() => setMediaOpen(true)} className={tbBtn(false)}>
          <ImageIcon className="w-3.5 h-3.5" />
        </button>
        <button type="button" title="Insert Video" onClick={() => setVideoModal({ open: true, url: '' })} className={tbBtn(false)}>
          <Video className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title="Insert Table"
          onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
          className={tbBtn(inTable)}
        >
          <TableIcon className="w-3.5 h-3.5" />
        </button>
        {allowAdInsert && (
          <button
            type="button"
            title="Insert Advertisement Block"
            onClick={() =>
              setAdModal({
                open: true,
                adId: '',
                slotKey: 'article_manual_inline',
                align: 'center',
                label: 'Manual In-Article Advertisement',
              })
            }
            className="h-8 px-2.5 rounded-lg border border-[#D0D5DD] dark:border-[#1E497A] bg-white dark:bg-[#041C3A] hover:border-[#155EEF] text-[#155EEF] dark:text-sky-300 text-[11.5px] font-semibold inline-flex items-center gap-1"
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span>+ Ad</span>
          </button>
        )}

        <div className="ml-auto flex items-center gap-1">
          <button type="button" title="Find & Replace" onClick={() => setShowFindReplace((v) => !v)} className={tbBtn(showFindReplace)}>
            <Search className="w-3.5 h-3.5" />
          </button>
          <button type="button" title="Undo" disabled={!editor.can().undo()} onClick={() => editor.chain().focus().undo().run()} className={`${tbBtn(false)} disabled:opacity-40`}>
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button type="button" title="Redo" disabled={!editor.can().redo()} onClick={() => editor.chain().focus().redo().run()} className={`${tbBtn(false)} disabled:opacity-40`}>
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (!sourceMode) {
                setSourceHtml(editor.getHTML());
                setSourceMode(true);
              } else {
                editor.commands.setContent(sourceHtml || '<p></p>', { emitUpdate: true });
                setSourceMode(false);
              }
            }}
            className={tbBtn(sourceMode)}
          >
            <span className="font-mono text-[11px]">{sourceMode ? 'Visual' : 'HTML'}</span>
          </button>
        </div>
      </div>

      {/* Contextual Table Bar */}
      {inTable && !sourceMode && (
        <div className="px-3 py-1.5 bg-[#EFF4FF] dark:bg-[#0A2547] border-b border-[#E4E7EC] dark:border-[#123661] flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="font-bold text-[#155EEF] dark:text-sky-300 mr-1">Table Controls:</span>
          <button type="button" onClick={() => editor.chain().focus().addRowAfter().run()} className="px-2 py-1 rounded bg-white dark:bg-[#03152D] border border-[#D0D5DD] dark:border-[#1E497A] font-semibold">
            + Row
          </button>
          <button type="button" onClick={() => editor.chain().focus().deleteRow().run()} className="px-2 py-1 rounded bg-white dark:bg-[#03152D] border border-[#D0D5DD] dark:border-[#1E497A] font-semibold">
            - Row
          </button>
          <button type="button" onClick={() => editor.chain().focus().addColumnAfter().run()} className="px-2 py-1 rounded bg-white dark:bg-[#03152D] border border-[#D0D5DD] dark:border-[#1E497A] font-semibold">
            + Column
          </button>
          <button type="button" onClick={() => editor.chain().focus().deleteColumn().run()} className="px-2 py-1 rounded bg-white dark:bg-[#03152D] border border-[#D0D5DD] dark:border-[#1E497A] font-semibold">
            - Column
          </button>
          <button type="button" onClick={() => editor.chain().focus().deleteTable().run()} className="px-2 py-1 rounded bg-white dark:bg-[#03152D] border border-red-200 dark:border-red-800 text-[#B42318] dark:text-red-300 font-semibold inline-flex items-center gap-1">
            <Trash2 className="w-3 h-3" /> Delete Table
          </button>
        </div>
      )}

      {/* Find & Replace Drawer Bar */}
      {showFindReplace && !sourceMode && (
        <div className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#03152D] border-b border-[#E4E7EC] dark:border-[#123661] flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={findTerm}
            onChange={(e) => setFindTerm(e.target.value)}
            placeholder="Find text..."
            className="h-8 px-2.5 rounded-lg border border-[#D0D5DD] dark:border-[#163B66] bg-white dark:bg-[#041C3A] text-xs w-44"
          />
          <input
            type="text"
            value={replaceTerm}
            onChange={(e) => setReplaceTerm(e.target.value)}
            placeholder="Replace with..."
            className="h-8 px-2.5 rounded-lg border border-[#D0D5DD] dark:border-[#163B66] bg-white dark:bg-[#041C3A] text-xs w-44"
          />
          <button type="button" onClick={handleFindReplaceAll} className={CMS_BTN_PRIMARY}>
            <Replace className="w-3.5 h-3.5" />
            <span>Replace All</span>
          </button>
          <button type="button" onClick={() => setShowFindReplace(false)} className="ml-auto text-xs text-slate-500 hover:text-slate-700">
            Close
          </button>
        </div>
      )}

      {/* Slash Quick-Insert Bar */}
      {slashMenuOpen && !sourceMode && (
        <div className="mx-4 mt-3 p-2 rounded-xl border border-[#155EEF]/40 bg-[#EFF4FF] dark:bg-[#0A2547] flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-[#155EEF] dark:text-sky-300 px-1.5">Quick Insert (/):</span>
          {insertBlockItems.slice(0, 8).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  removeTrailingSlashTrigger();
                  item.action();
                }}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#03152D] border border-[#D0D5DD] dark:border-[#1E497A] hover:border-[#155EEF] text-[11.5px] font-semibold inline-flex items-center gap-1.5"
              >
                <Icon className="w-3.5 h-3.5 text-[#155EEF]" />
                <span>{item.label.split(' (')[0]}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setSlashMenuOpen(false)}
            className="ml-auto p-1 text-slate-500 hover:text-slate-800"
            aria-label="Close slash menu"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Writing Canvas or HTML Source Mode */}
      {sourceMode ? (
        <div className="p-4">
          <div className="mb-2 flex items-center justify-between text-[11.5px] text-[#667085] dark:text-slate-400">
            <span>Optional HTML Source Mode (sanitized safely on save)</span>
            <button
              type="button"
              onClick={() => {
                editor.commands.setContent(sourceHtml || '<p></p>', { emitUpdate: true });
                setSourceMode(false);
              }}
              className="text-[#155EEF] font-semibold hover:underline"
            >
              Apply HTML & Switch to Visual
            </button>
          </div>
          <textarea
            value={sourceHtml}
            onChange={(e) => {
              setSourceHtml(e.target.value);
              lastEmittedRef.current = e.target.value;
              onChange(e.target.value);
            }}
            rows={20}
            className="w-full p-3 rounded-xl border border-[#D0D5DD] dark:border-[#163B66] bg-[#0B172A] text-emerald-300 font-mono text-[12.5px] leading-relaxed focus:outline-none"
          />
        </div>
      ) : (
        <div className="px-5 sm:px-8 py-6">
          <EditorContent editor={editor} />
        </div>
      )}

      {/* Footer Character / Heading Quick Stats */}
      <div className="px-4 py-2 border-t border-[#E4E7EC] dark:border-[#123661] bg-[#F8FAFC] dark:bg-[#03152D] flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#667085] dark:text-slate-400">
        <span>Supports Nepali (Devanagari IME) & English · Type / on a new line to insert blocks</span>
        <span className="tabular-nums font-medium">
          {editor.storage.characterCount?.words?.() || 0} words · {editor.storage.characterCount?.characters?.() || 0} chars
        </span>
      </div>

      {/* Media Picker for Inline Images */}
      <MediaPickerModal
        open={mediaOpen}
        title="Insert Image into Article"
        folder="articles"
        client={client}
        onClose={() => setMediaOpen(false)}
        onSelect={(asset) => {
          editor
            .chain()
            .focus()
            .setImage({ src: asset.url, alt: asset.altText || asset.fileName || 'Article image' })
            .run();
        }}
      />

      {/* Media Picker for Document Card */}
      <MediaPickerModal
        open={docPickerOpen}
        title="Attach Document File"
        accept="*/*"
        folder="documents"
        client={client}
        onClose={() => setDocPickerOpen(false)}
        onSelect={(asset) => {
          editor
            .chain()
            .focus()
            .insertContent({
              type: 'cmsDoc',
              attrs: { title: asset.fileName || asset.altText || 'Download File', href: asset.url },
            })
            .run();
        }}
      />

      {/* Link Modal */}
      {linkModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661] p-4 space-y-3 shadow-2xl">
            <h4 className="font-display font-bold text-sm text-[#101828] dark:text-white">Insert / Edit Hyperlink</h4>
            <input
              type="url"
              value={linkModal.url}
              onChange={(e) => setLinkModal((s) => ({ ...s, url: e.target.value }))}
              placeholder="https://... or /articles/slug"
              className={CMS_INPUT_CLS}
            />
            <label className="flex items-center gap-2 text-xs text-[#344054] dark:text-slate-200">
              <input
                type="checkbox"
                checked={linkModal.newTab}
                onChange={(e) => setLinkModal((s) => ({ ...s, newTab: e.target.checked }))}
              />
              <span>Open link in a new tab</span>
            </label>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setLinkModal({ open: false, url: '', newTab: true })} className={CMS_BTN_SECONDARY}>
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const safe = sanitizeCmsUrl(linkModal.url, true);
                  if (safe) {
                    editor
                      .chain()
                      .focus()
                      .extendMarkRange('link')
                      .setLink({ href: safe, target: linkModal.newTab ? '_blank' : undefined })
                      .run();
                  }
                  setLinkModal({ open: false, url: '', newTab: true });
                }}
                className={CMS_BTN_PRIMARY}
              >
                Apply Link
              </button>
            </div>
          </div>
        </div>
      )}

      {/* YouTube / Video Modal */}
      {videoModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661] p-4 space-y-3 shadow-2xl">
            <h4 className="font-display font-bold text-sm text-[#101828] dark:text-white">Embed YouTube Video</h4>
            <input
              type="url"
              value={videoModal.url}
              onChange={(e) => setVideoModal((s) => ({ ...s, url: e.target.value }))}
              placeholder="https://www.youtube.com/watch?v=..."
              className={CMS_INPUT_CLS}
            />
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setVideoModal({ open: false, url: '' })} className={CMS_BTN_SECONDARY}>
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (videoModal.url.trim()) {
                    editor.commands.setYoutubeVideo({ src: videoModal.url.trim() });
                  }
                  setVideoModal({ open: false, url: '' });
                }}
                className={CMS_BTN_PRIMARY}
              >
                Embed Video
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Advertisement Block Modal */}
      {adModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661] p-4 space-y-3 shadow-2xl">
            <h4 className="font-display font-bold text-sm text-[#101828] dark:text-white">Insert Advertisement Block</h4>
            <div>
              <label className="block text-xs font-semibold mb-1">Choose Specific Ad Item (Optional)</label>
              <select
                value={adModal.adId}
                onChange={(e) => {
                  const chosen = adItems.find((a) => a.id === e.target.value);
                  setAdModal((s) => ({
                    ...s,
                    adId: e.target.value,
                    label: chosen ? chosen.name : 'Manual In-Article Advertisement',
                  }));
                }}
                className={CMS_INPUT_CLS}
              >
                <option value="">Use Placement Default (Manual In-Article)</option>
                {adItems.map((ad) => (
                  <option key={ad.id} value={ad.id}>
                    {ad.name} ({ad.advertiserName || ad.adType})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold mb-1">Slot Key</label>
                <input
                  type="text"
                  value={adModal.slotKey}
                  onChange={(e) => setAdModal((s) => ({ ...s, slotKey: e.target.value }))}
                  className={CMS_INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Alignment</label>
                <select
                  value={adModal.align}
                  onChange={(e) => setAdModal((s) => ({ ...s, align: e.target.value as 'left' | 'center' | 'right' }))}
                  className={CMS_INPUT_CLS}
                >
                  <option value="center">Center</option>
                  <option value="left">Left</option>
                  <option value="right">Right</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Editor Block Label</label>
              <input
                type="text"
                value={adModal.label}
                onChange={(e) => setAdModal((s) => ({ ...s, label: e.target.value }))}
                className={CMS_INPUT_CLS}
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setAdModal((s) => ({ ...s, open: false }))} className={CMS_BTN_SECONDARY}>
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  editor
                    .chain()
                    .focus()
                    .insertContent({
                      type: 'cmsAd',
                      attrs: {
                        adId: adModal.adId,
                        slotKey: adModal.slotKey || 'article_manual_inline',
                        align: adModal.align,
                        label: adModal.label || 'Manual In-Article Advertisement',
                      },
                    })
                    .run();
                  setAdModal((s) => ({ ...s, open: false }));
                }}
                className={CMS_BTN_PRIMARY}
              >
                Insert Ad Block
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CTA Button Modal */}
      {buttonModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661] p-4 space-y-3 shadow-2xl">
            <h4 className="font-display font-bold text-sm text-[#101828] dark:text-white">Insert CTA Button</h4>
            <input
              type="text"
              value={buttonModal.label}
              onChange={(e) => setButtonModal((s) => ({ ...s, label: e.target.value }))}
              placeholder="Button label"
              className={CMS_INPUT_CLS}
            />
            <input
              type="text"
              value={buttonModal.href}
              onChange={(e) => setButtonModal((s) => ({ ...s, href: e.target.value }))}
              placeholder="Target link (/documents or https://...)"
              className={CMS_INPUT_CLS}
            />
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setButtonModal((s) => ({ ...s, open: false }))} className={CMS_BTN_SECONDARY}>
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  editor
                    .chain()
                    .focus()
                    .insertContent({
                      type: 'cmsButton',
                      attrs: { label: buttonModal.label, href: buttonModal.href },
                    })
                    .run();
                  setButtonModal((s) => ({ ...s, open: false }));
                }}
                className={CMS_BTN_PRIMARY}
              >
                Insert Button
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
