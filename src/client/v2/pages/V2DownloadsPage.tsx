import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileText,
  FolderArchive,
  Search,
} from 'lucide-react';
import type { DocumentRecord } from '../../../shared/types';
import type { V2SiteConfig } from '../../../shared/v2Types';
import { trackPublicPageView } from '../../api';
import { useV2I18n } from '../../i18n/v2I18n';
import { V2HeroBanner, V2SectionHeading } from '../components/V2EditorialUI';

function fileBadge(fileType: string) {
  const t = (fileType || 'PDF').toUpperCase();
  if (t === 'DOCX' || t === 'DOC') return { bg: 'bg-[#2563EB]', short: 'W' };
  if (t === 'XLSX' || t === 'XLS') return { bg: 'bg-[#15803D]', short: 'X' };
  if (t === 'PPTX' || t === 'PPT') return { bg: 'bg-[#EA580C]', short: 'P' };
  if (t === 'ZIP') return { bg: 'bg-[#7C3AED]', short: 'ZIP' };
  return { bg: 'bg-[#DC2626]', short: 'PDF' };
}

const PAGE_SIZE = 10;

export function V2DownloadsPage({
  documents,
  v2Config,
}: {
  documents: DocumentRecord[];
  v2Config: V2SiteConfig;
}) {
  const { locale } = useV2I18n();
  const [searchInput, setSearchInput] = useState('');
  const [query, setQuery] = useState('');
  const [langFilter, setLangFilter] = useState('all');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'newest' | 'popular' | 'title'>('newest');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string>('');

  const published = useMemo(() => documents.filter((d) => d.status === 'published'), [documents]);

  const subjects = useMemo(() => {
    const s = new Set<string>();
    published.forEach((d) => {
      if (d.subject?.trim()) s.add(d.subject.trim());
      else if (d.category?.trim()) s.add(d.category.trim());
    });
    return Array.from(s);
  }, [published]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = published.filter((d) => {
      if (q) {
        const hay = `${d.title} ${d.description} ${d.category} ${d.subject || ''} ${d.fileName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (langFilter !== 'all' && (d.language || 'English').toLowerCase() !== langFilter.toLowerCase()) return false;
      if (subjectFilter !== 'all' && (d.subject || d.category) !== subjectFilter) return false;
      if (typeFilter !== 'all' && d.fileType.toUpperCase() !== typeFilter.toUpperCase()) return false;
      return true;
    });

    if (sortBy === 'popular') list = [...list].sort((a, b) => (b.downloads || 0) - (a.downloads || 0));
    else if (sortBy === 'title') list = [...list].sort((a, b) => a.title.localeCompare(b.title));
    else list = [...list].sort((a, b) => (b.publishedAt || b.createdAt).localeCompare(a.publishedAt || a.createdAt));
    return list;
  }, [published, query, langFilter, subjectFilter, typeFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const selectedDoc = published.find((d) => d.id === selectedId) || paged[0] || null;

  const popular = useMemo(
    () => [...published].sort((a, b) => (b.downloads || 0) - (a.downloads || 0)).slice(0, 5),
    [published]
  );

  const handleDownloadClick = (doc: DocumentRecord) => {
    trackPublicPageView({ eventType: 'document_download', path: '/documents', entityType: 'document', entitySlug: doc.slug });
  };

  return (
    <div className="bg-[#FCFBF9] dark:bg-[#071526]">
      <V2HeroBanner
        image={v2Config.assets.downloadsBanner}
        eyebrow={locale === 'ne' ? 'डाउनलोड केन्द्र' : 'DOWNLOAD CENTRE'}
        title={locale === 'ne' ? 'डाउनलोड केन्द्र' : 'Download Centre'}
        subtitle={
          locale === 'ne'
            ? 'अध्ययन नोट्स, शैक्षिक सामग्री र उपयोगी फाइलहरू।'
            : 'Study notes, learning resources and useful files.'
        }
        heightClass="min-h-[250px] sm:min-h-[290px]"
      >
        <div className="hidden md:flex items-center gap-3 absolute right-10 top-1/2 -translate-y-1/2 pointer-events-none opacity-95">
          <div className="w-24 h-20 rounded-2xl bg-gradient-to-br from-[#FFB14D] to-[#FF7000] shadow-2xl flex items-center justify-center border border-white/40">
            <FolderArchive className="w-10 h-10 text-[#081B32]" />
          </div>
        </div>
      </V2HeroBanner>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: File Library */}
          <div className="lg:col-span-8 space-y-5">
            <V2SectionHeading
              title={locale === 'ne' ? 'फाइल पुस्तकालय' : 'File Library'}
              subtitle={
                locale === 'ne'
                  ? 'मेरा नोट्स, अध्ययन सामग्री र उपयोगी स्रोतहरूको सङ्ग्रह।'
                  : 'A curated collection of my notes, study materials and resources.'
              }
            />

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setQuery(searchInput);
                setPage(1);
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder={locale === 'ne' ? 'शीर्षक वा विषयबाट फाइल खोज्नुहोस्...' : 'Search files by title, keyword or topic...'}
                  className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] text-sm text-[#0B1930] dark:text-white placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#FF7000]/40"
                />
              </div>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-lg bg-[#FF7000] hover:bg-[#DE5800] text-white text-sm font-semibold transition-colors shrink-0"
              >
                {locale === 'ne' ? 'खोज्नुहोस्' : 'Search'}
              </button>
            </form>

            {/* Filters Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400">{locale === 'ne' ? 'भाषा' : 'Language'}</span>
                <select
                  value={langFilter}
                  onChange={(e) => {
                    setLangFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] text-xs sm:text-sm text-[#0B1930] dark:text-white"
                >
                  <option value="all">{locale === 'ne' ? 'सबै भाषा' : 'All languages'}</option>
                  <option value="English">English</option>
                  <option value="Nepali">नेपाली</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400">{locale === 'ne' ? 'विषय' : 'Subject'}</span>
                <select
                  value={subjectFilter}
                  onChange={(e) => {
                    setSubjectFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] text-xs sm:text-sm text-[#0B1930] dark:text-white"
                >
                  <option value="all">{locale === 'ne' ? 'सबै विषय' : 'All subjects'}</option>
                  {subjects.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400">{locale === 'ne' ? 'प्रकार' : 'Type'}</span>
                <select
                  value={typeFilter}
                  onChange={(e) => {
                    setTypeFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] text-xs sm:text-sm text-[#0B1930] dark:text-white"
                >
                  <option value="all">{locale === 'ne' ? 'सबै प्रकार' : 'All file types'}</option>
                  <option value="PDF">PDF</option>
                  <option value="DOCX">DOCX</option>
                  <option value="XLSX">XLSX</option>
                  <option value="PPTX">PPTX</option>
                  <option value="ZIP">ZIP</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400">{locale === 'ne' ? 'क्रम' : 'Sort by'}</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'newest' | 'popular' | 'title')}
                  className="w-full px-3 py-2 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] text-xs sm:text-sm text-[#0B1930] dark:text-white"
                >
                  <option value="newest">{locale === 'ne' ? 'नयाँ पहिले' : 'Date (newest)'}</option>
                  <option value="popular">{locale === 'ne' ? 'लोकप्रिय' : 'Most downloaded'}</option>
                  <option value="title">{locale === 'ne' ? 'शीर्षक (A–Z)' : 'Title (A–Z)'}</option>
                </select>
              </label>
            </div>

            {/* Table */}
            <div className="bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-[#F8FAFC] dark:bg-[#081B32] border-b border-[#E5E7EB] dark:border-[#1C3554] text-left text-xs font-semibold text-[#0B1930] dark:text-slate-200">
                      <th className="py-3 px-3 w-10">#</th>
                      <th className="py-3 px-3">{locale === 'ne' ? 'फाइल शीर्षक' : 'File title'}</th>
                      <th className="py-3 px-3 hidden sm:table-cell">{locale === 'ne' ? 'आकार' : 'Size'}</th>
                      <th className="py-3 px-3 hidden md:table-cell">{locale === 'ne' ? 'मिति' : 'Date'}</th>
                      <th className="py-3 px-3 hidden sm:table-cell">{locale === 'ne' ? 'डाउनलोड' : 'Downloads'}</th>
                      <th className="py-3 px-3 text-center">{locale === 'ne' ? 'पूर्वावलोकन' : 'Preview'}</th>
                      <th className="py-3 px-3 text-right">{locale === 'ne' ? 'डाउनलोड' : 'Download'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#1C3554]">
                    {paged.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-12 px-4 text-center text-sm text-[#64748B] dark:text-slate-400">
                          {locale === 'ne'
                            ? 'कुनै फाइल भेटिएन। प्रशासक प्यानलबाट कागजात थप्नुहोस्।'
                            : 'No published files match your filter yet.'}
                        </td>
                      </tr>
                    ) : (
                      paged.map((doc, idx) => {
                        const badge = fileBadge(doc.fileType);
                        const isSelected = selectedDoc?.id === doc.id;
                        const rowNum = (currentPage - 1) * PAGE_SIZE + idx + 1;
                        return (
                          <tr
                            key={doc.id}
                            onClick={() => setSelectedId(doc.id)}
                            className={`cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-[#FFF1E5]/70 dark:bg-[#FF7000]/10'
                                : 'hover:bg-[#FCFBF9] dark:hover:bg-white/5'
                            }`}
                          >
                            <td className="py-3 px-3 text-[#64748B] tabular-nums">{rowNum}</td>
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-3">
                                <span className={`w-8 h-9 rounded-md ${badge.bg} text-white text-[9px] font-bold flex items-center justify-center shrink-0`}>
                                  {badge.short}
                                </span>
                                <div className="min-w-0">
                                  <p className="font-semibold text-[#0B1930] dark:text-white line-clamp-1">{doc.title}</p>
                                  <p className="text-xs text-[#64748B] dark:text-slate-400 line-clamp-1">
                                    {doc.grade || doc.category} {doc.subject ? `| ${doc.subject}` : ''}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3 text-xs text-[#374151] dark:text-slate-300 hidden sm:table-cell whitespace-nowrap tabular-nums">
                              {doc.fileSize}
                            </td>
                            <td className="py-3 px-3 text-xs text-[#374151] dark:text-slate-300 hidden md:table-cell whitespace-nowrap">
                              {(() => {
                                const raw = doc.publishedAt || doc.createdAt || '';
                                return /^\d{4}-\d{2}-\d{2}/.test(raw) ? raw.slice(0, 10) : raw;
                              })()}
                            </td>
                            <td className="py-3 px-3 text-xs text-[#374151] dark:text-slate-300 hidden sm:table-cell whitespace-nowrap tabular-nums">
                              <span className="inline-flex items-center gap-1">
                                <Download className="w-3.5 h-3.5 text-[#64748B]" />
                                {(doc.downloads || 0).toLocaleString()}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-center">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedId(doc.id);
                                }}
                                aria-label={`Preview ${doc.title}`}
                                className="inline-flex items-center justify-center px-2.5 py-1.5 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] hover:border-[#FF7000] text-[#0B1930] dark:text-slate-200 transition-colors"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            </td>
                            <td className="py-3 px-3 text-right">
                              {doc.allowDownload ? (
                                <a
                                  href={`/api/documents/${encodeURIComponent(doc.slug)}/download`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDownloadClick(doc);
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#FF7000] text-[#FF7000] hover:bg-[#FF7000] hover:text-white text-xs font-semibold transition-colors whitespace-nowrap"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>{locale === 'ne' ? 'डाउनलोड' : 'Download'}</span>
                                </a>
                              ) : (
                                <span className="text-[11px] text-[#64748B]">View only</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Pagination */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#64748B] dark:text-slate-400">
              <span>
                {filtered.length === 0
                  ? 'Showing 0 files'
                  : `Showing ${(currentPage - 1) * PAGE_SIZE + 1}–${Math.min(currentPage * PAGE_SIZE, filtered.length)} of ${filtered.length} files`}
              </span>
              {totalPages > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    aria-label="Previous page"
                    className="w-8 h-8 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] flex items-center justify-center disabled:opacity-40 hover:border-[#FF7000]"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1)
                    .slice(0, 7)
                    .map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setPage(num)}
                        className={`w-8 h-8 rounded-lg text-xs font-semibold transition-colors ${
                          currentPage === num
                            ? 'bg-[#FF7000] text-white'
                            : 'border border-[#D2D5DA] dark:border-[#1C3554] hover:border-[#FF7000]'
                        }`}
                      >
                        {num}
                      </button>
                    ))}
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    aria-label="Next page"
                    className="w-8 h-8 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] flex items-center justify-center disabled:opacity-40 hover:border-[#FF7000]"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right: Document Preview Panel */}
          <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
            <V2SectionHeading
              title={locale === 'ne' ? 'कागजात पूर्वावलोकन' : 'Document Preview'}
              subtitle={locale === 'ne' ? 'छानिएको फाइलको संक्षिप्त विवरण।' : 'A quick look at the selected file.'}
            />

            {!selectedDoc ? (
              <div className="p-10 rounded-xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] text-center space-y-2">
                <FileText className="w-8 h-8 text-[#FF7000] mx-auto opacity-75" />
                <p className="text-sm text-[#64748B] dark:text-slate-400">
                  {locale === 'ne'
                    ? 'पूर्वावलोकन हेर्न सूचीबाट कुनै फाइल छान्नुहोस्।'
                    : 'Select a file from the library to preview its details.'}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] overflow-hidden shadow-sm">
                  {selectedDoc.allowPreview &&
                  selectedDoc.fileType.toUpperCase() === 'PDF' &&
                  selectedDoc.fileUrl &&
                  /^(\/|https?:\/\/)/i.test(selectedDoc.fileUrl) ? (
                    <iframe
                      src={selectedDoc.fileUrl}
                      title={selectedDoc.title}
                      className="w-full h-[380px] bg-white"
                    />
                  ) : (
                    <div className="p-6 space-y-4 bg-[#FCFBF9] dark:bg-[#0B1E35] min-h-[280px]">
                      <div className="flex items-center justify-between border-b border-[#E5E7EB] dark:border-[#1C3554] pb-3">
                        <span className="text-xs font-bold uppercase tracking-wider text-[#FF7000]">
                          {selectedDoc.subject || selectedDoc.category}
                        </span>
                        <span className="text-xs text-[#64748B]">{selectedDoc.grade || selectedDoc.fileType}</span>
                      </div>
                      <h3 className="font-v2-serif font-bold text-xl text-[#0B1930] dark:text-white leading-snug">
                        {selectedDoc.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-[#374151] dark:text-slate-300 leading-relaxed">
                        {selectedDoc.description || 'Published resource ready for download.'}
                      </p>
                      <div className="pt-3 border-t border-[#E5E7EB] dark:border-[#1C3554] text-xs space-y-1.5 text-[#64748B] dark:text-slate-400">
                        <p><strong className="text-[#0B1930] dark:text-white">File:</strong> {selectedDoc.fileName}</p>
                        <p><strong className="text-[#0B1930] dark:text-white">Format:</strong> {selectedDoc.fileType}</p>
                        <p><strong className="text-[#0B1930] dark:text-white">Size:</strong> {selectedDoc.fileSize}</p>
                        <p><strong className="text-[#0B1930] dark:text-white">Version:</strong> v{selectedDoc.version || '1.0'}</p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554]">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className={`w-9 h-10 rounded-md ${fileBadge(selectedDoc.fileType).bg} text-white text-[10px] font-bold flex items-center justify-center shrink-0`}>
                      {fileBadge(selectedDoc.fileType).short}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0B1930] dark:text-white truncate">{selectedDoc.title}</p>
                      <p className="text-xs text-[#64748B] dark:text-slate-400">
                        v{selectedDoc.version || '1.0'} · {selectedDoc.fileType} · {selectedDoc.fileSize}
                      </p>
                    </div>
                  </div>
                </div>

                {selectedDoc.allowDownload && (
                  <a
                    href={`/api/documents/${encodeURIComponent(selectedDoc.slug)}/download`}
                    onClick={() => handleDownloadClick(selectedDoc)}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#FF7000] hover:bg-[#DE5800] text-white text-sm font-semibold transition-colors shadow-sm"
                  >
                    <Download className="w-4 h-4" />
                    <span>
                      {locale === 'ne'
                        ? `डाउनलोड (${selectedDoc.fileSize})`
                        : `Download ${selectedDoc.fileType} (${selectedDoc.fileSize})`}
                    </span>
                  </a>
                )}
              </div>
            )}
          </aside>
        </div>

        {/* Popular Downloads */}
        {popular.length > 0 && (
          <div className="space-y-5 pt-4 border-t border-[#E5E7EB] dark:border-[#1C3554]">
            <V2SectionHeading
              title={locale === 'ne' ? 'लोकप्रिय डाउनलोडहरू' : 'Popular Downloads'}
              subtitle={locale === 'ne' ? 'सबैभन्दा बढी डाउनलोड गरिएका उपयोगी फाइलहरू।' : 'Most downloaded and useful files.'}
              actionLabel={locale === 'ne' ? 'सबै फाइल हेर्नुहोस्' : 'View all files'}
              actionHref="/documents"
            />
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              {popular.map((doc) => {
                const badge = fileBadge(doc.fileType);
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(doc.id);
                      window.scrollTo({ top: 260, behavior: 'smooth' });
                    }}
                    className="text-center p-5 rounded-xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] hover:border-[#FF7000] transition-colors flex flex-col items-center gap-2.5"
                  >
                    <span className={`w-11 h-12 rounded-lg ${badge.bg} text-white text-xs font-bold flex items-center justify-center`}>
                      {badge.short}
                    </span>
                    <h3 className="font-v2-serif font-bold text-sm text-[#0B1930] dark:text-white line-clamp-2">{doc.title}</h3>
                    <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                      {doc.fileType} · {doc.fileSize}
                    </p>
                    <p className="text-xs text-[#374151] dark:text-slate-300 inline-flex items-center gap-1 tabular-nums">
                      <Download className="w-3.5 h-3.5 text-[#64748B]" />
                      <span>{(doc.downloads || 0).toLocaleString()}</span>
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
