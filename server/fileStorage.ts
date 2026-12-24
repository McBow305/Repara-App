import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import type { SupabaseClient } from '@supabase/supabase-js';

const execFileAsync = promisify(execFile);

export type UploadPurpose =
  | 'avatar'
  | 'gig_image'
  | 'gig_video'
  | 'kyc_id'
  | 'business_doc'
  | 'selfie_video';

export type UploadScope = 'media' | 'kyc';

export interface UploadPolicy {
  scope: UploadScope;
  maxBytes: number;
  allowedMimes: readonly string[];
  allowedExts: readonly string[];
  maxDim?: number;
  resaveImages: boolean;
}

export const UPLOAD_POLICIES: Record<UploadPurpose, UploadPolicy> = {
  avatar: {
    scope: 'media',
    maxBytes: 2 * 1024 * 1024, // 2 MB
    allowedMimes: ['image/jpeg', 'image/png', 'image/webp'],
    allowedExts: ['jpg', 'jpeg', 'png', 'webp'],
    maxDim: 512,
    resaveImages: true,
  },
  gig_image: {
    scope: 'media',
    maxBytes: 5 * 1024 * 1024, // 5 MB
    allowedMimes: ['image/jpeg', 'image/png', 'image/webp'],
    allowedExts: ['jpg', 'jpeg', 'png', 'webp'],
    maxDim: 1280,
    resaveImages: true,
  },
  gig_video: {
    scope: 'media',
    maxBytes: 8 * 1024 * 1024, // 8 MB
    allowedMimes: ['video/mp4', 'video/webm', 'video/quicktime'],
    allowedExts: ['mp4', 'webm', 'mov'],
    resaveImages: false,
  },
  kyc_id: {
    scope: 'kyc',
    maxBytes: 3 * 1024 * 1024, // 3 MB
    allowedMimes: ['image/jpeg', 'image/png', 'image/webp'],
    allowedExts: ['jpg', 'jpeg', 'png', 'webp'],
    maxDim: 1280,
    resaveImages: true,
  },
  business_doc: {
    scope: 'kyc',
    maxBytes: 3 * 1024 * 1024, // 3 MB
    allowedMimes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    allowedExts: ['jpg', 'jpeg', 'png', 'webp', 'pdf'],
    maxDim: 1600,
    resaveImages: true,
  },
  selfie_video: {
    scope: 'kyc',
    maxBytes: 5 * 1024 * 1024, // 5 MB
    allowedMimes: ['video/webm', 'video/mp4', 'video/quicktime'],
    allowedExts: ['webm', 'mp4', 'mov'],
    resaveImages: false,
  },
};

export interface VerifiedFileType {
  mime: string;
  ext: 'jpg' | 'png' | 'webp' | 'pdf' | 'mp4' | 'webm' | 'mov';
  kind: 'image' | 'video' | 'pdf';
}

export interface StoredUploadResult {
  url: string;
  fileName: string;
  scope: UploadScope;
  mimeType: string;
  size: number;
  storage: 'supabase' | 'external_dir';
  resaved: boolean;
}

export const RANDOM_FILE_NAME_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp|pdf|mp4|webm|mov)$/i;

export const LOCAL_FILE_ROUTE_RE =
  /^\/api\/files\/(media|kyc)\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp|pdf|mp4|webm|mov))$/i;

const KNOWN_MP4_BRANDS = new Set([
  'isom',
  'iso2',
  'iso3',
  'iso4',
  'iso5',
  'iso6',
  'mp41',
  'mp42',
  'avc1',
  'M4V ',
  'M4VP',
  'MSNV',
  'dash',
  'cmfc',
  'mp71',
]);

const MIME_ALIASES: Record<string, string> = {
  'image/jpg': 'image/jpeg',
  'image/pjpeg': 'image/jpeg',
  'image/x-png': 'image/png',
  'video/x-m4v': 'video/mp4',
};

const EXT_TO_CANONICAL_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
};

const MIME_TO_EXT: Record<string, VerifiedFileType['ext']> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
};

export function normalizeMime(rawMime?: string): string {
  if (!rawMime || typeof rawMime !== 'string') return '';
  const clean = rawMime.split(';')[0].trim().toLowerCase();
  return MIME_ALIASES[clean] || clean;
}

export function extractSafeExtension(originalName?: string): string {
  if (!originalName || typeof originalName !== 'string') return '';
  const base = path.basename(originalName.replace(/\\/g, '/')).trim();
  const dotIdx = base.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === base.length - 1) return '';
  return base.slice(dotIdx + 1).toLowerCase();
}

export function isValidUploadPurpose(value: unknown): value is UploadPurpose {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(UPLOAD_POLICIES, value);
}

export function isSafeStoredFileRoute(rawUrl: unknown): boolean {
  if (typeof rawUrl !== 'string') return false;
  return LOCAL_FILE_ROUTE_RE.test(rawUrl.trim());
}

export function mimeForStoredFileName(fileName: string): string {
  const ext = extractSafeExtension(fileName);
  return EXT_TO_MIME[ext] || 'application/octet-stream';
}

function isSuspiciousTextHeader(buf: Buffer): boolean {
  const head = buf.subarray(0, Math.min(buf.length, 512)).toString('utf8').trimStart().toLowerCase();
  if (!head) return false;
  return (
    head.startsWith('<!doctype html') ||
    head.startsWith('<html') ||
    head.startsWith('<svg') ||
    head.startsWith('<?xml') ||
    head.startsWith('<script') ||
    head.startsWith('<?php') ||
    head.startsWith('#!')
  );
}

function hasUnsafePdfConstructs(buf: Buffer): boolean {
  // Scan Latin-1 text safely for active scripting or auto-execution triggers inside PDFs
  const text = buf.toString('latin1');
  if (!/%%EOF[\s\x00]*$/.test(text.slice(-1024))) {
    return true;
  }
  const dangerous = /\/(JavaScript|JS|Launch|OpenAction|AA|EmbeddedFile|RichMedia|XFA)\b/;
  return dangerous.test(text);
}

export function detectFileTypeFromBuffer(buf: Buffer): VerifiedFileType | null {
  if (!buf || buf.length < 4) return null;
  if (isSuspiciousTextHeader(buf)) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg', kind: 'image' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: 'png', kind: 'image' };
  }

  // WebP: RIFF....WEBP
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: 'webp', kind: 'image' };
  }

  // PDF: %PDF-
  if (buf.length >= 8 && buf.subarray(0, 5).toString('ascii') === '%PDF-') {
    if (hasUnsafePdfConstructs(buf)) {
      return null;
    }
    return { mime: 'application/pdf', ext: 'pdf', kind: 'pdf' };
  }

  // WebM / EBML: 1A 45 DF A3
  if (
    buf.length >= 16 &&
    buf[0] === 0x1a &&
    buf[1] === 0x45 &&
    buf[2] === 0xdf &&
    buf[3] === 0xa3
  ) {
    const headerAscii = buf.subarray(0, Math.min(buf.length, 64)).toString('latin1').toLowerCase();
    if (headerAscii.includes('webm') || headerAscii.includes('matroska')) {
      return { mime: 'video/webm', ext: 'webm', kind: 'video' };
    }
  }

  // MP4 / QuickTime ISO BMFF: ....ftyp<brand>
  if (buf.length >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('ascii');
    if (brand === 'qt  ') {
      return { mime: 'video/quicktime', ext: 'mov', kind: 'video' };
    }
    if (KNOWN_MP4_BRANDS.has(brand)) {
      return { mime: 'video/mp4', ext: 'mp4', kind: 'video' };
    }
    // Check compatible brands list within first 40 bytes
    const boxSize = Math.min(buf.length, buf.readUInt32BE(0) || 32, 64);
    for (let offset = 16; offset + 4 <= boxSize; offset += 4) {
      const compat = buf.subarray(offset, offset + 4).toString('ascii');
      if (compat === 'qt  ') return { mime: 'video/quicktime', ext: 'mov', kind: 'video' };
      if (KNOWN_MP4_BRANDS.has(compat)) return { mime: 'video/mp4', ext: 'mp4', kind: 'video' };
    }
  }

  return null;
}

export function generateRandomFileName(ext: VerifiedFileType['ext']): string {
  return `${crypto.randomUUID()}.${ext}`;
}

export function parseDataUri(
  dataUri: string
): { mime: string; buffer: Buffer } | { error: string } {
  if (typeof dataUri !== 'string') return { error: 'Invalid upload payload.' };
  const trimmed = dataUri.trim();
  const match = trimmed.match(/^data:([a-z0-9.+-]+\/[a-z0-9.+-]+)(?:;[a-z0-9=+-]+)*;base64,([A-Za-z0-9+/=\r\n]+)$/i);
  if (!match) {
    return { error: 'Invalid base64 upload format.' };
  }
  const mime = normalizeMime(match[1]);
  const cleanB64 = match[2].replace(/\s+/g, '');
  if (!cleanB64) return { error: 'Uploaded file is empty.' };
  const approxBytes = Math.floor((cleanB64.length * 3) / 4);
  // Hard ceiling above all individual policies to prevent excessive allocations before per-purpose check
  if (approxBytes > 9 * 1024 * 1024) {
    return { error: 'Uploaded file exceeds the maximum allowed size.' };
  }
  const buffer = Buffer.from(cleanB64, 'base64');
  if (buffer.length === 0) return { error: 'Uploaded file is empty.' };
  return { mime, buffer };
}

export function validateFileAgainstPolicy(
  buffer: Buffer,
  purpose: UploadPurpose,
  opts: { declaredMime?: string; originalName?: string } = {}
): { ok: true; detected: VerifiedFileType } | { ok: false; error: string } {
  const policy = UPLOAD_POLICIES[purpose];
  if (!buffer || buffer.length === 0) {
    return { ok: false, error: 'Uploaded file is empty.' };
  }
  if (buffer.length > policy.maxBytes) {
    const mb = Math.round((policy.maxBytes / (1024 * 1024)) * 10) / 10;
    return { ok: false, error: `File exceeds the ${mb} MB size limit for this upload.` };
  }

  // Validate declared extension if provided
  const ext = extractSafeExtension(opts.originalName);
  if (ext) {
    if (!policy.allowedExts.includes(ext)) {
      return { ok: false, error: `File extension .${ext} is not allowed here.` };
    }
  }

  // Validate declared MIME if provided
  const declaredMime = normalizeMime(opts.declaredMime);
  if (declaredMime && !policy.allowedMimes.includes(declaredMime)) {
    return { ok: false, error: 'This file type is not allowed.' };
  }

  // Validate real magic bytes / content signature
  const detected = detectFileTypeFromBuffer(buffer);
  if (!detected) {
    return {
      ok: false,
      error: 'Unsupported, corrupted, or unsafe file content detected.',
    };
  }
  if (!policy.allowedMimes.includes(detected.mime)) {
    return {
      ok: false,
      error: 'File content does not match allowed formats for this upload.',
    };
  }

  // Cross-check declared MIME vs detected bytes (allow mp4/quicktime interoperability)
  if (declaredMime && declaredMime !== detected.mime) {
    const bothIsoVideo =
      (declaredMime === 'video/mp4' && detected.mime === 'video/quicktime') ||
      (declaredMime === 'video/quicktime' && detected.mime === 'video/mp4');
    if (!bothIsoVideo) {
      return { ok: false, error: 'File content does not match its declared file type.' };
    }
  }

  // Cross-check extension vs detected bytes
  if (ext) {
    const extMime = EXT_TO_CANONICAL_MIME[ext];
    if (extMime && extMime !== detected.mime) {
      const bothIsoVideo =
        (extMime === 'video/mp4' && detected.mime === 'video/quicktime') ||
        (extMime === 'video/quicktime' && detected.mime === 'video/mp4');
      if (!bothIsoVideo) {
        return { ok: false, error: 'File extension does not match the actual file content.' };
      }
    }
  }

  return { ok: true, detected };
}

// ==========================================
// IMAGE RESAVING (RE-ENCODE + STRIP METADATA)
// ==========================================

function stripJpegMetadataAndTrailing(buf: Buffer): Buffer | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  const out: Buffer[] = [buf.subarray(0, 2)]; // SOI
  let pos = 2;
  while (pos < buf.length - 1) {
    if (buf[pos] !== 0xff) return null;
    while (pos < buf.length && buf[pos] === 0xff) pos++;
    if (pos >= buf.length) break;
    const marker = buf[pos++];
    // Start of Scan: copy compressed entropy-coded data up to EOI (FF D9)
    if (marker === 0xda) {
      if (pos + 2 > buf.length) return null;
      const segLen = buf.readUInt16BE(pos);
      if (pos + segLen > buf.length) return null;
      // Search backwards from end for valid EOI FF D9
      let eoi = -1;
      for (let i = buf.length - 2; i >= pos + segLen; i--) {
        if (buf[i] === 0xff && buf[i + 1] === 0xd9) {
          eoi = i + 2;
          break;
        }
      }
      if (eoi === -1) return null;
      out.push(Buffer.from([0xff, marker]));
      out.push(buf.subarray(pos, eoi));
      return Buffer.concat(out);
    }
    if (marker === 0xd9) {
      out.push(Buffer.from([0xff, 0xd9]));
      return Buffer.concat(out);
    }
    // Standalone markers without length
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      out.push(Buffer.from([0xff, marker]));
      continue;
    }
    if (pos + 2 > buf.length) return null;
    const segLen = buf.readUInt16BE(pos);
    if (segLen < 2 || pos + segLen > buf.length) return null;
    // Strip APP1..APP15 (EXIF/XMP/IPTC/ICC comments) and COM (0xFE); keep APP0 (0xE0)
    const shouldStrip = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!shouldStrip) {
      out.push(Buffer.from([0xff, marker]));
      out.push(buf.subarray(pos, pos + segLen));
    }
    pos += segLen;
  }
  return null;
}

function stripPngMetadataAndTrailing(buf: Buffer): Buffer | null {
  const sig = buf.subarray(0, 8);
  const safeChunks = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'pHYs']);
  const out: Buffer[] = [sig];
  let pos = 8;
  let sawIend = false;
  while (pos + 12 <= buf.length) {
    const length = buf.readUInt32BE(pos);
    const type = buf.subarray(pos + 4, pos + 8).toString('ascii');
    const total = 12 + length;
    if (pos + total > buf.length) return null;
    if (safeChunks.has(type)) {
      out.push(buf.subarray(pos, pos + total));
    }
    pos += total;
    if (type === 'IEND') {
      sawIend = true;
      break;
    }
  }
  return sawIend ? Buffer.concat(out) : null;
}

function stripWebpTrailingAndMetadata(buf: Buffer): Buffer | null {
  if (buf.length < 12) return null;
  if (buf.subarray(0, 4).toString('ascii') !== 'RIFF') return null;
  if (buf.subarray(8, 12).toString('ascii') !== 'WEBP') return null;
  const riffSize = buf.readUInt32LE(4);
  const end = Math.min(buf.length, riffSize + 8);
  const chunks: Buffer[] = [];
  let pos = 12;
  const dropTypes = new Set(['EXIF', 'XMP ', 'ICCP']);
  while (pos + 8 <= end) {
    const type = buf.subarray(pos, pos + 4).toString('ascii');
    const chunkSize = buf.readUInt32LE(pos + 4);
    const padded = chunkSize + (chunkSize % 2);
    const total = 8 + padded;
    if (pos + total > end) break;
    if (!dropTypes.has(type)) {
      chunks.push(buf.subarray(pos, pos + total));
    }
    pos += total;
  }
  if (chunks.length === 0) return null;
  const body = Buffer.concat(chunks);
  const header = Buffer.alloc(12);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(4 + body.length, 4);
  header.write('WEBP', 8, 'ascii');
  return Buffer.concat([header, body]);
}

let cachedConvertAvailable: boolean | null = null;

async function isConvertAvailable(): Promise<boolean> {
  if (cachedConvertAvailable !== null) return cachedConvertAvailable;
  try {
    await execFileAsync('convert', ['-version'], { timeout: 3000 });
    cachedConvertAvailable = true;
  } catch {
    cachedConvertAvailable = false;
  }
  return cachedConvertAvailable;
}

export async function resaveImageBuffer(
  input: Buffer,
  detected: VerifiedFileType,
  maxDim = 1280
): Promise<{ buffer: Buffer; mime: string; ext: VerifiedFileType['ext']; resaved: boolean }> {
  const safeMaxDim = Math.max(128, Math.min(2048, Math.round(maxDim)));

  if (await isConvertAvailable()) {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'repara-img-'));
    try {
      const coderPrefix =
        detected.mime === 'image/png' ? 'PNG' : detected.mime === 'image/webp' ? 'WEBP' : 'JPEG';
      const inPath = path.join(tempDir, `in.${detected.ext}`);
      const outPath = path.join(tempDir, 'out.webp');
      fs.writeFileSync(inPath, input, { mode: 0o600 });

      // Full decode + single-frame select + strip EXIF/comments/profiles + resize + re-encode to WebP
      await execFileAsync(
        'convert',
        [
          '-limit', 'memory', '128MiB',
          '-limit', 'map', '256MiB',
          '-limit', 'disk', '128MiB',
          '-limit', 'width', '8000',
          '-limit', 'height', '8000',
          '-limit', 'area', '64MP',
          '-limit', 'time', '10',
          `${coderPrefix}:${inPath}[0]`,
          '-auto-orient',
          '-strip',
          '-resize', `${safeMaxDim}x${safeMaxDim}>`,
          '-quality', '82',
          `WEBP:${outPath}`,
        ],
        { timeout: 12_000, maxBuffer: 1024 * 1024 }
      );

      if (fs.existsSync(outPath)) {
        const output = fs.readFileSync(outPath);
        const verifiedOut = detectFileTypeFromBuffer(output);
        if (verifiedOut && verifiedOut.kind === 'image' && output.length > 0) {
          return {
            buffer: output,
            mime: verifiedOut.mime,
            ext: verifiedOut.ext,
            resaved: true,
          };
        }
      }
    } finally {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
      } catch {
        // Ignore cleanup failures in temp dir
      }
    }
  }

  // Pure-Node fallback when ImageMagick is unavailable: strip EXIF/metadata & trailing bytes
  let cleaned: Buffer | null = null;
  if (detected.mime === 'image/jpeg') cleaned = stripJpegMetadataAndTrailing(input);
  else if (detected.mime === 'image/png') cleaned = stripPngMetadataAndTrailing(input);
  else if (detected.mime === 'image/webp') cleaned = stripWebpTrailingAndMetadata(input);

  if (!cleaned || !detectFileTypeFromBuffer(cleaned)) {
    throw new Error('Could not safely process and resave the uploaded image.');
  }

  return {
    buffer: cleaned,
    mime: detected.mime,
    ext: detected.ext,
    resaved: true,
  };
}

// ==========================================
// EXTERNAL STORAGE (SUPABASE BUCKETS + OUTSIDE-WEBROOT FALLBACK)
// ==========================================

export function getPublicBucketName(): string {
  return (process.env.SUPABASE_STORAGE_PUBLIC_BUCKET || 'repara-media').trim();
}

export function getPrivateBucketName(): string {
  return (process.env.SUPABASE_STORAGE_PRIVATE_BUCKET || 'repara-kyc').trim();
}

/**
 * Resolves the fallback upload directory and guarantees it is strictly OUTSIDE process.cwd()
 * so uploaded files can never sit inside the app source tree, public/, or dist/.
 */
export function resolveExternalUploadDir(): string {
  const cwdResolved = path.resolve(process.cwd());
  const defaultDir = path.join(os.tmpdir(), 'repara-external-uploads');
  const configured = (process.env.UPLOAD_STORAGE_DIR || '').trim();
  if (!configured) return defaultDir;

  const candidate = path.resolve(configured);
  if (candidate === cwdResolved || candidate.startsWith(cwdResolved + path.sep)) {
    console.warn(
      '[FileStorage] UPLOAD_STORAGE_DIR must be outside the app directory; falling back to system temp storage.'
    );
    return defaultDir;
  }
  return candidate;
}

const EXTERNAL_ROOT = resolveExternalUploadDir();
const OWNERS_INDEX_FILE = path.join(EXTERNAL_ROOT, '.owners.json');

function ensureExternalScopeDir(scope: UploadScope): string {
  const dir = path.join(EXTERNAL_ROOT, scope);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  return dir;
}

function readOwnersIndex(): Record<string, { ownerId: string; storage: 'supabase' | 'external_dir'; mime: string; createdAt: string }> {
  try {
    if (!fs.existsSync(OWNERS_INDEX_FILE)) return {};
    const raw = fs.readFileSync(OWNERS_INDEX_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeOwnersIndex(
  index: Record<string, { ownerId: string; storage: 'supabase' | 'external_dir'; mime: string; createdAt: string }>
): void {
  ensureExternalScopeDir('kyc');
  const tmpFile = `${OWNERS_INDEX_FILE}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(index), { mode: 0o600 });
  fs.renameSync(tmpFile, OWNERS_INDEX_FILE);
}

export function getKycFileMeta(
  fileName: string
): { ownerId: string; storage: 'supabase' | 'external_dir'; mime: string } | null {
  if (!RANDOM_FILE_NAME_RE.test(fileName)) return null;
  const idx = readOwnersIndex();
  const entry = idx[fileName];
  if (!entry) return null;
  return { ownerId: entry.ownerId, storage: entry.storage, mime: entry.mime };
}

let bucketsEnsured = false;

async function ensureSupabaseBuckets(supabase: SupabaseClient): Promise<void> {
  if (bucketsEnsured) return;
  try {
    const publicBucket = getPublicBucketName();
    const privateBucket = getPrivateBucketName();
    const { data: existing } = await supabase.storage.listBuckets();
    const names = new Set((existing || []).map((b) => b.name));

    if (!names.has(publicBucket)) {
      await supabase.storage.createBucket(publicBucket, {
        public: true,
        fileSizeLimit: 8 * 1024 * 1024,
        allowedMimeTypes: [
          'image/jpeg',
          'image/png',
          'image/webp',
          'video/mp4',
          'video/webm',
          'video/quicktime',
        ],
      });
    }
    if (!names.has(privateBucket)) {
      await supabase.storage.createBucket(privateBucket, {
        public: false,
        fileSizeLimit: 5 * 1024 * 1024,
        allowedMimeTypes: [
          'image/jpeg',
          'image/png',
          'image/webp',
          'application/pdf',
          'video/mp4',
          'video/webm',
          'video/quicktime',
        ],
      });
    }
    bucketsEnsured = true;
  } catch (err) {
    console.warn(
      '[FileStorage] Supabase bucket check notice:',
      err instanceof Error ? err.message : 'Bucket initialization warning'
    );
  }
}

export function resolveSafeExternalFilePath(scope: UploadScope, fileName: string): string | null {
  if (scope !== 'media' && scope !== 'kyc') return null;
  if (!RANDOM_FILE_NAME_RE.test(fileName)) return null;
  const baseDir = path.resolve(EXTERNAL_ROOT, scope);
  const resolved = path.resolve(baseDir, fileName);
  if (!resolved.startsWith(baseDir + path.sep)) return null;
  return resolved;
}

export async function processAndStoreUpload(params: {
  buffer: Buffer;
  purpose: UploadPurpose;
  ownerId: string;
  declaredMime?: string;
  originalName?: string;
  supabase?: SupabaseClient | null;
}): Promise<StoredUploadResult> {
  const { buffer, purpose, ownerId, declaredMime, originalName, supabase } = params;
  const policy = UPLOAD_POLICIES[purpose];

  // 1. Validate extension, MIME, size limit, and real magic bytes
  const validation = validateFileAgainstPolicy(buffer, purpose, { declaredMime, originalName });
  if (validation.ok === false) {
    const err: any = new Error(validation.error);
    err.status = 400;
    throw err;
  }

  let finalBuffer = buffer;
  let finalMime = validation.detected.mime;
  let finalExt = validation.detected.ext;
  let resaved = false;

  // 2. Resave every image (decode + strip EXIF/metadata + resize + re-encode)
  if (validation.detected.kind === 'image' && policy.resaveImages) {
    const resavedImg = await resaveImageBuffer(buffer, validation.detected, policy.maxDim || 1280);
    finalBuffer = resavedImg.buffer;
    finalMime = resavedImg.mime;
    finalExt = resavedImg.ext;
    resaved = resavedImg.resaved;
  } else {
    // Normalize extension from verified MIME
    finalExt = MIME_TO_EXT[finalMime] || validation.detected.ext;
  }

  // Re-check final byte size limit
  if (finalBuffer.length > policy.maxBytes) {
    const err: any = new Error('Processed file exceeds the maximum allowed size.');
    err.status = 400;
    throw err;
  }

  // 3. Rename to cryptographically random UUID filename (never keep client filename)
  const fileName = generateRandomFileName(finalExt);
  const objectKey = policy.scope === 'kyc' ? `${ownerId}/${fileName}` : `${purpose}/${fileName}`;

  // 4. Store OUTSIDE the app server in Supabase Storage when configured
  if (supabase) {
    try {
      await ensureSupabaseBuckets(supabase);
      const bucketName = policy.scope === 'kyc' ? getPrivateBucketName() : getPublicBucketName();
      const { error: uploadErr } = await supabase.storage
        .from(bucketName)
        .upload(objectKey, finalBuffer, {
          contentType: finalMime,
          cacheControl: policy.scope === 'kyc' ? '0' : '31536000',
          upsert: false,
        });

      if (!uploadErr) {
        if (policy.scope === 'media') {
          const { data: pub } = supabase.storage.from(bucketName).getPublicUrl(objectKey);
          return {
            url: pub.publicUrl,
            fileName,
            scope: 'media',
            mimeType: finalMime,
            size: finalBuffer.length,
            storage: 'supabase',
            resaved,
          };
        }

        // Private KYC file: always serve through authenticated /api/files/kyc/:fileName route
        // which validates owner/admin session and redirects to a short-lived signed URL.
        const idx = readOwnersIndex();
        idx[fileName] = {
          ownerId,
          storage: 'supabase',
          mime: finalMime,
          createdAt: new Date().toISOString(),
        };
        writeOwnersIndex(idx);

        return {
          url: `/api/files/kyc/${fileName}`,
          fileName,
          scope: 'kyc',
          mimeType: finalMime,
          size: finalBuffer.length,
          storage: 'supabase',
          resaved,
        };
      }
      console.warn('[FileStorage] Supabase upload warning, using external temp storage:', uploadErr.message);
    } catch (err) {
      console.warn(
        '[FileStorage] Supabase upload error, using external temp storage:',
        err instanceof Error ? err.message : 'Storage error'
      );
    }
  }

  // 5. Fallback when Supabase env vars are not configured:
  //    Store OUTSIDE the app/server web root in os.tmpdir()/repara-external-uploads
  ensureExternalScopeDir(policy.scope);
  const targetPath = resolveSafeExternalFilePath(policy.scope, fileName);
  if (!targetPath) {
    throw new Error('Failed to resolve safe storage location.');
  }
  fs.writeFileSync(targetPath, finalBuffer, { mode: 0o600 });

  if (policy.scope === 'kyc') {
    const idx = readOwnersIndex();
    idx[fileName] = {
      ownerId,
      storage: 'external_dir',
      mime: finalMime,
      createdAt: new Date().toISOString(),
    };
    writeOwnersIndex(idx);
  }

  return {
    url: `/api/files/${policy.scope}/${fileName}`,
    fileName,
    scope: policy.scope,
    mimeType: finalMime,
    size: finalBuffer.length,
    storage: 'external_dir',
    resaved,
  };
}

export async function processDataUriAndStore(params: {
  dataUri: string;
  purpose: UploadPurpose;
  ownerId: string;
  originalName?: string;
  supabase?: SupabaseClient | null;
}): Promise<StoredUploadResult> {
  const parsed = parseDataUri(params.dataUri);
  if ('error' in parsed) {
    const err: any = new Error(parsed.error);
    err.status = 400;
    throw err;
  }
  return processAndStoreUpload({
    buffer: parsed.buffer,
    purpose: params.purpose,
    ownerId: params.ownerId,
    declaredMime: parsed.mime,
    originalName: params.originalName,
    supabase: params.supabase,
  });
}

export async function getSignedSupabaseKycUrl(
  supabase: SupabaseClient,
  ownerId: string,
  fileName: string,
  expiresInSeconds = 120
): Promise<string | null> {
  if (!RANDOM_FILE_NAME_RE.test(fileName)) return null;
  const { data, error } = await supabase.storage
    .from(getPrivateBucketName())
    .createSignedUrl(`${ownerId}/${fileName}`, expiresInSeconds);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

export async function deleteStoredFileByUrl(
  rawUrl: string | undefined | null,
  ownerId: string,
  supabase?: SupabaseClient | null
): Promise<void> {
  if (!rawUrl || typeof rawUrl !== 'string') return;
  const trimmed = rawUrl.trim();
  const match = trimmed.match(LOCAL_FILE_ROUTE_RE);
  if (!match) return;

  const scope = match[1] as UploadScope;
  const fileName = match[2];

  // Delete from external temp folder if present
  const localPath = resolveSafeExternalFilePath(scope, fileName);
  if (localPath && fs.existsSync(localPath)) {
    try {
      fs.unlinkSync(localPath);
    } catch {
      // ignore unlink error
    }
  }

  // Delete from Supabase Storage if configured
  if (supabase && scope === 'kyc') {
    try {
      await supabase.storage.from(getPrivateBucketName()).remove([`${ownerId}/${fileName}`]);
    } catch {
      // ignore storage cleanup error
    }
  }

  if (scope === 'kyc') {
    try {
      const idx = readOwnersIndex();
      if (idx[fileName]) {
        delete idx[fileName];
        writeOwnersIndex(idx);
      }
    } catch {
      // ignore index cleanup error
    }
  }
}
