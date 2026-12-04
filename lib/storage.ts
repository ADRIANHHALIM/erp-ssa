import { randomBytes } from 'crypto';
import { getWibParts } from './worldTime';
import { promises as fs } from 'fs';
import path from 'path';

export type StorageDriver = 'local' | 's3';

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const SAFE_SEGMENT_RE = /^[a-zA-Z0-9._-]+$/;

export class StorageValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StorageValidationError';
  }
}

export function getStorageDriver(): StorageDriver {
  const raw = (process.env.STORAGE_DRIVER || 'local').trim().toLowerCase();
  return raw === 's3' ? 's3' : 'local';
}

export function getLocalStorageDir(): string {
  const configured = process.env.STORAGE_LOCAL_DIR?.trim() || './storage/uploads';
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), configured);
}

export function isValidStorageSegment(segment: string): boolean {
  if (!segment || segment.includes('\0') || segment === '.' || segment === '..') {
    return false;
  }
  if (segment.includes('/') || segment.includes('\\') || segment.includes('..')) {
    return false;
  }
  return SAFE_SEGMENT_RE.test(segment);
}

export function resolveSafeStoragePath(storageKey: string): string | null {
  if (!storageKey || storageKey.startsWith('/') || storageKey.includes('\0')) {
    return null;
  }
  const segments = storageKey.split('/');
  if (segments.length === 0 || !segments.every(isValidStorageSegment)) {
    return null;
  }

  const baseDir = getLocalStorageDir();
  const resolved = path.resolve(/*turbopackIgnore: true*/ baseDir, ...segments);
  const normalizedBase = baseDir.endsWith(path.sep) ? baseDir : `${baseDir}${path.sep}`;
  if (!resolved.startsWith(normalizedBase)) {
    return null;
  }
  return resolved;
}

export function parseAndValidateImageDataUrl(dataUrl: string): {
  buffer: Buffer;
  ext: 'jpg' | 'png';
  contentType: string;
} {
  const match = /^data:image\/(jpeg|jpg|png);base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUrl.trim());
  if (!match) {
    throw new StorageValidationError(
      'Invalid photoDataUrl format: expected base64-encoded JPEG or PNG data URL.'
    );
  }

  const declaredSubtype = match[1].toLowerCase();
  const base64Body = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(base64Body, 'base64');

  if (buffer.length === 0) {
    throw new StorageValidationError('Image payload is empty.');
  }
  if (buffer.length > MAX_PHOTO_BYTES) {
    throw new StorageValidationError('Image payload exceeds maximum 2 MB limit.');
  }

  const isJpeg =
    buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer.length >= 4 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;

  if (declaredSubtype === 'png') {
    if (!isPng) {
      throw new StorageValidationError('Binary content does not match PNG magic bytes.');
    }
    return { buffer, ext: 'png', contentType: 'image/png' };
  }

  if (!isJpeg) {
    throw new StorageValidationError('Binary content does not match JPEG magic bytes.');
  }
  return { buffer, ext: 'jpg', contentType: 'image/jpeg' };
}

function sanitizePathToken(input: string, fallback: string): string {
  const cleaned = input.replace(/[^a-zA-Z0-9._-]/g, '-').replace(/^\.+/, '');
  return cleaned.length > 0 && isValidStorageSegment(cleaned) ? cleaned : fallback;
}

export async function saveAttendancePhoto(params: {
  projectCode: string;
  employeeNik: string;
  buffer: Buffer;
  ext: 'jpg' | 'png';
}): Promise<{ storageKey: string; photoUrl: string }> {
  const driver = getStorageDriver();
  if (driver === 's3') {
    throw new Error(
      'STORAGE_DRIVER="s3" is configured for MinIO/S3 deployment but no S3 client is attached in this local build.'
    );
  }

  const safeProject = sanitizePathToken(params.projectCode, 'SITE');
  const safeNik = sanitizePathToken(params.employeeNik, 'EMP');
  const yearMonth = getWibParts().period;
  const timestamp = Date.now();
  const randomHex = randomBytes(6).toString('hex');
  const filename = `${timestamp}-${safeNik}-${randomHex}.${params.ext}`;

  const storageKey = `attendance/${safeProject}/${yearMonth}/${filename}`;
  const fullPath = resolveSafeStoragePath(storageKey);
  if (!fullPath) {
    throw new StorageValidationError('Failed to resolve safe storage path.');
  }

  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, params.buffer);

  return {
    storageKey,
    photoUrl: `/api/attendance/photos/${storageKey}`,
  };
}

export async function readStoredPhoto(
  storageKey: string
): Promise<{ buffer: Buffer; contentType: string } | null> {
  const driver = getStorageDriver();
  if (driver === 's3') {
    throw new Error(
      'STORAGE_DRIVER="s3" is configured for MinIO/S3 deployment but no S3 client is attached in this local build.'
    );
  }

  const fullPath = resolveSafeStoragePath(storageKey);
  if (!fullPath) {
    return null;
  }

  try {
    const buffer = await fs.readFile(fullPath);
    const ext = path.extname(fullPath).toLowerCase();
    const contentType = ext === '.png' ? 'image/png' : 'image/jpeg';
    return { buffer, contentType };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}
