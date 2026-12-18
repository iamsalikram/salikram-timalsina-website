import React, { useEffect, useState } from 'react';
import { Check, FileText, Image as ImageIcon, Search, Upload, X } from 'lucide-react';
import type { MediaAssetRecord } from '../../../shared/types';
import type { createAdminClient } from '../../api';
import { CMS_BTN_PRIMARY, CMS_BTN_SECONDARY, CMS_INPUT_CLS } from './CmsUi';

type AdminClient = ReturnType<typeof createAdminClient>;

async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

export function MediaPickerModal({
  open,
  title = 'Select Media Asset',
  accept = 'image/*',
  folder = 'articles',
  client,
  onSelect,
  onClose,
}: {
  open: boolean;
  title?: string;
  accept?: string;
  folder?: string;
  client: AdminClient;
  onSelect: (asset: { url: string; altText?: string; fileName?: string }) => void;
  onClose: () => void;
}) {
  const [assets, setAssets] = useState<MediaAssetRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState('all');
  const [customUrl, setCustomUrl] = useState('');
  const [customAlt, setCustomAlt] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadAssets = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await client.listMedia();
      setAssets(list);
    } catch (e) {
      setError((e as Error).message || 'Unable to load Media Library.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      loadAssets().catch(() => {});
    }
  }, [open]);

  if (!open) return null;

  const builtInImages: Array<{ id: string; url: string; fileName: string; folder: string; altText: string }> = [
    { id: 'builtin-1', url: '/assets/extracted/featured_article.png', fileName: 'Himalayan Peaks Cover', folder: 'built-in', altText: 'Himalayan mountain landscape' },
    { id: 'builtin-2', url: '/assets/extracted/article_thumb_1.png', fileName: 'Desk Balance Cover', folder: 'built-in', altText: 'Calm workspace and journal' },
    { id: 'builtin-3', url: '/assets/extracted/article_thumb_2.png', fileName: 'Time Management Cover', folder: 'built-in', altText: 'Focused study setup' },
    { id: 'builtin-4', url: '/assets/extracted/article_thumb_3.png', fileName: 'Mountain Lake Cover', folder: 'built-in', altText: 'Clear Himalayan lake view' },
    { id: 'builtin-5', url: '/assets/extracted/about_portrait.png', fileName: 'Author Portrait', folder: 'built-in', altText: 'Salikram Timalsina portrait' },
  ];

  const folders = ['all', 'built-in', ...Array.from(new Set(assets.map((a) => a.folder || 'general')))];
  const isImageOnly = accept.startsWith('image');

  const combined = [
    ...(isImageOnly ? builtInImages.map((b) => ({ ...b, mimeType: 'image/png', sizeBytes: 0, createdAt: '' })) : []),
    ...assets.filter((a) => (isImageOnly ? a.mimeType.startsWith('image/') : true)),
  ].filter((item) => {
    if (folderFilter !== 'all' && item.folder !== folderFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return `${item.fileName} ${item.altText || ''} ${item.folder}`.toLowerCase().includes(q);
    }
    return true;
  });

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const base64Data = await fileToDataUrl(file);
      const uploaded = await client.uploadMedia({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64Data,
        folder,
        altText: customAlt || file.name.replace(/\.[^.]+$/, ''),
      });
      await loadAssets();
      onSelect({ url: uploaded.url, altText: uploaded.altText || file.name, fileName: uploaded.fileName });
      onClose();
    } catch (err) {
      setError((err as Error).message || 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5" role="dialog" aria-modal="true" aria-label={title}>
      <div className="fixed inset-0 bg-slate-950/65" onClick={onClose} />
      <div className="relative z-10 w-full max-w-4xl max-h-[90vh] bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E4E7EC] dark:border-[#123661] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-[#155EEF]" />
            <h3 className="font-display font-bold text-[15px] text-[#101828] dark:text-white">{title}</h3>
          </div>
          <div className="flex items-center gap-2">
            <label className={`${CMS_BTN_PRIMARY} cursor-pointer`}>
              <Upload className="w-3.5 h-3.5" />
              <span>{uploading ? 'Uploading...' : 'Upload New File'}</span>
              <input type="file" accept={accept} className="hidden" disabled={uploading} onChange={handleUpload} />
            </label>
            <button type="button" onClick={onClose} aria-label="Close media picker" className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-[#0A2547] flex items-center justify-center">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 border-b border-[#E4E7EC] dark:border-[#123661] bg-[#F8FAFC] dark:bg-[#03152D] space-y-2.5">
          {error && (
            <div className="px-3 py-2 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-200">
              {error}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[#98A2B3] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search media by filename or alt text..."
                className="w-full h-9 pl-8 pr-3 rounded-lg border border-[#D0D5DD] dark:border-[#163B66] bg-white dark:bg-[#041C3A] text-xs"
              />
            </div>
            <select
              value={folderFilter}
              onChange={(e) => setFolderFilter(e.target.value)}
              aria-label="Filter folder"
              className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-[#163B66] bg-white dark:bg-[#041C3A] text-xs"
            >
              {folders.map((f) => (
                <option key={f} value={f}>
                  Folder: {f}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500">Loading Media Library...</div>
          ) : combined.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">No media files match this filter. Upload a file or insert a direct URL below.</div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {combined.map((asset) => {
                const isImg = asset.mimeType.startsWith('image/');
                return (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => {
                      onSelect({
                        url: asset.url,
                        altText: asset.altText || customAlt || asset.fileName,
                        fileName: asset.fileName,
                      });
                      onClose();
                    }}
                    className="group text-left rounded-xl border border-[#E4E7EC] dark:border-[#123661] hover:border-[#155EEF] overflow-hidden bg-white dark:bg-[#03152D] transition-colors"
                  >
                    <div className="aspect-[4/3] bg-slate-100 dark:bg-[#021226] flex items-center justify-center overflow-hidden">
                      {isImg ? (
                        <img
                          src={asset.url}
                          alt={asset.altText || asset.fileName}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <FileText className="w-8 h-8 text-[#155EEF]" />
                      )}
                    </div>
                    <div className="p-2">
                      <div className="text-[11.5px] font-semibold truncate text-[#101828] dark:text-white">
                        {asset.fileName}
                      </div>
                      <div className="text-[10px] text-[#667085] dark:text-slate-400 truncate">
                        {asset.folder}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="p-3.5 border-t border-[#E4E7EC] dark:border-[#123661] bg-[#F8FAFC] dark:bg-[#03152D] flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={customUrl}
            onChange={(e) => setCustomUrl(e.target.value)}
            placeholder="Or paste trusted URL (/assets/... or https://...)"
            className={`${CMS_INPUT_CLS} flex-1 min-w-[200px]`}
          />
          <input
            type="text"
            value={customAlt}
            onChange={(e) => setCustomAlt(e.target.value)}
            placeholder="Alt text (accessibility)"
            className={`${CMS_INPUT_CLS} w-48`}
          />
          <button
            type="button"
            disabled={!customUrl.trim()}
            onClick={() => {
              onSelect({ url: customUrl.trim(), altText: customAlt.trim() || undefined });
              onClose();
            }}
            className={CMS_BTN_PRIMARY}
          >
            <Check className="w-3.5 h-3.5" />
            <span>Use URL</span>
          </button>
          <button type="button" onClick={onClose} className={CMS_BTN_SECONDARY}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
