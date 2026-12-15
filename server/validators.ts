import path from 'node:path';

export type AllowedFileFormat = 'PDF' | 'DOCX' | 'XLSX' | 'JPG';

export interface ValidatedFileInfo {
  format: AllowedFileFormat;
  mimeType: string;
  safeFilename: string;
}

const BUCKET_NAME_REGEX = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;
const INVALID_SEGMENT_CHARS = /[<>:"/\\|?*\x00-\x1F]/;

export function isValidBucketName(name: string): boolean {
  return typeof name === 'string' && BUCKET_NAME_REGEX.test(name);
}

export function sanitizeFolderName(rawName: string): string | null {
  if (typeof rawName !== 'string') return null;
  const trimmed = rawName.trim();
  if (!trimmed || trimmed === '.' || trimmed === '..') return null;
  if (trimmed.length > 100) return null;
  if (INVALID_SEGMENT_CHARS.test(trimmed)) return null;
  return trimmed;
}

export function normalizeFolderPath(rawPath: unknown): string | null {
  if (rawPath === undefined || rawPath === null || rawPath === '') {
    return '';
  }
  if (typeof rawPath !== 'string') return null;

  const trimmed = rawPath.trim().replace(/^\/+|\/+$/g, '');
  if (!trimmed) return '';

  const segments = trimmed.split('/');
  const cleanSegments: string[] = [];

  for (const segment of segments) {
    const clean = sanitizeFolderName(segment);
    if (!clean) return null;
    cleanSegments.push(clean);
  }

  return cleanSegments.join('/');
}

export function sanitizeFilename(rawName: string): string {
  const base = path.basename(rawName || 'dokumen').trim();
  const cleaned = base.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').replace(/\s+/g, ' ');
  return cleaned.slice(0, 180) || 'dokumen';
}

export function escapeContentDispositionFilename(filename: string): string {
  return filename.replace(/["\\\r\n]/g, '_');
}

export function escapeSqlLike(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function hasMagicBytes(buffer: Buffer, format: AllowedFileFormat): boolean {
  if (buffer.length < 4) return false;
  if (format === 'PDF') {
    return buffer.subarray(0, 4).toString('ascii') === '%PDF';
  }
  if (format === 'JPG') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (format === 'DOCX' || format === 'XLSX') {
    // ZIP container signature (PK\x03\x04) used by OOXML formats
    return buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
  }
  return false;
}

export function validateUploadedFile(
  originalName: string,
  declaredMime: string,
  buffer: Buffer
): ValidatedFileInfo | null {
  const safeFilename = sanitizeFilename(originalName);
  const ext = path.extname(safeFilename).toLowerCase();

  let format: AllowedFileFormat | null = null;
  let canonicalMime = '';

  if (ext === '.pdf') {
    format = 'PDF';
    canonicalMime = 'application/pdf';
  } else if (ext === '.docx') {
    format = 'DOCX';
    canonicalMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  } else if (ext === '.xlsx') {
    format = 'XLSX';
    canonicalMime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  } else if (ext === '.jpg' || ext === '.jpeg') {
    format = 'JPG';
    canonicalMime = 'image/jpeg';
  }

  if (!format) return null;

  const allowedMimesByFormat: Record<AllowedFileFormat, string[]> = {
    PDF: ['application/pdf', 'application/x-pdf', 'application/octet-stream'],
    DOCX: [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/zip',
      'application/octet-stream',
    ],
    XLSX: [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'application/zip',
      'application/octet-stream',
    ],
    JPG: ['image/jpeg', 'image/pjpeg', 'image/jpg', 'application/octet-stream'],
  };

  if (declaredMime && !allowedMimesByFormat[format].includes(declaredMime.toLowerCase())) {
    return null;
  }

  if (!hasMagicBytes(buffer, format)) {
    return null;
  }

  return {
    format,
    mimeType: canonicalMime,
    safeFilename,
  };
}
