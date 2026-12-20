import type { DocumentRecord, EducationalFileItem } from './types';

export interface DocumentMetaPayload {
  educationLevel?: string;
  grade?: string;
  subject?: string;
  unit?: string;
  chapter?: string;
  topic?: string;
  academicYear?: string;
  resourceType?: string;
  language?: string;
  files?: EducationalFileItem[];
}

export function extractDocumentMeta(raw: unknown): DocumentMetaPayload {
  if (!raw) return {};
  try {
    const parsed = typeof raw === 'string' ? (JSON.parse(raw) as Record<string, unknown>) : (raw as Record<string, unknown>);
    if (!parsed || typeof parsed !== 'object') return {};
    const out: DocumentMetaPayload = {};
    if (typeof parsed.educationLevel === 'string' && parsed.educationLevel.trim()) out.educationLevel = parsed.educationLevel.trim();
    if (typeof parsed.grade === 'string' && parsed.grade.trim()) out.grade = parsed.grade.trim();
    if (typeof parsed.subject === 'string' && parsed.subject.trim()) out.subject = parsed.subject.trim();
    if (typeof parsed.unit === 'string' && parsed.unit.trim()) out.unit = parsed.unit.trim();
    if (typeof parsed.chapter === 'string' && parsed.chapter.trim()) out.chapter = parsed.chapter.trim();
    if (typeof parsed.topic === 'string' && parsed.topic.trim()) out.topic = parsed.topic.trim();
    if (typeof parsed.academicYear === 'string' && parsed.academicYear.trim()) out.academicYear = parsed.academicYear.trim();
    if (typeof parsed.resourceType === 'string' && parsed.resourceType.trim()) out.resourceType = parsed.resourceType.trim();
    if (typeof parsed.language === 'string' && parsed.language.trim()) out.language = parsed.language.trim();
    if (Array.isArray(parsed.files)) {
      out.files = parsed.files
        .filter((f): f is EducationalFileItem => Boolean(f && typeof f === 'object' && typeof (f as EducationalFileItem).fileUrl === 'string'))
        .map((f, idx) => ({
          id: String(f.id || `file-${idx + 1}`),
          title: String(f.title || f.fileName || `Attachment ${idx + 1}`),
          fileName: String(f.fileName || `attachment-${idx + 1}`),
          fileType: (f.fileType || 'PDF') as EducationalFileItem['fileType'],
          fileSize: String(f.fileSize || '—'),
          fileUrl: String(f.fileUrl),
          allowPreview: f.allowPreview !== false,
          allowDownload: f.allowDownload !== false,
          visible: f.visible !== false,
          order: typeof f.order === 'number' ? f.order : idx + 1,
          downloads: Number(f.downloads || 0),
        }))
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    }
    return out;
  } catch {
    return {};
  }
}

export function serializeDocumentMeta(doc: Partial<DocumentRecord>): string {
  const payload: DocumentMetaPayload = {};
  if (doc.educationLevel?.trim()) payload.educationLevel = doc.educationLevel.trim();
  if (doc.grade?.trim()) payload.grade = doc.grade.trim();
  if (doc.subject?.trim()) payload.subject = doc.subject.trim();
  if (doc.unit?.trim()) payload.unit = doc.unit.trim();
  if (doc.chapter?.trim()) payload.chapter = doc.chapter.trim();
  if (doc.topic?.trim()) payload.topic = doc.topic.trim();
  if (doc.academicYear?.trim()) payload.academicYear = doc.academicYear.trim();
  if (doc.resourceType?.trim()) payload.resourceType = doc.resourceType.trim();
  if (doc.language?.trim()) payload.language = doc.language.trim();
  if (Array.isArray(doc.files) && doc.files.length > 0) {
    payload.files = doc.files.map((f, idx) => ({
      id: f.id || `file-${idx + 1}`,
      title: f.title || f.fileName,
      fileName: f.fileName,
      fileType: f.fileType,
      fileSize: f.fileSize || '—',
      fileUrl: f.fileUrl,
      allowPreview: f.allowPreview !== false,
      allowDownload: f.allowDownload !== false,
      visible: f.visible !== false,
      order: typeof f.order === 'number' ? f.order : idx + 1,
      downloads: Number(f.downloads || 0),
    }));
  }
  return JSON.stringify(payload);
}

export function normalizeDocumentRecord(doc: DocumentRecord): DocumentRecord {
  const sortedFiles = Array.isArray(doc.files) && doc.files.length > 0
    ? [...doc.files].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    : undefined;
  if (!sortedFiles || sortedFiles.length === 0) {
    return doc;
  }
  const primary = sortedFiles.find((f) => f.visible !== false) || sortedFiles[0];
  return {
    ...doc,
    fileName: doc.fileName || primary.fileName,
    fileType: (doc.fileType || primary.fileType) as DocumentRecord['fileType'],
    fileSize: doc.fileSize || primary.fileSize,
    fileUrl: doc.fileUrl || primary.fileUrl,
    files: sortedFiles,
  };
}

export function getDocumentAttachments(doc: DocumentRecord, includeHidden = false): EducationalFileItem[] {
  if (Array.isArray(doc.files) && doc.files.length > 0) {
    return [...doc.files]
      .filter((f) => includeHidden || f.visible !== false)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }
  if (!doc.fileUrl) return [];
  return [
    {
      id: 'primary',
      title: doc.title || doc.fileName,
      fileName: doc.fileName,
      fileType: doc.fileType,
      fileSize: doc.fileSize,
      fileUrl: doc.fileUrl,
      allowPreview: doc.allowPreview,
      allowDownload: doc.allowDownload,
      visible: true,
      order: 1,
      downloads: doc.downloads,
    },
  ];
}

export function resolveDocumentDownloadTarget(
  doc: DocumentRecord,
  fileId?: string | null
): { fileId: string; fileName: string; fileType: string; fileUrl: string; allowDownload: boolean } | null {
  if (!doc.allowDownload) return null;
  const attachments = getDocumentAttachments(doc, false);
  if (fileId) {
    const matched = attachments.find((f) => f.id === fileId);
    if (!matched || matched.allowDownload === false) return null;
    return {
      fileId: matched.id,
      fileName: matched.fileName,
      fileType: matched.fileType,
      fileUrl: matched.fileUrl,
      allowDownload: true,
    };
  }
  const firstDownloadable = attachments.find((f) => f.allowDownload !== false);
  if (firstDownloadable) {
    return {
      fileId: firstDownloadable.id,
      fileName: firstDownloadable.fileName,
      fileType: firstDownloadable.fileType,
      fileUrl: firstDownloadable.fileUrl,
      allowDownload: true,
    };
  }
  return {
    fileId: 'primary',
    fileName: doc.fileName,
    fileType: doc.fileType,
    fileUrl: doc.fileUrl,
    allowDownload: Boolean(doc.allowDownload),
  };
}

export function documentMatchesSearch(doc: DocumentRecord, rawQuery: string): boolean {
  const q = rawQuery.trim().toLocaleLowerCase();
  if (!q) return true;
  const fileText = (doc.files || []).map((f) => `${f.title} ${f.fileName} ${f.fileType}`).join(' ');
  const haystack = [
    doc.title,
    doc.description,
    doc.category,
    doc.fileType,
    doc.fileName,
    doc.educationLevel,
    doc.grade,
    doc.subject,
    doc.unit,
    doc.chapter,
    doc.topic,
    doc.academicYear,
    doc.resourceType,
    doc.language,
    fileText,
  ]
    .filter(Boolean)
    .join(' ')
    .toLocaleLowerCase();
  return haystack.includes(q);
}
