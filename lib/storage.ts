import { createHash, createHmac, randomBytes } from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { getWibParts } from './worldTime';

export type StorageDriver = 'local' | 's3';

export type StorageCategory =
  | 'vendor-bids'
  | 'documents'
  | 'legal'
  | 'invoices'
  | 'attendance-photos';

export const STORAGE_CATEGORY_PREFIXES: Record<StorageCategory, `${StorageCategory}/`> = {
  'vendor-bids': 'vendor-bids/',
  documents: 'documents/',
  legal: 'legal/',
  invoices: 'invoices/',
  'attendance-photos': 'attendance-photos/',
};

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
  return path.join(/*turbopackIgnore: true*/ process.cwd(), 'storage', 'uploads');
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

export function normalizeStorageKey(storageKey: string): string | null {
  if (!storageKey || storageKey.startsWith('/') || storageKey.includes('\0')) {
    return null;
  }
  const segments = storageKey.split('/');
  if (segments.length === 0 || !segments.every(isValidStorageSegment)) {
    return null;
  }
  return segments.join('/');
}

export function resolveSafeStoragePath(storageKey: string): string | null {
  const normalizedKey = normalizeStorageKey(storageKey);
  if (!normalizedKey) {
    return null;
  }
  const segments = normalizedKey.split('/');
  const baseDir = getLocalStorageDir();
  const resolved = `${baseDir}${path.sep}${segments.join(path.sep)}`;
  const normalizedBase = baseDir.endsWith(path.sep) ? baseDir : `${baseDir}${path.sep}`;
  if (!resolved.startsWith(normalizedBase)) {
    return null;
  }
  return resolved;
}

export function buildCategorizedKey(
  category: StorageCategory,
  ...parts: string[]
): string {
  const safeParts = parts.map((p) => sanitizePathToken(p, 'item'));
  return `${STORAGE_CATEGORY_PREFIXES[category]}${safeParts.join('/')}`;
}

interface S3Config {
  endpoint: string;
  bucket: string;
  accessKey: string;
  secretKey: string;
  region: string;
}

function getS3Config(): S3Config {
  const endpoint = (process.env.S3_ENDPOINT || '').trim().replace(/\/+$/, '');
  const bucket = (process.env.S3_BUCKET || '').trim();
  const accessKey = (process.env.S3_ACCESS_KEY || '').trim();
  const secretKey = (process.env.S3_SECRET_KEY || '').trim();
  const region = (process.env.S3_REGION || 'us-east-1').trim();

  if (!endpoint || !bucket || !accessKey || !secretKey) {
    throw new Error(
      'STORAGE_DRIVER="s3" requires S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY, and S3_SECRET_KEY.'
    );
  }

  return { endpoint, bucket, accessKey, secretKey, region };
}

function sha256Hex(data: Buffer | string): string {
  return createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data).digest();
}

async function s3Request(params: {
  method: 'PUT' | 'GET' | 'DELETE';
  key: string;
  body?: Buffer;
  contentType?: string;
}): Promise<Response> {
  const cfg = getS3Config();
  const encodedKey = params.key
    .split('/')
    .map((s) => encodeURIComponent(s))
    .join('/');
  const targetUrl = new URL(`${cfg.endpoint}/${encodeURIComponent(cfg.bucket)}/${encodedKey}`);

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(params.body ?? '');

  const headers: Record<string, string> = {
    host: targetUrl.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  if (params.contentType) {
    headers['content-type'] = params.contentType;
  }

  const signedHeaderKeys = Object.keys(headers).sort();
  const canonicalHeaders = signedHeaderKeys.map((k) => `${k}:${headers[k]}\n`).join('');
  const signedHeaders = signedHeaderKeys.join(';');

  const canonicalRequest = [
    params.method,
    targetUrl.pathname,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${cfg.region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${cfg.secretKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, cfg.region);
  const kService = hmacSha256(kRegion, 's3');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${cfg.accessKey}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return fetch(targetUrl.toString(), {
    method: params.method,
    headers: {
      ...headers,
      Authorization: authorization,
    },
    body: params.body ? new Uint8Array(params.body) : undefined,
  });
}

export async function putObject(params: {
  key: string;
  body: Buffer;
  contentType: string;
}): Promise<{ key: string; driver: StorageDriver }> {
  const normalizedKey = normalizeStorageKey(params.key);
  if (!normalizedKey) {
    throw new StorageValidationError('Invalid object storage key.');
  }

  const driver = getStorageDriver();
  if (driver === 's3') {
    const res = await s3Request({
      method: 'PUT',
      key: normalizedKey,
      body: params.body,
      contentType: params.contentType,
    });
    if (!res.ok) {
      throw new Error(`S3 putObject failed (${res.status}) for key ${normalizedKey}`);
    }
    return { key: normalizedKey, driver };
  }

  const fullPath = resolveSafeStoragePath(normalizedKey);
  if (!fullPath) {
    throw new StorageValidationError('Failed to resolve safe storage path.');
  }
  await fs.mkdir(fullPath.slice(0, fullPath.lastIndexOf(path.sep)), { recursive: true });
  await fs.writeFile(fullPath, params.body);
  return { key: normalizedKey, driver };
}

export async function getObjectStream(key: string): Promise<{
  stream: ReadableStream<Uint8Array>;
  contentType: string;
} | null> {
  const normalizedKey = normalizeStorageKey(key);
  if (!normalizedKey) {
    return null;
  }

  const driver = getStorageDriver();
  if (driver === 's3') {
    const res = await s3Request({ method: 'GET', key: normalizedKey });
    if (res.status === 404) return null;
    if (!res.ok || !res.body) {
      throw new Error(`S3 getObjectStream failed (${res.status}) for key ${normalizedKey}`);
    }
    return {
      stream: res.body,
      contentType: res.headers.get('content-type') || 'application/octet-stream',
    };
  }

  const fullPath = resolveSafeStoragePath(normalizedKey);
  if (!fullPath) {
    return null;
  }

  try {
    const stat = await fs.stat(fullPath);
    if (!stat.isFile()) return null;
    const nodeStream = (await import('fs')).createReadStream(fullPath);
    const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
    const extensionIndex = normalizedKey.lastIndexOf('.');
    const ext = extensionIndex >= 0 ? normalizedKey.slice(extensionIndex).toLowerCase() : '';
    const contentType =
      ext === '.png'
        ? 'image/png'
        : ext === '.jpg' || ext === '.jpeg'
        ? 'image/jpeg'
        : ext === '.pdf'
        ? 'application/pdf'
        : ext === '.xlsx'
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'application/octet-stream';
    return { stream: webStream, contentType };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

export async function deleteObject(key: string): Promise<boolean> {
  const normalizedKey = normalizeStorageKey(key);
  if (!normalizedKey) {
    return false;
  }

  const driver = getStorageDriver();
  if (driver === 's3') {
    const res = await s3Request({ method: 'DELETE', key: normalizedKey });
    if (res.status === 404) return false;
    if (!res.ok) {
      throw new Error(`S3 deleteObject failed (${res.status}) for key ${normalizedKey}`);
    }
    return true;
  }

  const fullPath = resolveSafeStoragePath(normalizedKey);
  if (!fullPath) {
    return false;
  }

  try {
    await fs.unlink(fullPath);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return false;
    }
    throw error;
  }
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
  const safeProject = sanitizePathToken(params.projectCode, 'SITE');
  const safeNik = sanitizePathToken(params.employeeNik, 'EMP');
  const yearMonth = getWibParts().period;
  const timestamp = Date.now();
  const randomHex = randomBytes(6).toString('hex');
  const filename = `${timestamp}-${safeNik}-${randomHex}.${params.ext}`;

  const storageKey = buildCategorizedKey('attendance-photos', safeProject, yearMonth, filename);
  const contentType = params.ext === 'png' ? 'image/png' : 'image/jpeg';

  await putObject({
    key: storageKey,
    body: params.buffer,
    contentType,
  });

  return {
    storageKey,
    photoUrl: `/api/attendance/photos/${storageKey}`,
  };
}

export async function readStoredPhoto(
  storageKey: string
): Promise<{ buffer: Buffer; contentType: string } | null> {
  const obj = await getObjectStream(storageKey);
  if (!obj) {
    return null;
  }

  const reader = obj.stream.getReader();
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) chunks.push(value);
  }

  return {
    buffer: Buffer.concat(chunks),
    contentType: obj.contentType,
  };
}
