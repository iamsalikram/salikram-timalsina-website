import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  Crop,
  FolderOpen,
  Monitor,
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
        altText: framing?.altText || label,
      });
      setFileSizeBytes(file.size);
      onChange(uploaded.url);
      flash('ok', `Uploaded "${uploaded.fileName}". Save Draft and Publish to apply live.`);
    } catch (err) {
      flash('err', (err as Error).message || 'Upload failed.');
    } finally {
      setUploading(false);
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
    <div className="rounded-2xl border border-[#E4E7EC] dark:border-[#1B3657] bg-white dark:bg-[#0A203B] p-5 space-y-4">
      <div className="flex flex-col sm:flex-row gap-4">
        {/* Thumbnail Preview */}
        <div
          className={`relative w-full sm:w-44 h-32 rounded-xl border border-[#E4E7EC] dark:border-[#1B3657] overflow-hidden shrink-0 flex items-center justify-center ${surfaceCls}`}
        >
          {value ? (
            <>
              <img
                src={value}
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
            <span className="text-[14px] font-medium text-[#667085] dark:text-slate-300 px-3 text-center">
              No image selected
            </span>
          )}
        </div>

        {/* Details & Controls */}
        <div className="flex-1 min-w-0 space-y-2">
          <div>
            <h3 className="text-[16px] font-bold text-[#101828] dark:text-white">{label}</h3>
            {whereUsed && <p className={CMS_HELPER_CLS}>{whereUsed}</p>}
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-[#475467] dark:text-slate-300">
            <span>Recommended: <strong>{recommendedDimensions}</strong> ({aspectRatio})</span>
            <span>Formats: {formats}</span>
            {naturalSize && (
              <span>Actual: {naturalSize.w} × {naturalSize.h} px</span>
            )}
            {fileSizeBytes > 0 && <span>Size: {formatBytes(fileSizeBytes)}</span>}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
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
              <Upload className="w-4 h-4" />
              <span>{uploading ? 'Uploading...' : value ? 'Replace Image' : 'Upload Image'}</span>
            </button>
            <button
              type="button"
              onClick={openLibrary}
              className={CMS_BTN_SECONDARY}
            >
              <FolderOpen className="w-4 h-4" />
              <span>Media Library</span>
            </button>
            {value && onFramingChange && (
              <button
                type="button"
                onClick={() => setCropOpen(true)}
                className={CMS_BTN_SECONDARY}
              >
                <Crop className="w-4 h-4" />
                <span>Crop &amp; Reposition</span>
              </button>
            )}
            {value && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setNaturalSize(null);
                  setFileSizeBytes(0);
                }}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl text-[15px] font-semibold text-[#DC2626] hover:bg-[#FEF2F2] dark:hover:bg-red-950/30 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Remove</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Alt Text (always accessible) */}
      {onFramingChange && (
        <label className="block space-y-1">
          <span className="text-[15px] font-semibold text-[#101828] dark:text-slate-100">Alt Text (accessibility description)</span>
          <input
            type="text"
            className={CMS_INPUT_CLS}
            value={safeFraming.altText || ''}
            placeholder={`Describe ${label.toLowerCase()} for screen readers and search`}
            onChange={(e) => onFramingChange({ ...safeFraming, altText: e.target.value })}
          />
        </label>
      )}

      {/* Optional Direct URL inside Advanced Disclosure */}
      <div>
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#475467] dark:text-slate-300 hover:text-[#101828] dark:hover:text-white cursor-pointer"
        >
          <ChevronDown className={`w-4 h-4 transition-transform ${showAdvanced ? '' : '-rotate-90'}`} />
          <span>Advanced URL setting</span>
        </button>
        {showAdvanced && (
          <div className="mt-2 space-y-1">
            <input
              type="text"
              className={CMS_INPUT_CLS}
              value={value}
              placeholder="/assets/... or https://..."
              onChange={(e) => onChange(e.target.value)}
            />
            <p className={CMS_HELPER_CLS}>Optional: paste a file URL directly instead of uploading.</p>
          </div>
        )}
      </div>

      {/* Media Library Picker Modal */}
      {pickerOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Choose ${label} from Media Library`}
        >
          <div className="w-full max-w-3xl max-h-[85vh] flex flex-col rounded-2xl bg-white dark:bg-[#0A203B] border border-[#E4E7EC] dark:border-[#1B3657] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E4E7EC] dark:border-[#1B3657] flex items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-[18px] text-[#101828] dark:text-white">Choose from Media Library</h3>
                <p className="text-[14px] text-[#475467] dark:text-slate-300">For: {label}</p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="w-11 h-11 rounded-xl hover:bg-[#F5F7FA] dark:hover:bg-[#122D4F] flex items-center justify-center"
                aria-label="Close Media Library picker"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 border-b border-[#E4E7EC] dark:border-[#1B3657]">
              <input
                type="search"
                className={CMS_INPUT_CLS}
                placeholder="Search by file name, description, or folder..."
                value={mediaQuery}
                onChange={(e) => setMediaQuery(e.target.value)}
              />
            </div>
            <div className="p-5 overflow-y-auto flex-1">
              {mediaLoading ? (
                <p className="text-[15px] text-[#475467] py-10 text-center">Loading Media Library...</p>
              ) : filteredMedia.length === 0 ? (
                <p className="text-[15px] text-[#475467] py-10 text-center">
                  No matching assets yet. Close this dialog and click Upload Image to add one.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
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
                          onChange(item.url);
                          setFileSizeBytes(item.sizeBytes || 0);
                          setPickerOpen(false);
                          flash('ok', `Selected "${item.fileName}". Save Draft and Publish to apply.`);
                        }}
                        className={`text-left rounded-xl border overflow-hidden transition-colors cursor-pointer ${
                          selected
                            ? 'border-[#FF7000] ring-2 ring-[#FF7000]/30'
                            : 'border-[#E4E7EC] dark:border-[#1B3657] hover:border-[#FF7000]'
                        }`}
                      >
                        <div className="aspect-square bg-[#F5F7FA] dark:bg-[#08192E] flex items-center justify-center overflow-hidden">
                          {isImg ? (
                            <img src={item.url} alt={item.altText || item.fileName} className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-[14px] font-bold text-[#475467] uppercase">
                              {(item.fileName.split('.').pop() || 'FILE').slice(0, 5)}
                            </span>
                          )}
                        </div>
                        <div className="p-2.5">
                          <p className="text-[14px] font-semibold text-[#101828] dark:text-white truncate">{item.fileName}</p>
                          <p className="text-[14px] text-[#475467] dark:text-slate-300 truncate">{item.folder || 'library'}</p>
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
          className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Crop and reposition ${label}`}
        >
          <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-[#0A203B] border border-[#E4E7EC] dark:border-[#1B3657] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E4E7EC] dark:border-[#1B3657] flex items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-[18px] text-[#101828] dark:text-white">Crop &amp; Reposition</h3>
                <p className="text-[14px] text-[#475467] dark:text-slate-300">{label} · {aspectRatio}</p>
              </div>
              <button
                type="button"
                onClick={() => setCropOpen(false)}
                className="w-11 h-11 rounded-xl hover:bg-[#F5F7FA] dark:hover:bg-[#122D4F] flex items-center justify-center"
                aria-label="Close crop dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div>
                  <div className="flex items-center gap-2 text-[14px] font-semibold mb-1.5">
                    <Monitor className="w-4 h-4 text-[#FF7000]" />
                    <span>Desktop Preview</span>
                  </div>
                  <div className="relative h-44 rounded-xl overflow-hidden border-2 border-[#FF7000]/70 bg-[#081B32]">
                    <img src={value} alt={label} style={imgStyle} className="w-full h-full" />
                    {Number(safeFraming.overlayOpacity) > 0 && (
                      <div
                        className="absolute inset-0 pointer-events-none"
                        style={{ backgroundColor: safeFraming.overlayColor, opacity: Number(safeFraming.overlayOpacity) / 100 }}
                      />
                    )}
                  </div>
                </div>
                <div>
                  <div className="flex items-center gap-2 text-[14px] font-semibold mb-1.5">
                    <Smartphone className="w-4 h-4 text-[#FF7000]" />
                    <span>Mobile Preview</span>
                  </div>
                  <div className="relative w-36 h-48 mx-auto rounded-xl overflow-hidden border-2 border-[#E4E7EC] dark:border-[#1B3657] bg-[#081B32]">
                    <img
                      src={safeFraming.mobileUrl || value}
                      alt={`${label} mobile`}
                      style={imgStyle}
                      className="w-full h-full"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-4 text-[15px]">
                <label className="block space-y-1">
                  <span className="font-semibold">Horizontal Position ({safeFraming.focalX}%)</span>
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
                  <span className="font-semibold">Vertical Position ({safeFraming.focalY}%)</span>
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
                  <span className="font-semibold">Zoom ({safeFraming.zoom?.toFixed(2)}×)</span>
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
                  <span className="font-semibold">Image Fit</span>
                  <select
                    className={CMS_INPUT_CLS}
                    value={safeFraming.fit}
                    onChange={(e) => onFramingChange({ ...safeFraming, fit: e.target.value as 'cover' | 'contain' })}
                  >
                    <option value="cover">Cover (fill frame cleanly)</option>
                    <option value="contain">Contain (show entire image)</option>
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="font-semibold">Overlay Colour</span>
                    <input
                      type="color"
                      value={safeFraming.overlayColor}
                      onChange={(e) => onFramingChange({ ...safeFraming, overlayColor: e.target.value })}
                      className="w-full h-11 rounded-xl border border-[#D0D5DD] cursor-pointer"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold">Overlay ({safeFraming.overlayOpacity}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={85}
                      value={safeFraming.overlayOpacity}
                      onChange={(e) => onFramingChange({ ...safeFraming, overlayOpacity: Number(e.target.value) })}
                      className="w-full accent-[#FF7000] mt-2.5"
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="font-semibold">Brightness ({safeFraming.brightness}%)</span>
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
                  <span className="font-semibold">Separate Mobile Image (optional URL)</span>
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

            <div className="px-6 py-4 border-t border-[#E4E7EC] dark:border-[#1B3657] flex items-center justify-end gap-3">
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
