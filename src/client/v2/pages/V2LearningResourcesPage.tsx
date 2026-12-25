import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Globe,
  GraduationCap,
  HelpCircle,
  Layers,
  List,
  Presentation,
  Award,
  FileCheck,
} from 'lucide-react';
import type { DocumentRecord } from '../../../shared/types';
import { resolveSiteIdentity } from '../../../shared/v2Identity';
import type { V2SiteConfig } from '../../../shared/v2Types';
import { useV2I18n } from '../../i18n/v2I18n';
import { trackPublicPageView } from '../../api';
import { Link } from '../../router';
import { V2BrandLogo } from '../components/V2BrandMark';
import { V2HeroBanner, V2ResilientImg, V2SectionHeading } from '../components/V2EditorialUI';

function fileBadgeMeta(type: string) {
  const t = (type || 'PDF').toUpperCase();
  if (t === 'DOCX' || t === 'DOC') return { bg: 'bg-[#2563EB]', label: 'W', Icon: FileText };
  if (t === 'XLSX' || t === 'XLS') return { bg: 'bg-[#15803D]', label: 'X', Icon: FileSpreadsheet };
  if (t === 'PPTX' || t === 'PPT') return { bg: 'bg-[#EA580C]', label: 'P', Icon: Presentation };
  if (t === 'ZIP') return { bg: 'bg-[#7C3AED]', label: 'ZIP', Icon: Layers };
  return { bg: 'bg-[#DC2626]', label: 'PDF', Icon: FileText };
}

export function V2LearningResourcesPage({
  documents,
  v2Config,
}: {
  documents: DocumentRecord[];
  v2Config: V2SiteConfig;
}) {
  const { locale, t } = useV2I18n();
  const identity = resolveSiteIdentity(v2Config, undefined, locale);
  const [gradeTab, setGradeTab] = useState<'XI' | 'XII'>('XI');
  const [subject, setSubject] = useState<string>('all');
  const [chapter, setChapter] = useState<string>('all');
  const [language, setLanguage] = useState<string>('all');
  const [format, setFormat] = useState<string>('all');
  const [activeUnitIdx, setActiveUnitIdx] = useState<number>(0);

  const publishedDocs = useMemo(
    () => documents.filter((d) => d.status === 'published'),
    [documents]
  );

  const gradeDocs = useMemo(() => {
    const matched = publishedDocs.filter((d) => {
      const hay = `${d.grade || ''} ${d.educationLevel || ''} ${d.title} ${d.category}`.toLowerCase();
      if (gradeTab === 'XI') return hay.includes('11') || hay.includes('xi') || !hay.includes('12') && !hay.includes('xii');
      return hay.includes('12') || hay.includes('xii');
    });
    return matched.length > 0 ? matched : publishedDocs;
  }, [publishedDocs, gradeTab]);

  const subjects = useMemo(() => {
    const set = new Set<string>();
    gradeDocs.forEach((d) => {
      if (d.subject?.trim()) set.add(d.subject.trim());
      else if (d.category?.trim()) set.add(d.category.trim());
    });
    return Array.from(set);
  }, [gradeDocs]);

  const chapters = useMemo(() => {
    const set = new Set<string>();
    gradeDocs
      .filter((d) => subject === 'all' || (d.subject || d.category) === subject)
      .forEach((d) => {
        if (d.unit?.trim()) set.add(d.unit.trim());
        else if (d.chapter?.trim()) set.add(d.chapter.trim());
      });
    return Array.from(set);
  }, [gradeDocs, subject]);

  const filteredDocs = useMemo(() => {
    return gradeDocs.filter((d) => {
      if (subject !== 'all' && (d.subject || d.category) !== subject) return false;
      if (chapter !== 'all' && (d.unit || d.chapter) !== chapter) return false;
      if (language !== 'all' && (d.language || 'English').toLowerCase() !== language.toLowerCase()) return false;
      if (format !== 'all' && d.fileType.toUpperCase() !== format.toUpperCase()) return false;
      return true;
    });
  }, [gradeDocs, subject, chapter, language, format]);

  const selectedDoc = filteredDocs[activeUnitIdx] || filteredDocs[0] || null;
  const activeSubjectLabel = subject === 'all' ? (selectedDoc?.subject || selectedDoc?.category || 'Business Studies') : subject;

  const unitList = useMemo(() => {
    const items = filteredDocs.slice(0, 8);
    if (items.length > 0) return items;
    return [] as DocumentRecord[];
  }, [filteredDocs]);

  const shortcuts = [
    { icon: List, title: locale === 'ne' ? 'पाठ सूची' : 'Chapter List', desc: locale === 'ne' ? 'एकाइभित्रका विषय र उपविषयहरू।' : 'Topics and sub-topics in this unit.', filterType: 'all' },
    { icon: HelpCircle, title: locale === 'ne' ? 'प्रश्न बैंक' : 'Question Bank', desc: locale === 'ne' ? 'अभ्यास प्रश्न र समाधानहरू।' : 'Practice questions with solutions.', filterType: 'PDF' },
    { icon: Award, title: locale === 'ne' ? 'नमुना प्रश्न' : 'Model Questions', desc: locale === 'ne' ? 'परीक्षा शैलीका प्रश्नपत्रहरू।' : 'Exam-style questions with marking scheme.', filterType: 'PDF' },
    { icon: Presentation, title: locale === 'ne' ? 'प्रस्तुतीकरण' : 'Presentations', desc: locale === 'ne' ? 'कक्षाका स्लाइड सामग्रीहरू।' : 'Class slides for teaching and learning.', filterType: 'PPTX' },
    { icon: FileCheck, title: locale === 'ne' ? 'कार्यपत्र' : 'Worksheets', desc: locale === 'ne' ? 'क्रियाकलाप र अभ्यास पानाहरू।' : 'Activity sheets and practice tasks.', filterType: 'XLSX' },
  ];

  const handleOpenResource = (doc: DocumentRecord) => {
    trackPublicPageView({ eventType: 'document_download', path: `/resources`, entityType: 'document', entitySlug: doc.slug });
  };

  return (
    <div className="bg-[#FCFBF9] dark:bg-[#071526]">
      <V2HeroBanner
        image={v2Config.assets.resourcesBanner}
        eyebrow={locale === 'ne' ? 'शैक्षिक सामग्री' : 'LEARNING RESOURCES'}
        title={locale === 'ne' ? 'विद्यालय शिक्षा' : 'School Education'}
        subtitle={
          locale === 'ne'
            ? 'कक्षा ११ र १२ का अध्ययन सामग्री, अभ्यास प्रश्न र सिकाइ उपकरणहरू।'
            : 'Study materials, practice questions and learning tools for Grade XI and Grade XII.'
        }
        ctaLabel={locale === 'ne' ? 'सामग्री अन्वेषण गर्नुहोस्' : 'Explore Resources'}
        onCtaClick={() => {
          document.getElementById('v2-learning-explorer')?.scrollIntoView({ behavior: 'smooth' });
        }}
        heightClass="min-h-[280px] sm:min-h-[340px]"
      />

      <section id="v2-learning-explorer" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
        <div className="space-y-6">
          <V2SectionHeading
            title={t('nav.resources')}
            subtitle={
              locale === 'ne'
                ? 'कक्षा ११ र कक्षा १२ का पाठ्यक्रममा आधारित अध्ययन सामग्री।'
                : 'School curriculum resources for Grade XI and Grade XII.'
            }
          />

          {/* Grade Tabs */}
          <div className="flex items-center gap-0 border-b-2 border-[#FF7000]">
            {(['XI', 'XII'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => {
                  setGradeTab(g);
                  setSubject('all');
                  setChapter('all');
                  setActiveUnitIdx(0);
                }}
                className={`px-7 py-3 text-sm sm:text-base font-v2-serif font-bold rounded-t-xl transition-colors ${
                  gradeTab === g
                    ? 'bg-[#FF7000] text-white'
                    : 'bg-white dark:bg-[#0D223B] text-[#0B1930] dark:text-slate-200 border-t border-x border-[#E5E7EB] dark:border-[#1C3554] hover:text-[#FF7000]'
                }`}
              >
                {locale === 'ne' ? (g === 'XI' ? 'कक्षा ११' : 'कक्षा १२') : `Grade ${g}`}
              </button>
            ))}
          </div>

          {/* 4 Cascading Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="space-y-1.5">
              <span className="text-xs font-semibold text-[#0B1930] dark:text-slate-200">
                {locale === 'ne' ? 'विषय' : 'Subject'}
              </span>
              <div className="relative flex items-center">
                <BookOpen className="w-4 h-4 text-[#64748B] absolute left-3 pointer-events-none" />
                <select
                  value={subject}
                  onChange={(e) => {
                    setSubject(e.target.value);
                    setChapter('all');
                    setActiveUnitIdx(0);
                  }}
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] text-sm text-[#0B1930] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF7000]/40"
                >
                  <option value="all">{locale === 'ne' ? 'सबै विषय' : 'All Subjects'}</option>
                  {subjects.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-semibold text-[#0B1930] dark:text-slate-200">
                {locale === 'ne' ? 'अध्याय / एकाइ' : 'Chapter'}
              </span>
              <div className="relative flex items-center">
                <Layers className="w-4 h-4 text-[#64748B] absolute left-3 pointer-events-none" />
                <select
                  value={chapter}
                  onChange={(e) => {
                    setChapter(e.target.value);
                    setActiveUnitIdx(0);
                  }}
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] text-sm text-[#0B1930] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF7000]/40"
                >
                  <option value="all">{locale === 'ne' ? 'सबै एकाइ' : 'All Units'}</option>
                  {chapters.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-semibold text-[#0B1930] dark:text-slate-200">
                {locale === 'ne' ? 'भाषा' : 'Language'}
              </span>
              <div className="relative flex items-center">
                <Globe className="w-4 h-4 text-[#64748B] absolute left-3 pointer-events-none" />
                <select
                  value={language}
                  onChange={(e) => {
                    setLanguage(e.target.value);
                    setActiveUnitIdx(0);
                  }}
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] text-sm text-[#0B1930] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF7000]/40"
                >
                  <option value="all">{locale === 'ne' ? 'सबै (English & नेपाली)' : 'All (English & नेपाली)'}</option>
                  <option value="English">English</option>
                  <option value="Nepali">नेपाली</option>
                </select>
              </div>
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-semibold text-[#0B1930] dark:text-slate-200">
                {locale === 'ne' ? 'ढाँचा' : 'Format'}
              </span>
              <div className="relative flex items-center">
                <FileText className="w-4 h-4 text-[#64748B] absolute left-3 pointer-events-none" />
                <select
                  value={format}
                  onChange={(e) => {
                    setFormat(e.target.value);
                    setActiveUnitIdx(0);
                  }}
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] text-sm text-[#0B1930] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF7000]/40"
                >
                  <option value="all">{locale === 'ne' ? 'सबै ढाँचा' : 'All Formats'}</option>
                  <option value="PDF">PDF</option>
                  <option value="DOCX">DOCX</option>
                  <option value="PPTX">PPTX</option>
                  <option value="XLSX">XLSX</option>
                  <option value="ZIP">ZIP</option>
                </select>
              </div>
            </label>
          </div>
        </div>

        {/* Dual Book Cover Feature Card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 grid grid-cols-2 gap-4 sm:gap-6">
            {/* English Edition Cover */}
            <div className="relative rounded-2xl overflow-hidden shadow-lg aspect-[3/4] flex flex-col justify-between bg-[#0B2A4F] border border-[#E5E7EB] dark:border-[#1C3554]">
              <V2ResilientImg
                src={v2Config.assets.travelBanner}
                alt="English textbook edition"
                className="absolute inset-0 w-full h-full object-cover opacity-55"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-[#082447]/95 via-[#0B2A4F]/60 to-[#FF7000]/80" aria-hidden="true" />
              <div className="relative z-10 p-4 sm:p-5 text-white">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#FFAD66]">GRADE {gradeTab}</p>
                <h3 className="font-v2-serif font-bold text-xl sm:text-2xl leading-tight mt-1">
                  {activeSubjectLabel}
                </h3>
                <p className="text-[11px] text-slate-200 mt-1">English Edition</p>
              </div>
              <div className="relative z-10 p-4 sm:p-5 bg-white/95 dark:bg-[#081B32]/95 text-[#0B1930] dark:text-white flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold text-[#FF7000] uppercase">{selectedDoc?.unit || `Grade ${gradeTab}`}</p>
                  <p className="font-v2-serif font-bold text-xs sm:text-sm line-clamp-2">
                    {selectedDoc?.title || 'Curriculum Notes & Guides'}
                  </p>
                </div>
                <V2BrandLogo
                  variant="light"
                  sizePx={28}
                  mobileSizePx={24}
                  showName={false}
                  logoUrl={identity.headerLogoLightUrl}
                  mobileLogoUrl={identity.mobileLogoUrl}
                  name={identity.displayPersonalName}
                />
              </div>
            </div>

            {/* Nepali Edition Cover */}
            <div className="relative rounded-2xl overflow-hidden shadow-lg aspect-[3/4] flex flex-col justify-between bg-[#0B2A4F] border border-[#E5E7EB] dark:border-[#1C3554]">
              <V2ResilientImg
                src={v2Config.assets.homepageHero}
                alt="Nepali textbook edition"
                className="absolute inset-0 w-full h-full object-cover opacity-55"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-[#082447]/95 via-[#0B2A4F]/60 to-[#0B1930]/85" aria-hidden="true" />
              <div className="relative z-10 p-4 sm:p-5 text-white">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#FFAD66]">
                  {gradeTab === 'XI' ? 'कक्षा ११' : 'कक्षा १२'}
                </p>
                <h3 className="font-v2-serif font-bold text-xl sm:text-2xl leading-tight mt-1">
                  {activeSubjectLabel === 'Business Studies' ? 'व्यवसाय अध्ययन' : activeSubjectLabel}
                </h3>
                <p className="text-[11px] text-slate-200 mt-1">नेपाली माध्यम संस्करण</p>
              </div>
              <div className="relative z-10 p-4 sm:p-5 bg-white/95 dark:bg-[#081B32]/95 text-[#0B1930] dark:text-white flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold text-[#FF7000]">{gradeTab === 'XI' ? 'पाठ्यसामग्री' : 'अध्ययन सामग्री'}</p>
                  <p className="font-v2-serif font-bold text-xs sm:text-sm line-clamp-2">
                    {selectedDoc?.chapter || selectedDoc?.title || 'इकाईगत नोट्स र अभ्यास'}
                  </p>
                </div>
                <V2BrandLogo
                  variant="light"
                  sizePx={28}
                  mobileSizePx={24}
                  showName={false}
                  logoUrl={identity.headerLogoLightUrl}
                  mobileLogoUrl={identity.mobileLogoUrl}
                  name={identity.displayPersonalName}
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-5">
            <p className="text-xs font-bold tracking-[0.16em] text-[#FF7000] uppercase">
              {activeSubjectLabel} — {locale === 'ne' ? (gradeTab === 'XI' ? 'कक्षा ११' : 'कक्षा १२') : `GRADE ${gradeTab}`}
            </p>
            <div>
              <h2 className="font-v2-serif font-bold text-2xl sm:text-3xl text-[#0B1930] dark:text-white leading-tight">
                {selectedDoc
                  ? selectedDoc.title
                  : locale === 'ne'
                  ? 'अध्ययन सामग्री छान्नुहोस्'
                  : 'Curated Curriculum Materials'}
              </h2>
              <p className="text-sm sm:text-base text-[#374151] dark:text-slate-300 mt-3 leading-relaxed">
                {selectedDoc?.description ||
                  (locale === 'ne'
                    ? 'प्रशासकले यहाँ कक्षा ११ र १२ का आधिकारिक PDF नोट्स, स्लाइड र अभ्यास प्रश्नपत्रहरू प्रकाशित गर्न सक्नुहुन्छ।'
                    : 'Browse structured notes, presentations, model questions and practice sheets published directly from the CMS Document Library.')}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4 py-3 border-y border-[#E5E7EB] dark:border-[#1C3554] text-sm">
              <div className="flex items-center gap-2 text-[#0B1930] dark:text-slate-200">
                <Layers className="w-4 h-4 text-[#FF7000] shrink-0" />
                <span><strong>{locale === 'ne' ? 'विषय:' : 'Subject:'}</strong> {activeSubjectLabel}</span>
              </div>
              <div className="flex items-center gap-2 text-[#0B1930] dark:text-slate-200">
                <GraduationCap className="w-4 h-4 text-[#FF7000] shrink-0" />
                <span><strong>{locale === 'ne' ? 'कक्षा:' : 'Grade:'}</strong> {gradeTab}</span>
              </div>
              <div className="flex items-center gap-2 text-[#0B1930] dark:text-slate-200">
                <BookOpen className="w-4 h-4 text-[#FF7000] shrink-0" />
                <span><strong>{locale === 'ne' ? 'एकाइ:' : 'Unit:'}</strong> {selectedDoc?.unit || selectedDoc?.fileType || 'All'}</span>
              </div>
              <div className="flex items-center gap-2 text-[#0B1930] dark:text-slate-200">
                <Globe className="w-4 h-4 text-[#FF7000] shrink-0" />
                <span><strong>{locale === 'ne' ? 'भाषा:' : 'Language:'}</strong> {selectedDoc?.language || 'English & नेपाली'}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href={selectedDoc ? `/documents/${selectedDoc.slug}` : '/documents'}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#FF7000] hover:bg-[#DE5800] text-white text-sm font-semibold transition-colors"
              >
                <Eye className="w-4 h-4" />
                <span>{locale === 'ne' ? 'अंग्रेजी पुस्तक / नोट्स हेर्नुहोस्' : 'Preview Resource'}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/documents"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] hover:border-[#FF7000] text-[#0B1930] dark:text-white text-sm font-semibold transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>{locale === 'ne' ? 'सबै डाउनलोड हेर्नुहोस्' : 'Open Download Centre'}</span>
              </Link>
            </div>
          </div>
        </div>

        {/* 5 Shortcut Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {shortcuts.map(({ icon: Icon, title, desc, filterType }) => (
            <button
              key={title}
              type="button"
              onClick={() => setFormat(filterType)}
              className="text-left p-4 rounded-xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] hover:border-[#FF7000] shadow-xs transition-all group"
            >
              <div className="flex items-start justify-between gap-2">
                <Icon className="w-6 h-6 text-[#FF7000]" />
                <ArrowRight className="w-4 h-4 text-[#FF7000] opacity-70 group-hover:translate-x-0.5 transition-transform" />
              </div>
              <h3 className="font-v2-serif font-bold text-sm text-[#0B1930] dark:text-white mt-3">{title}</h3>
              <p className="text-xs text-[#64748B] dark:text-slate-400 mt-1 leading-relaxed">{desc}</p>
            </button>
          ))}
        </div>

        {/* 2-Column All Units | Recent Uploads */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-6 space-y-4">
            <V2SectionHeading
              title={locale === 'ne' ? `सबै एकाइ — ${activeSubjectLabel}` : `All units — ${activeSubjectLabel} ${gradeTab}`}
            />
            {unitList.length === 0 ? (
              <div className="p-8 rounded-xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] text-center text-sm text-[#64748B] dark:text-slate-400">
                {locale === 'ne'
                  ? 'अहिले शैक्षिक सामग्रीहरू तयार हुँदैछन्।'
                  : v2Config.emptyStates?.resources || 'Learning resources are being prepared.'}
              </div>
            ) : (
              <div className="space-y-2">
                {unitList.map((doc, idx) => {
                  const selected = idx === activeUnitIdx;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => setActiveUnitIdx(idx)}
                      className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-left transition-colors ${
                        selected
                          ? 'bg-[#FFF1E5] dark:bg-[#FF7000]/15 border-[#FF7000] text-[#0B1930] dark:text-white'
                          : 'bg-white dark:bg-[#0D223B] border-[#E5E7EB] dark:border-[#1C3554] hover:border-[#FF7000]/60 text-[#0B1930] dark:text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`px-2.5 py-1 rounded-md text-xs font-bold shrink-0 ${
                            selected ? 'bg-[#FF7000] text-white' : 'bg-[#F3F4F6] dark:bg-[#1C3554] text-[#0B1930] dark:text-slate-200'
                          }`}
                        >
                          {doc.unit || `Unit ${idx + 1}`}
                        </span>
                        <span className="text-sm font-semibold truncate">{doc.title}</span>
                      </div>
                      <ArrowRight className={`w-4 h-4 shrink-0 ${selected ? 'text-[#FF7000]' : 'text-[#64748B]'}`} />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-6 space-y-4">
            <V2SectionHeading
              title={locale === 'ne' ? 'हालै अपलोड गरिएका' : 'Recent uploads'}
              actionLabel={locale === 'ne' ? 'सबै फाइल' : 'View all'}
              actionHref="/documents"
            />
            {filteredDocs.length === 0 ? (
              <div className="p-8 rounded-xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] text-center text-sm text-[#64748B] dark:text-slate-400">
                {locale === 'ne'
                  ? 'प्रकाशित फाइलहरू यहाँ देखिनेछन्।'
                  : 'Uploaded study notes, slides and worksheets will appear here automatically.'}
              </div>
            ) : (
              <div className="space-y-2">
                {filteredDocs.slice(0, 6).map((doc) => {
                  const badge = fileBadgeMeta(doc.fileType);
                  return (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className={`w-9 h-10 rounded-md ${badge.bg} text-white text-[10px] font-bold flex items-center justify-center shrink-0`}>
                          {badge.label}
                        </span>
                        <div className="min-w-0">
                          <Link
                            href={`/documents/${doc.slug}`}
                            className="block text-sm font-semibold text-[#0B1930] dark:text-white hover:text-[#FF7000] truncate"
                          >
                            {doc.title}
                          </Link>
                          <p className="text-xs text-[#64748B] dark:text-slate-400 truncate">
                            {doc.fileType} · {doc.fileSize} · {doc.grade || doc.category}
                          </p>
                        </div>
                      </div>
                      {doc.allowDownload ? (
                        <a
                          href={`/api/documents/${encodeURIComponent(doc.slug)}/download`}
                          onClick={() => handleOpenResource(doc)}
                          aria-label={`Download ${doc.title}`}
                          className="p-2 rounded-lg border border-[#E5E7EB] dark:border-[#1C3554] hover:border-[#FF7000] hover:text-[#FF7000] text-[#0B1930] dark:text-slate-200 transition-colors shrink-0"
                        >
                          <Download className="w-4 h-4" />
                        </a>
                      ) : (
                        <Link
                          href={`/documents/${doc.slug}`}
                          aria-label={`Preview ${doc.title}`}
                          className="p-2 rounded-lg border border-[#E5E7EB] dark:border-[#1C3554] hover:border-[#FF7000] hover:text-[#FF7000] text-[#0B1930] dark:text-slate-200 transition-colors shrink-0"
                        >
                          <Eye className="w-4 h-4" />
                        </Link>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Valley strip above footer matching reference 10 */}
      <div className="w-full h-24 sm:h-32 overflow-hidden relative">
        <V2ResilientImg
          src={v2Config.about.valleyStripImage || v2Config.assets.valleyFooterStrip || v2Config.assets.travelBanner}
          alt="Himalayan foothills terrace landscape"
          className="w-full h-full object-cover object-bottom"
        />
      </div>
    </div>
  );
}
