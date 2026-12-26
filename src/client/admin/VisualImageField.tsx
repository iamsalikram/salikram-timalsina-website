import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  Crop,
  Eye,
  EyeOff,
  FolderOpen,
  Monitor,
  RotateCcw,
  Smartphone,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { MediaAssetRecord } from '../../shared/types';
import type { V2ImageFraming } from '../../shared/v2Types';
import {
  CMS_BTN_PRIMARY,
  CMS_BTN_SECONDARY,
  CMS_HELPER_CLS,
  CMS_INPUT_CLS,
} from '../components/admin/CmsUi';

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface VisualImageApi {
  listMedia: () => Promise<MediaAssetRecord[]>;
  uploadMedia: (payload: {
    fileName: string;
    mimeType: string;
    base64Data: string;
    folder?: string;
    altText?: string;
  }) => Promise<{ id: string; url: string; fileName: string }>;
}

/**
 * Unified visual image & background manager for CMS v1.1.0.
 * - Shows thumbnail on light/dark neutral preview
 * - Displays recommended dimensions, aspect ratio, supported formats, and actual dimensions
 * - Upload, Replace, Choose from Media Library, Remove, Crop & Reposition, Alt Text
 * - Direct URL entry tucked inside Advanced disclosure (never required)
 */
export function VisualImageField({
  label,
  whereUsed,
  value,
  originalUrl,
  onChange,
  framing,
  onFramingChange,
  recommendedDimensions = '1600 × 900 px',
  aspectRatio = '16:9',
  formats = 'PNG, JPG, WebP, SVG',
  folder = 'branding',
  accept = 'image/*,.svg',
  previewSurface = 'checker',
  api,
  flash,
}: {
  label: string;
  whereUsed?: string;
  value: string;
  originalUrl?: string;
  onChange: (nextUrl: string) => void;
  framing?: V2ImageFraming;
  onFramingChange?: (next: V2ImageFraming) => void;
  recommendedDimensions?: string;
  aspectRatio?: string;
  formats?: string;
  folder?: string;
  accept?: string;
  previewSurface?: 'light' | 'dark' | 'checker';
  api: VisualImageApi;
  flash: (kind: 'ok' | 'err', text: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [cropOpen, setCropOpen] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [mediaItems, setMediaItems] = useState<MediaAssetRecord[]>([]);
  const [mediaQuery, setMediaQuery] = useState('');
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [fileSizeBytes, setFileSizeBytes] = useState<number>(0);
  const [confirmRestore, setConfirmRestore] = useState(false);

  const openLibrary = async () => {
    setPickerOpen(true);
    setMediaLoading(true);
    try {
      const items = await api.listMedia();
      setMediaItems(Array.isArray(items) ? items : []);
    } catch (err) {
      flash('err', (err as Error).message || 'Could not load Media Library.');
    } finally {
      setMediaLoading(false);
    }
  };

  const safeFraming: V2ImageFraming = {
    focalX: framing?.focalX ?? 50,
    focalY: framing?.focalY ?? 50,
    zoom: framing?.zoom ?? 1,
    fit: framing?.fit ?? 'cover',
    overlayColor: framing?.overlayColor ?? '#081B32',
    overlayOpacity: framing?.overlayOpacity ?? 0,
    brightness: framing?.brightness ?? 100,
    mobileUrl: framing?.mobileUrl ?? '',
    altText: framing?.altText ?? '',
    caption: framing?.caption ?? '',
    hidden: Boolean(framing?.hidden || framing?.sourceState === 'hidden'),
    sourceState: framing?.sourceState,
  };

  const isHidden = Boolean(safeFraming.hidden);
  const isCustom = !isHidden && Boolean(value) && (!originalUrl || value !== originalUrl);
  const isOriginal = !isHidden && Boolean(originalUrl) && (!value || value === originalUrl);
  const effectivePreviewUrl = isHidden ? '' : value || originalUrl || '';

  const applyUrlChange = (nextUrl: string) => {
    onChange(nextUrl);
    if (onFramingChange) {
      const nextState: 'original' | 'custom' =
        originalUrl && (!nextUrl || nextUrl === originalUrl) ? 'original' : 'custom';
      onFramingChange({ ...safeFraming, hidden: false, sourceState: nextState });
    }
  };

  const handleToggleHidden = () => {
    if (!onFramingChange) return;
    if (isHidden) {
      const restoredState: 'original' | 'custom' =
        originalUrl && (!value || value === originalUrl) ? 'original' : 'custom';
      onFramingChange({ ...safeFraming, hidden: false, sourceState: restoredState });
      flash('ok', `Shown "${label}" again. Save Draft and Publish to apply live.`);
    } else {
      onFramingChange({ ...safeFraming, hidden: true, sourceState: 'hidden' });
      flash('ok', `Hidden "${label}". Save Draft and Publish to apply live.`);
    }
  };

  const handleRestoreOriginal = () => {
    if (!originalUrl) return;
    onChange(originalUrl);
    if (onFramingChange) {
      onFramingChange({ ...safeFraming, hidden: false, sourceState: 'original' });
    }
    setNaturalSize(null);
    setFileSizeBytes(0);
    setConfirmRestore(false);
    flash('ok', `Restored default template image for "${label}". Save Draft and Publish to apply live.`);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      flash('err', 'Please choose an image smaller than 10 MB.');
      return;
    }
    setUploading(true);
    try {
      const base64Data = await readFileAsBase64(file);
      const uploaded = await api.uploadMedia({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64Data,
        folder,
        altText: safeFraming.altText || label,
      });
      setFileSizeBytes(file.size);
      applyUrlChange(uploaded.url);
      flash('ok', `Uploaded "${uploaded.fileName}". Save Draft and Publish to apply live.`);
    } catch (err) {
      flash('err', (err as Error).message || 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const surfaceCls =
    previewSurface === 'dark'
      ? 'bg-[#081B32]'
      : previewSurface === 'light'
      ? 'bg-[#F5F7FA]'
      : 'bg-[#EEF2F6] dark:bg-[#08192E]';

  const filteredMedia = mediaItems.filter((item) => {
    const q = mediaQuery.trim().toLowerCase();
    if (accept === 'application/pdf') {
      if (!/pdf/i.test(item.mimeType || item.fileName || item.url)) return false;
    } else if (accept.includes('image')) {
      if (item.mimeType && !item.mimeType.startsWith('image/') && !/\.(png|jpe?g|webp|gif|svg|ico)(\?|$)/i.test(item.url)) {
        return false;
      }
    }
    if (!q) return true;
    return `${item.fileName} ${item.altText || ''} ${item.folder || ''}`.toLowerCase().includes(q);
  });

  const imgStyle: React.CSSProperties = {
    objectFit: safeFraming.fit,
    objectPosition: `${safeFraming.focalX}% ${safeFraming.focalY}%`,
    transform: `scale(${safeFraming.zoom})`,
    filter: `brightness(${safeFraming.brightness}%)`,
  };

  return (
    <div className="rounded-xl border border-[#D1D9E0]/80 dark:border-[#1B3657] bg-white dark:bg-[#0A203B] p-3.5 space-y-3">
      <div className="flex flex-col sm:flex-row gap-3.5">
        {/* Thumbnail Preview */}
        <div
          className={`relative w-full sm:w-36 h-24 rounded-lg border border-[#D1D9E0]/80 dark:border-[#1B3657] overflow-hidden shrink-0 flex items-center justify-center ${surfaceCls}`}
        >
          {effectivePreviewUrl ? (
            <>
              <img
                src={effectivePreviewUrl}
                alt={safeFraming.altText || label}
                style={imgStyle}
                onLoad={(e) => {
                  const img = e.currentTarget;
                  if (img.naturalWidth && img.naturalHeight) {
                    setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
                  }
                }}
                className="w-full h-full"
              />
              {Number(safeFraming.overlayOpacity) > 0 && (
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    backgroundColor: safeFraming.overlayColor,
                    opacity: Number(safeFraming.overlayOpacity) / 100,
                  }}
                />
              )}
            </>
          ) : (
            <span className="text-[12px] font-medium text-[#6E7781] dark:text-slate-400 px-2 text-center">
              {isHidden ? 'Hidden on site' : 'No image selected'}
            </span>
          )}
        </div>

        {/* Details & Controls */}
        <div className="flex-1 min-w-0 space-y-1.5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[14px] font-semibold text-[#1F2328] dark:text-white">{label}</h3>
              {(originalUrl || isHidden || isCustom) && (
                <span
                  className={`text-[11px] font-semibold px-1.5 py-0.5 rounded border ${
                    isHidden
                      ? 'text-[#59636E] border-[#D1D9E0] bg-[#F6F8FA] dark:text-slate-300 dark:border-[#1B3657] dark:bg-[#08192E]'
                      : isCustom
                      ? 'text-[#9A4400] border-[#FFB880] bg-[#FFF4EB] dark:text-[#FFB37A] dark:border-[#7A3800] dark:bg-[#2A1506]'
                      : 'text-[#081B32] border-[#C5D2E0] bg-[#F2F6FA] dark:text-slate-200 dark:border-[#1E3B5C] dark:bg-[#102948]'
                  }`}
                >
                  {isHidden ? 'Hidden' : isCustom ? 'Custom Image' : isOriginal ? 'Original Template' : 'Active'}
                </span>
              )}
            </div>
            {whereUsed && <p className={CMS_HELPER_CLS}>{whereUsed}</p>}
          </div>

          <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[12px] text-[#59636E] dark:text-slate-400">
            <span>Recommended: <strong className="font-medium text-[#1F2328] dark:text-slate-200">{recommendedDimensions}</strong> ({aspectRatio})</span>
            <span>Formats: {formats}</span>
            {naturalSize && !isHidden && (
              <span>Actual: {naturalSize.w} × {naturalSize.h} px</span>
            )}
            {fileSizeBytes > 0 && !isHidden && <span>Size: {formatBytes(fileSizeBytes)}</span>}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <input
              ref={inputRef}
              type="file"
              accept={accept}
              onChange={handleFile}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
              className={CMS_BTN_PRIMARY}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{uploading ? 'Uploading...' : effectivePreviewUrl ? 'Replace Image' : 'Upload Image'}</span>
            </button>
            <button
              type="button"
              onClick={openLibrary}
              className={CMS_BTN_SECONDARY}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Media Library</span>
            </button>
            {effectivePreviewUrl && onFramingChange && (
              <button
                type="button"
                onClick={() => setCropOpen(true)}
                className={CMS_BTN_SECONDARY}
              >
                <Crop className="w-3.5 h-3.5" />
                <span>Crop &amp; Reposition</span>
              </button>
            )}
            {onFramingChange && (effectivePreviewUrl || originalUrl || isHidden) && (
              <button
                type="button"
                onClick={handleToggleHidden}
                className={CMS_BTN_SECONDARY}
              >
                {isHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>{isHidden ? 'Unhide' : 'Hide'}</span>
              </button>
            )}
            {originalUrl && (isCustom || isHidden) && !confirmRestore && (
              <button
                type="button"
                onClick={() => setConfirmRestore(true)}
                className={CMS_BTN_SECONDARY}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restore Default</span>
              </button>
            )}
            {originalUrl && (isCustom || isHidden) && confirmRestore && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FFF1E5] dark:bg-[#FF7000]/15 border border-[#FF7000]/40 text-[12px] font-medium text-[#081B32] dark:text-white">
                <span>Restore default?</span>
                <button
                  type="button"
                  onClick={handleRestoreOriginal}
                  className="px-2 py-0.5 rounded bg-[#FF7000] hover:bg-[#DE5800] text-white font-semibold cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRestore(false)}
                  className="px-1.5 py-0.5 rounded text-[#59636E] dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  Cancel
                </button>
              </span>
            )}
            {value && !originalUrl && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setNaturalSize(null);
                  setFileSizeBytes(0);
                }}
                className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-lg text-[13px] font-medium text-[#CF222E] hover:bg-[#FFEBE9]/60 dark:hover:bg-red-950/30 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove</span>
              </button>
            )}
          </div>
          {originalUrl && (isCustom || isHidden) && (
            <div className="flex items-center gap-2 pt-1.5 text-[12px] text-[#59636E] dark:text-slate-400">
              <img
                src={originalUrl}
                alt={`Original template ${label}`}
                className="w-10 h-7 rounded border border-[#D1D9E0] dark:border-[#1B3657] object-cover shrink-0 bg-[#EEF2F6]"
              />
              <span className="truncate">Original template preview ready to restore anytime</span>
            </div>
          )}
        </div>
      </div>

      {/* Alt Text & Caption */}
      {onFramingChange && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label className="block space-y-1">
            <span className="text-[13px] font-medium text-[#1F2328] dark:text-slate-200">Alt Text (accessibility)</span>
            <input
              type="text"
              className={CMS_INPUT_CLS}
              value={safeFraming.altText || ''}
              placeholder={`Describe ${label.toLowerCase()} for readers`}
              onChange={(e) => onFramingChange({ ...safeFraming, altText: e.target.value })}
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[13px] font-medium text-[#1F2328] dark:text-slate-200">Caption (optional)</span>
            <input
              type="text"
              className={CMS_INPUT_CLS}
              value={safeFraming.caption || ''}
              placeholder="Optional caption shown below photo"
              onChange={(e) => onFramingChange({ ...safeFraming, caption: e.target.value })}
            />
          </label>
        </div>
      )}

      {/* Optional Direct URL */}
      <div>
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="inline-flex items-center gap-1 text-[13px] font-medium text-[#59636E] dark:text-slate-400 hover:text-[#1F2328] dark:hover:text-white cursor-pointer"
        >
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showAdvanced ? '' : '-rotate-90'}`} />
          <span>Paste image link (optional)</span>
        </button>
        {showAdvanced && (
          <div className="mt-1.5 space-y-1">
            <input
              type="text"
              className={CMS_INPUT_CLS}
              value={value}
              placeholder="/assets/... or https://..."
              onChange={(e) => applyUrlChange(e.target.value)}
            />
            <p className={CMS_HELPER_CLS}>Optional: paste a file path or link instead of uploading.</p>
          </div>
        )}
      </div>

      {/* Media Library Picker Modal */}
      {pickerOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Choose ${label} from Media Library`}
        >
          <div className="w-full max-w-3xl max-h-[85vh] flex flex-col rounded-xl bg-white dark:bg-[#0A203B] border border-[#D1D9E0] dark:border-[#1B3657] shadow-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E5E9EE] dark:border-[#1B3657] flex items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-[16px] text-[#1F2328] dark:text-white">Choose from Media Library</h3>
                <p className="text-[12px] text-[#59636E] dark:text-slate-400">For: {label}</p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="w-8 h-8 rounded-md hover:bg-[#F6F8FA] dark:hover:bg-[#122D4F] flex items-center justify-center cursor-pointer"
                aria-label="Close Media Library picker"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 border-b border-[#E5E9EE] dark:border-[#1B3657]">
              <input
                type="search"
                className={CMS_INPUT_CLS}
                placeholder="Search by file name, description, or folder..."
                value={mediaQuery}
                onChange={(e) => setMediaQuery(e.target.value)}
              />
            </div>
            <div className="p-4 overflow-y-auto flex-1">
              {mediaLoading ? (
                <p className="text-[14px] text-[#59636E] py-8 text-center">Loading Media Library...</p>
              ) : filteredMedia.length === 0 ? (
                <p className="text-[14px] text-[#59636E] py-8 text-center">
                  No matching assets yet. Close this dialog and click Upload Image to add one.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {filteredMedia.map((item) => {
                    const isImg =
                      (item.mimeType && item.mimeType.startsWith('image/')) ||
                      /\.(png|jpe?g|webp|gif|svg|ico)(\?|$)/i.test(item.url);
                    const selected = value === item.url;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          applyUrlChange(item.url);
                          setFileSizeBytes(item.sizeBytes || 0);
                          setPickerOpen(false);
                          flash('ok', `Selected "${item.fileName}". Save Draft and Publish to apply.`);
                        }}
                        className={`text-left rounded-lg border overflow-hidden transition-colors cursor-pointer ${
                          selected
                            ? 'border-[#FF7000] ring-2 ring-[#FF7000]/25'
                            : 'border-[#D1D9E0] dark:border-[#1B3657] hover:border-[#FF7000]'
                        }`}
                      >
                        <div className="aspect-square bg-[#F6F8FA] dark:bg-[#08192E] flex items-center justify-center overflow-hidden">
                          {isImg ? (
                            <img src={item.url} alt={item.altText || item.fileName} className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-[12px] font-semibold text-[#59636E] uppercase">
                              {(item.fileName.split('.').pop() || 'FILE').slice(0, 5)}
                            </span>
                          )}
                        </div>
                        <div className="p-2">
                          <p className="text-[13px] font-medium text-[#1F2328] dark:text-white truncate">{item.fileName}</p>
                          <p className="text-[12px] text-[#59636E] dark:text-slate-400 truncate">{item.folder || 'library'}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Crop & Reposition Modal */}
      {cropOpen && onFramingChange && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Crop and reposition ${label}`}
        >
          <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-xl bg-white dark:bg-[#0A203B] border border-[#D1D9E0] dark:border-[#1B3657] shadow-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E5E9EE] dark:border-[#1B3657] flex items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-[16px] text-[#1F2328] dark:text-white">Crop &amp; Reposition</h3>
                <p className="text-[12px] text-[#59636E] dark:text-slate-400">{label} · {aspectRatio}</p>
              </div>
              <button
                type="button"
                onClick={() => setCropOpen(false)}
                className="w-8 h-8 rounded-md hover:bg-[#F6F8FA] dark:hover:bg-[#122D4F] flex items-center justify-center cursor-pointer"
                aria-label="Close crop dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-3">
                <div>
                  <div className="flex items-center gap-1.5 text-[12px] font-medium mb-1">
                    <Monitor className="w-3.5 h-3.5 text-[#FF7000]" />
                    <span>Desktop Preview</span>
                  </div>
                  <div className="relative h-40 rounded-lg overflow-hidden border border-[#FF7000]/70 bg-[#081B32]">
                    <img src={effectivePreviewUrl} alt={label} style={imgStyle} className="w-full h-full" />
                    {Number(safeFraming.overlayOpacity) > 0 && (
                      <div
                        className="absolute inset-0 pointer-events-none"
                        style={{ backgroundColor: safeFraming.overlayColor, opacity: Number(safeFraming.overlayOpacity) / 100 }}
                      />
                    )}
                  </div>
                </div>
                <div>
                  <div className="flex items-center gap-1.5 text-[12px] font-medium mb-1">
                    <Smartphone className="w-3.5 h-3.5 text-[#FF7000]" />
                    <span>Mobile Preview</span>
                  </div>
                  <div className="relative w-32 h-44 mx-auto rounded-lg overflow-hidden border border-[#D1D9E0] dark:border-[#1B3657] bg-[#081B32]">
                    <img
                      src={safeFraming.mobileUrl || effectivePreviewUrl}
                      alt={`${label} mobile`}
                      style={imgStyle}
                      className="w-full h-full"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3 text-[13px]">
                <label className="block space-y-1">
                  <span className="font-medium">Horizontal Position ({safeFraming.focalX}%)</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={safeFraming.focalX}
                    onChange={(e) => onFramingChange({ ...safeFraming, focalX: Number(e.target.value) })}
                    className="w-full accent-[#FF7000]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-medium">Vertical Position ({safeFraming.focalY}%)</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={safeFraming.focalY}
                    onChange={(e) => onFramingChange({ ...safeFraming, focalY: Number(e.target.value) })}
                    className="w-full accent-[#FF7000]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-medium">Zoom ({safeFraming.zoom?.toFixed(2)}×)</span>
                  <input
                    type="range"
                    min={1}
                    max={2}
                    step={0.05}
                    value={safeFraming.zoom}
                    onChange={(e) => onFramingChange({ ...safeFraming, zoom: Number(e.target.value) })}
                    className="w-full accent-[#FF7000]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-medium">Image Fit</span>
                  <select
                    className={CMS_INPUT_CLS}
                    value={safeFraming.fit}
                    onChange={(e) => onFramingChange({ ...safeFraming, fit: e.target.value as 'cover' | 'contain' })}
                  >
                    <option value="cover">Cover (fill frame cleanly)</option>
                    <option value="contain">Contain (show entire image)</option>
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-1">
                    <span className="font-medium">Overlay Colour</span>
                    <input
                      type="color"
                      value={safeFraming.overlayColor}
                      onChange={(e) => onFramingChange({ ...safeFraming, overlayColor: e.target.value })}
                      className="w-full h-9 rounded-lg border border-[#D0D5DD] cursor-pointer"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-medium">Overlay ({safeFraming.overlayOpacity}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={85}
                      value={safeFraming.overlayOpacity}
                      onChange={(e) => onFramingChange({ ...safeFraming, overlayOpacity: Number(e.target.value) })}
                      className="w-full accent-[#FF7000] mt-2"
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="font-medium">Brightness ({safeFraming.brightness}%)</span>
                  <input
                    type="range"
                    min={60}
                    max={140}
                    value={safeFraming.brightness}
                    onChange={(e) => onFramingChange({ ...safeFraming, brightness: Number(e.target.value) })}
                    className="w-full accent-[#FF7000]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-medium">Separate Mobile Image (optional URL)</span>
                  <input
                    type="text"
                    className={CMS_INPUT_CLS}
                    value={safeFraming.mobileUrl || ''}
                    placeholder="Optional vertical photo for mobile screens"
                    onChange={(e) => onFramingChange({ ...safeFraming, mobileUrl: e.target.value })}
                  />
                </label>
              </div>
            </div>

            <div className="px-4 py-3 border-t border-[#E5E9EE] dark:border-[#1B3657] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => onFramingChange({ focalX: 50, focalY: 50, zoom: 1, fit: 'cover', overlayColor: '#081B32', overlayOpacity: 0, brightness: 100, mobileUrl: '', altText: safeFraming.altText })}
                className={CMS_BTN_SECONDARY}
              >
                Reset
              </button>
              <button type="button" onClick={() => setCropOpen(false)} className={CMS_BTN_PRIMARY}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
