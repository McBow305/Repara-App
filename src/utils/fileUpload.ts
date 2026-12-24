import { getCsrfHeaders } from '../services/backend';

export type ClientUploadPurpose =
  | 'avatar'
  | 'gig_image'
  | 'gig_video'
  | 'kyc_id'
  | 'business_doc'
  | 'selfie_video';

interface ClientUploadPolicy {
  maxBytes: number;
  maxMbLabel: string;
  allowedMimes: readonly string[];
  allowedExts: readonly string[];
  acceptAttr: string;
  maxDim?: number;
}

export const CLIENT_UPLOAD_POLICIES: Record<ClientUploadPurpose, ClientUploadPolicy> = {
  avatar: {
    maxBytes: 2 * 1024 * 1024,
    maxMbLabel: '2MB',
    allowedMimes: ['image/jpeg', 'image/png', 'image/webp'],
    allowedExts: ['jpg', 'jpeg', 'png', 'webp'],
    acceptAttr: '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp',
    maxDim: 512,
  },
  gig_image: {
    maxBytes: 5 * 1024 * 1024,
    maxMbLabel: '5MB',
    allowedMimes: ['image/jpeg', 'image/png', 'image/webp'],
    allowedExts: ['jpg', 'jpeg', 'png', 'webp'],
    acceptAttr: '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp',
    maxDim: 1280,
  },
  gig_video: {
    maxBytes: 8 * 1024 * 1024,
    maxMbLabel: '8MB',
    allowedMimes: ['video/mp4', 'video/webm', 'video/quicktime'],
    allowedExts: ['mp4', 'webm', 'mov'],
    acceptAttr: '.mp4,.webm,.mov,video/mp4,video/webm,video/quicktime',
  },
  kyc_id: {
    maxBytes: 3 * 1024 * 1024,
    maxMbLabel: '3MB',
    allowedMimes: ['image/jpeg', 'image/png', 'image/webp'],
    allowedExts: ['jpg', 'jpeg', 'png', 'webp'],
    acceptAttr: '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp',
    maxDim: 1280,
  },
  business_doc: {
    maxBytes: 3 * 1024 * 1024,
    maxMbLabel: '3MB',
    allowedMimes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    allowedExts: ['jpg', 'jpeg', 'png', 'webp', 'pdf'],
    acceptAttr: '.jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf',
    maxDim: 1600,
  },
  selfie_video: {
    maxBytes: 5 * 1024 * 1024,
    maxMbLabel: '5MB',
    allowedMimes: ['video/webm', 'video/mp4', 'video/quicktime'],
    allowedExts: ['webm', 'mp4', 'mov'],
    acceptAttr: '.webm,.mp4,.mov,video/webm,video/mp4,video/quicktime',
  },
};

export const GIG_MEDIA_ACCEPT =
  '.jpg,.jpeg,.png,.webp,.mp4,.webm,.mov,image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime';

const MIME_ALIASES: Record<string, string> = {
  'image/jpg': 'image/jpeg',
  'image/pjpeg': 'image/jpeg',
  'image/x-png': 'image/png',
  'video/x-m4v': 'video/mp4',
};

const KNOWN_MP4_BRANDS = new Set([
  'isom', 'iso2', 'iso3', 'iso4', 'iso5', 'iso6',
  'mp41', 'mp42', 'avc1', 'M4V ', 'M4VP', 'MSNV', 'dash', 'cmfc', 'mp71',
]);

function normalizeMime(raw?: string): string {
  if (!raw) return '';
  const clean = raw.split(';')[0].trim().toLowerCase();
  return MIME_ALIASES[clean] || clean;
}

function getExtension(name: string): string {
  const dot = name.lastIndexOf('.');
  if (dot <= 0 || dot === name.length - 1) return '';
  return name.slice(dot + 1).toLowerCase();
}

function bytesToAscii(bytes: Uint8Array, start: number, end: number): string {
  let out = '';
  for (let i = start; i < Math.min(end, bytes.length); i++) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

function detectMimeFromHeader(bytes: Uint8Array): string | null {
  if (bytes.length < 4) return null;

  // Reject HTML / SVG / XML / script headers immediately
  const prefix = bytesToAscii(bytes, 0, 64).trimStart().toLowerCase();
  if (
    prefix.startsWith('<!doctype html') ||
    prefix.startsWith('<html') ||
    prefix.startsWith('<svg') ||
    prefix.startsWith('<?xml') ||
    prefix.startsWith('<script') ||
    prefix.startsWith('<?php')
  ) {
    return null;
  }

  // JPEG
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  // PNG
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WebP
  if (
    bytes.length >= 12 &&
    bytesToAscii(bytes, 0, 4) === 'RIFF' &&
    bytesToAscii(bytes, 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  // PDF
  if (bytes.length >= 5 && bytesToAscii(bytes, 0, 5) === '%PDF-') {
    return 'application/pdf';
  }
  // WebM / EBML
  if (
    bytes.length >= 16 &&
    bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3
  ) {
    const head = bytesToAscii(bytes, 0, 64).toLowerCase();
    if (head.includes('webm') || head.includes('matroska')) return 'video/webm';
  }
  // MP4 / QuickTime
  if (bytes.length >= 12 && bytesToAscii(bytes, 4, 8) === 'ftyp') {
    const brand = bytesToAscii(bytes, 8, 12);
    if (brand === 'qt  ') return 'video/quicktime';
    if (KNOWN_MP4_BRANDS.has(brand)) return 'video/mp4';
    for (let offset = 16; offset + 4 <= Math.min(bytes.length, 64); offset += 4) {
      const compat = bytesToAscii(bytes, offset, offset + 4);
      if (compat === 'qt  ') return 'video/quicktime';
      if (KNOWN_MP4_BRANDS.has(compat)) return 'video/mp4';
    }
  }
  return null;
}

export async function validateClientFile(
  file: Blob,
  purpose: ClientUploadPurpose,
  opts: { fileName?: string; locale?: 'en' | 'fr' } = {}
): Promise<{ ok: true; detectedMime: string } | { ok: false; error: string }> {
  const policy = CLIENT_UPLOAD_POLICIES[purpose];
  const locale = opts.locale || 'en';
  const fileName = opts.fileName || (file instanceof File ? file.name : '');

  if (file.size === 0) {
    return {
      ok: false,
      error: locale === 'en' ? 'Selected file is empty.' : 'Le fichier sélectionné est vide.',
    };
  }
  if (file.size > policy.maxBytes) {
    return {
      ok: false,
      error:
        locale === 'en'
          ? `File is too large (max ${policy.maxMbLabel}).`
          : `Fichier trop volumineux (max ${policy.maxMbLabel}).`,
    };
  }

  if (fileName) {
    const ext = getExtension(fileName);
    if (!ext || !policy.allowedExts.includes(ext)) {
      return {
        ok: false,
        error:
          locale === 'en'
            ? `Unsupported file type. Allowed: ${policy.allowedExts.map((e) => '.' + e.toUpperCase()).join(', ')}`
            : `Format non autorisé. Autorisés : ${policy.allowedExts.map((e) => '.' + e.toUpperCase()).join(', ')}`,
      };
    }
  }

  const declaredMime = normalizeMime(file.type);
  if (declaredMime && !policy.allowedMimes.includes(declaredMime)) {
    return {
      ok: false,
      error:
        locale === 'en'
          ? `Unsupported file type. Allowed: ${policy.allowedExts.map((e) => '.' + e.toUpperCase()).join(', ')}`
          : `Format non autorisé. Autorisés : ${policy.allowedExts.map((e) => '.' + e.toUpperCase()).join(', ')}`,
    };
  }

  const headerBuf = await file.slice(0, 64).arrayBuffer();
  const detectedMime = detectMimeFromHeader(new Uint8Array(headerBuf));
  if (!detectedMime || !policy.allowedMimes.includes(detectedMime)) {
    return {
      ok: false,
      error:
        locale === 'en'
          ? 'File content does not match a permitted format.'
          : 'Le contenu du fichier ne correspond pas à un format autorisé.',
    };
  }

  return { ok: true, detectedMime };
}

export async function resaveImageClient(
  file: Blob,
  maxDim = 1280,
  quality = 0.82
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file.'));
      el.src = objectUrl;
    });

    const canvas = document.createElement('canvas');
    let width = img.naturalWidth || img.width;
    let height = img.naturalHeight || img.height;
    if (!width || !height) throw new Error('Invalid image dimensions.');

    if (width > maxDim || height > maxDim) {
      if (width >= height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }

    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context unavailable.');
    ctx.drawImage(img, 0, 0, width, height);

    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.startsWith('data:image/webp')) return webp;
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function blobToDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(blob);
  });
}

export async function prepareValidatedDataUri(
  file: Blob,
  purpose: ClientUploadPurpose,
  opts: { fileName?: string; locale?: 'en' | 'fr' } = {}
): Promise<{ dataUri: string; mimeType: string; isVideo: boolean; isPdf: boolean }> {
  const check = await validateClientFile(file, purpose, opts);
  if (check.ok === false) {
    throw new Error(check.error);
  }
  const policy = CLIENT_UPLOAD_POLICIES[purpose];
  const isImage = check.detectedMime.startsWith('image/');
  const isVideo = check.detectedMime.startsWith('video/');
  const isPdf = check.detectedMime === 'application/pdf';

  if (isImage) {
    const resaved = await resaveImageClient(file, policy.maxDim || 1280);
    return { dataUri: resaved, mimeType: 'image/webp', isVideo: false, isPdf: false };
  }
  const dataUri = await blobToDataUri(file);
  return { dataUri, mimeType: check.detectedMime, isVideo, isPdf };
}

/**
 * Validates, resaves images, and uploads the file through the server's external storage API.
 * The server verifies magic bytes again, resaves images, assigns a random UUID filename,
 * and stores the file outside the app server (Supabase Storage or external temp folder).
 */
export async function uploadValidatedFile(
  file: Blob,
  purpose: ClientUploadPurpose,
  opts: { fileName?: string; locale?: 'en' | 'fr' } = {}
): Promise<{ url: string; fileName: string; mimeType: string; size: number }> {
  const prepared = await prepareValidatedDataUri(file, purpose, opts);
  const res = await fetch('/api/uploads', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...getCsrfHeaders(),
    },
    body: JSON.stringify({
      purpose,
      dataUri: prepared.dataUri,
      fileName: opts.fileName || (file instanceof File ? file.name : undefined),
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.url) {
    throw new Error(
      json.error ||
        (opts.locale === 'fr' ? 'Échec du téléversement du fichier.' : 'File upload failed.')
    );
  }
  return {
    url: json.url,
    fileName: json.fileName,
    mimeType: json.mimeType,
    size: json.size,
  };
}
