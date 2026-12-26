import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import dns from 'dns/promises';
import net from 'net';
import { createServer as createViteServer } from 'vite';
import { Resend } from 'resend';
import rateLimit from 'express-rate-limit';
import { createClient as createSupabaseClient, SupabaseClient } from '@supabase/supabase-js';
import cluster from 'cluster';
import os from 'os';
import {
  createPooledFetch,
  getPoolTelemetry,
  compressionMiddleware,
  staticAssetHeadersMiddleware,
  cacheStore,
  backgroundQueue,
  telemetryMiddleware,
  getTelemetrySummary,
  parsePagination,
  paginateArray,
  recordRumMetric,
  getRumSummary,
  injectSsrShellIntoHtml,
} from './server/infra.ts';
import {
  createServerGeminiClient,
  translateGigsWithGemini,
  needsBilingualTranslation,
  TranslationConfigError,
} from './server/gigTranslation.ts';
import { subscribeOrderEvents, emitOrderEvent } from './server/orderEvents.ts';
import {
  UPLOAD_POLICIES,
  isValidUploadPurpose,
  isSafeStoredFileRoute,
  RANDOM_FILE_NAME_RE,
  mimeForStoredFileName,
  processDataUriAndStore,
  getKycFileMeta,
  getSignedSupabaseKycUrl,
  resolveSafeExternalFilePath,
  deleteStoredFileByUrl,
  type UploadScope,
} from './server/fileStorage.ts';

// ==========================================
// 1. FILE PATHS & PERSISTENT DATA STORES
// ==========================================
const VERIFICATIONS_FILE = path.join(process.cwd(), 'data_verifications.json');
const DELETED_USERS_FILE = path.join(process.cwd(), 'data_deleted_users.json');
const DELETED_GIGS_FILE = path.join(process.cwd(), 'data_deleted_gigs.json');
const USER_PROFILES_FILE = path.join(process.cwd(), 'data_user_profiles.json');
const USER_GIGS_FILE = path.join(process.cwd(), 'data_user_gigs.json');
const USER_PINS_FILE = path.join(process.cwd(), 'data_user_pins.json');
const PENDING_RESETS_FILE = path.join(process.cwd(), 'data_pending_resets.json');
const ORDERS_FILE = path.join(process.cwd(), 'data_orders.json');
const MESSAGES_FILE = path.join(process.cwd(), 'data_messages.json');
const REVIEWS_FILE = path.join(process.cwd(), 'data_reviews.json');
const NOTIFICATIONS_FILE = path.join(process.cwd(), 'data_notifications.json');
const SHARED_FOLDERS_FILE = path.join(process.cwd(), 'data_shared_folders.json');
const AUDIT_LOG_FILE = path.join(process.cwd(), 'data_security_audit.log');

const ADMIN_USER_ID = '2fba3f19-0fca-4018-90e9-a51fca179bfc';

// ==========================================
// 2. SECURITY LOGGING & AUDIT TRAIL
// ==========================================
const SENSITIVE_LOG_KEY_RE =
  /pass|pin|secret|token|cookie|authorization|jwt|signature|code|email|phone|query|identifier|id_images|selfie|document|address/i;

function maskLogIdentifier(val: string): string {
  const clean = val.trim();
  if (!clean) return '';
  if (clean.length <= 2) return '••';
  return `${clean.slice(0, 2)}•••`;
}

export function redactLogDetails(details: Record<string, any>): Record<string, any> {
  const safe: Record<string, any> = {};
  for (const [key, value] of Object.entries(details || {})) {
    if (SENSITIVE_LOG_KEY_RE.test(key)) {
      if (typeof value === 'string' && /identifier|query|username/i.test(key)) {
        safe[key] = maskLogIdentifier(value);
      } else {
        safe[key] = '[REDACTED]';
      }
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      safe[key] = redactLogDetails(value);
    } else if (typeof value === 'string') {
      safe[key] = value.slice(0, 180);
    } else {
      safe[key] = value;
    }
  }
  return safe;
}

const pendingAuditLines: string[] = [];
let auditFlushScheduled = false;

function flushAuditLogsAsync() {
  auditFlushScheduled = false;
  if (pendingAuditLines.length === 0) return;
  const payload = pendingAuditLines.splice(0, pendingAuditLines.length).join('');
  fs.promises.appendFile(AUDIT_LOG_FILE, payload, 'utf-8').catch(() => {});
}

export function logSecurityEvent(
  eventType: string,
  details: Record<string, any>,
  req?: express.Request
) {
  const timestamp = new Date().toISOString();
  const ip = req?.ip || req?.socket?.remoteAddress || 'unknown';
  const safeDetails = redactLogDetails(details);
  const entry = {
    timestamp,
    eventType,
    ip,
    method: req?.method,
    path: req?.originalUrl || req?.path,
    details: safeDetails,
  };
  if (eventType === 'UNHANDLED_EXCEPTION') {
    console.error(`[SERVER EXCEPTION] from ${ip}:`, JSON.stringify(safeDetails));
  }
  pendingAuditLines.push(JSON.stringify(entry) + '\n');
  if (!auditFlushScheduled) {
    auditFlushScheduled = true;
    setTimeout(flushAuditLogsAsync, 150);
  }
}

// ==========================================
// 3. CRYPTOGRAPHIC PASSWORD HASHING
// ==========================================
const SCRYPT_OPTIONS: crypto.ScryptOptions = { N: 16384, r: 8, p: 1 };

export function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(secret, salt, 64, SCRYPT_OPTIONS);
  return `scrypt:${salt}:${derivedKey.toString('hex')}`;
}

export function verifySecret(secret: string, storedHash: string): boolean {
  if (!storedHash || !secret || !storedHash.startsWith('scrypt:')) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !/^[a-f0-9]+$/i.test(expectedHex)) return false;
  const keyBuffer = Buffer.from(expectedHex, 'hex');
  if (keyBuffer.length === 0) return false;
  const derivedKey = crypto.scryptSync(secret, salt, keyBuffer.length, SCRYPT_OPTIONS);
  return crypto.timingSafeEqual(keyBuffer, derivedKey);
}

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
    }
  } catch {}
  return fallback;
}

function writeJsonFile(filePath: string, data: unknown) {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
  } catch (e) {
    console.error(`Failed writing ${path.basename(filePath)}:`, e instanceof Error ? e.message : 'Write error');
  }
}

function getStoredPins(): Record<string, string> {
  return readJsonFile<Record<string, string>>(USER_PINS_FILE, {});
}

function saveStoredPin(userId: string, pin: string, extraKeys: (string | undefined | null)[] = []) {
  const pins = getStoredPins();
  const hashed = hashSecret(pin);
  pins[userId] = hashed;
  for (const k of extraKeys) {
    if (k && typeof k === 'string' && k.trim()) {
      pins[k.trim().toLowerCase()] = hashed;
      const digits = k.replace(/\D/g, '');
      if (digits && digits.length >= 6) pins[digits] = hashed;
    }
  }
  writeJsonFile(USER_PINS_FILE, pins);
}

function checkStoredPin(identifier: string, pin: string): boolean {
  const pins = getStoredPins();
  const clean = identifier.trim().toLowerCase();
  const digits = identifier.replace(/\D/g, '');

  const candidateHashes = [
    pins[clean],
    pins[identifier.trim()],
    digits && digits.length >= 4 ? pins[digits] : undefined,
  ].filter(Boolean) as string[];

  for (const hash of candidateHashes) {
    if (verifySecret(pin, hash)) {
      return true;
    }
  }
  return false;
}

function migrateLegacyPins(): void {
  try {
    if (!fs.existsSync(USER_PINS_FILE)) return;
    const pins = getStoredPins();
    let changed = false;
    for (const [key, val] of Object.entries(pins)) {
      if (typeof val === 'string' && !val.startsWith('scrypt:')) {
        pins[key] = hashSecret(val);
        changed = true;
      }
    }
    if (changed) {
      writeJsonFile(USER_PINS_FILE, pins);
    }
  } catch (e) {
    console.error('Failed to migrate pins:', e instanceof Error ? e.message : 'Migration error');
  }
}

migrateLegacyPins();

function getAdminEnvPasscode(): string {
  return (process.env.ADMIN_PASSCODE || process.env.ADMIN_PASSWORD || '').trim();
}

function getAdminExpectedUsername(): string {
  return (process.env.ADMIN_USERNAME || 'OCTOPUS INC').trim();
}

function hasStoredAdminPin(): boolean {
  const pins = getStoredPins();
  const storedProf = getStoredProfiles()[ADMIN_USER_ID];
  const storedUsernameKey = storedProf?.username ? String(storedProf.username).trim().toLowerCase() : '';
  return Boolean(
    pins[ADMIN_USER_ID] ||
      pins['octopus inc'] ||
      (storedUsernameKey && pins[storedUsernameKey])
  );
}

function isAdminConfigured(): boolean {
  return Boolean(getAdminEnvPasscode() || hasStoredAdminPin());
}

function timingSafeStringMatch(a: string, b: string): boolean {
  const key = crypto.createHash('sha256').update('repara-admin-compare').digest();
  const digA = crypto.createHmac('sha256', key).update(a).digest();
  const digB = crypto.createHmac('sha256', key).update(b).digest();
  return crypto.timingSafeEqual(digA, digB);
}

function isAdminLoginIdentifier(identifier: string): boolean {
  const cleanId = identifier.trim().toLowerCase();
  if (!cleanId) return false;
  const envUser = (process.env.ADMIN_USERNAME || '').trim().toLowerCase();
  if (envUser) {
    return cleanId === envUser;
  }
  const storedProf = getStoredProfiles()[ADMIN_USER_ID];
  const storedName = storedProf?.username ? String(storedProf.username).trim().toLowerCase() : '';
  if (storedName && cleanId === storedName) return true;
  return cleanId === 'octopus inc' || cleanId === 'octopus@repara.app';
}

function verifyAdminCredentials(identifier: string, secret: string): boolean {
  if (!isAdminLoginIdentifier(identifier)) return false;
  const cleanSecret = secret.trim();
  if (!cleanSecret) return false;

  // process.env passcode overrides any locally stored fallback hash
  const envPasscode = getAdminEnvPasscode();
  if (envPasscode) {
    return timingSafeStringMatch(cleanSecret, envPasscode);
  }

  return (
    checkStoredPin(ADMIN_USER_ID, cleanSecret) ||
    checkStoredPin('octopus inc', cleanSecret) ||
    checkStoredPin(identifier.trim(), cleanSecret)
  );
}

// ==========================================
// 4. SANITIZATION, URL SAFETY & SPAM PROTECTION
// ==========================================
export function escapeHtml(str: unknown): string {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeString(input: unknown, maxLen = 2000): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .replace(/<[^>]+>/g, '')
    .trim()
    .slice(0, maxLen);
}

function checkPrototypePollution(obj: any): boolean {
  if (!obj || typeof obj !== 'object') return true;
  for (const key of Object.keys(obj)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      return false;
    }
    if (typeof obj[key] === 'object' && obj[key] !== null) {
      if (!checkPrototypePollution(obj[key])) return false;
    }
  }
  return true;
}

const isNonEmptyString = (v: unknown, maxLen: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= maxLen;

const isValidEmail = (v: unknown): v is string =>
  typeof v === 'string' && v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function isValidSafeId(v: unknown): v is string {
  return typeof v === 'string' && SAFE_ID_REGEX.test(v);
}

function getRouteParam(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

function hasMagicBytes(buf: Buffer, mime: string): boolean {
  if (buf.length < 4) return false;
  switch (mime) {
    case 'image/jpeg':
    case 'image/jpg':
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    case 'image/png':
      return (
        buf.length >= 8 &&
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47 &&
        buf[4] === 0x0d &&
        buf[5] === 0x0a &&
        buf[6] === 0x1a &&
        buf[7] === 0x0a
      );
    case 'image/webp':
      return (
        buf.length >= 12 &&
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    case 'application/pdf':
      return buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-';
    case 'video/webm':
      return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
    case 'video/mp4':
    case 'video/quicktime':
      return buf.length >= 8 && buf.subarray(4, 8).toString('ascii') === 'ftyp';
    default:
      return false;
  }
}

export function validateBase64Upload(
  dataUri: unknown,
  opts: { allowPdf?: boolean; allowVideo?: boolean; maxBytes?: number } = {}
): { ok: boolean; mime?: string; reason?: string } {
  if (typeof dataUri !== 'string') return { ok: false, reason: 'Invalid upload payload.' };
  const trimmed = dataUri.trim();
  const match = trimmed.match(/^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\r\n]+)$/i);
  if (!match) return { ok: false, reason: 'Invalid base64 data URI format.' };

  const mime = match[1].toLowerCase();
  const allowedMimes = new Set<string>(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
  if (opts.allowPdf) allowedMimes.add('application/pdf');
  if (opts.allowVideo) {
    allowedMimes.add('video/webm');
    allowedMimes.add('video/mp4');
    allowedMimes.add('video/quicktime');
  }

  if (!allowedMimes.has(mime)) {
    return { ok: false, reason: 'Disallowed file MIME type.' };
  }

  const cleanB64 = match[2].replace(/\s+/g, '');
  if (!cleanB64) return { ok: false, reason: 'Empty file upload.' };

  const maxBytes =
    opts.maxBytes ??
    (mime.startsWith('video/')
      ? 4.5 * 1024 * 1024
      : mime === 'application/pdf'
      ? 3.5 * 1024 * 1024
      : 2.5 * 1024 * 1024);

  const approxBytes = Math.floor((cleanB64.length * 3) / 4);
  if (approxBytes > maxBytes) {
    return { ok: false, reason: 'Uploaded file exceeds maximum allowed size.' };
  }

  const buf = Buffer.from(cleanB64, 'base64');
  if (buf.length === 0 || buf.length > maxBytes) {
    return { ok: false, reason: 'Decoded file exceeds size policy.' };
  }

  if (!hasMagicBytes(buf, mime)) {
    return { ok: false, reason: 'File signature does not match declared MIME type.' };
  }

  return { ok: true, mime };
}

function isValidBase64Image(dataUri: unknown): boolean {
  return validateBase64Upload(dataUri, { allowPdf: false, allowVideo: false }).ok;
}

function isValidBase64Video(dataUri: unknown): boolean {
  return validateBase64Upload(dataUri, { allowPdf: false, allowVideo: true }).ok;
}

function isPrivateOrReservedIp(ipRaw: string): boolean {
  const ip = ipRaw.replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();
  if (!ip) return true;

  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice(7);
    if (net.isIPv4(mapped)) return isPrivateOrReservedIp(mapped);
  }

  const family = net.isIP(ip);
  if (family === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 192 && b === 0) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a >= 224) return true;
    return false;
  }

  if (family === 6) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // fc00::/7 ULA
    if (/^fe[89ab][0-9a-f]/i.test(ip)) return true; // fe80::/10 link-local
    if (ip.startsWith('ff')) return true; // multicast
    return false;
  }

  return false;
}

export function isSafeHttpUrl(rawUrl: unknown): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  if (trimmed.length > 2048 || /[\s\u0000-\u001f]/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
    if (!host) return false;
    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.endsWith('.arpa')
    ) {
      return false;
    }
    // Reject non-canonical integer / hex / octal IPv4 hosts
    if (/^(0x[0-9a-f]+|0[0-7]+|\d+)$/i.test(host)) return false;
    if (net.isIP(host) && isPrivateOrReservedIp(host)) return false;
    return true;
  } catch {
    return false;
  }
}

export async function assertSafeOutboundUrl(rawUrl: string): Promise<URL> {
  if (!isSafeHttpUrl(rawUrl) || !rawUrl.trim()) {
    throw new Error('Blocked unsafe outbound URL.');
  }
  const parsed = new URL(rawUrl.trim());
  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) throw new Error('Blocked private or link-local IP target.');
    return parsed;
  }
  const resolved = await dns.lookup(host, { all: true });
  if (!resolved.length || resolved.some((entry) => isPrivateOrReservedIp(entry.address))) {
    throw new Error('Blocked DNS resolution to private or internal address.');
  }
  return parsed;
}

function isSafeMediaUrl(
  rawUrl: unknown,
  opts: { allowPdf?: boolean; allowVideo?: boolean } = { allowVideo: true }
): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  if (isSafeStoredFileRoute(trimmed)) return true;
  if (trimmed.startsWith('data:')) {
    return validateBase64Upload(trimmed, opts).ok;
  }
  return isSafeHttpUrl(trimmed);
}

function maskEmail(email?: string): string {
  if (!email || !email.includes('@')) return '';
  const [local, domain] = email.split('@');
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}•••@${domain}`;
}

function maskPhone(phone?: string): string {
  if (!phone) return '';
  const clean = phone.trim();
  if (clean.length <= 4) return '••••';
  return `${clean.slice(0, 4)}••••${clean.slice(-2)}`;
}

function hasSpamContent(texts: unknown[], maxUrls = 3): boolean {
  const urlRe = /(https?:\/\/[^\s]+|www\.[^\s]+)/gi;
  const repeatRe = /(.)\1{14,}/;
  for (const t of texts) {
    if (typeof t !== 'string') continue;
    const matches = t.match(urlRe);
    if (matches && matches.length > maxUrls) return true;
    if (repeatRe.test(t)) return true;
  }
  return false;
}

function verifyAntiSpam(
  req: express.Request,
  res: express.Response,
  candidateTexts: unknown[] = []
): boolean {
  const body = req.body || {};
  const spamMeta = body._spam || body.spamMeta || body;

  const hpValue =
    typeof spamMeta?._hp === 'string'
      ? spamMeta._hp
      : typeof body.company_website_url === 'string'
      ? body.company_website_url
      : '';

  if (hpValue.trim().length > 0) {
    logSecurityEvent('SPAM_HONEYPOT_TRIGGERED', { path: req.path }, req);
    res.status(400).json({ error: 'Automated submission rejected.' });
    return false;
  }

  if (typeof spamMeta?._elapsed === 'number' && spamMeta._elapsed >= 0 && spamMeta._elapsed < 250) {
    logSecurityEvent('SPAM_TOO_FAST_SUBMIT', { path: req.path, elapsed: spamMeta._elapsed }, req);
    res.status(400).json({ error: 'Form submitted too quickly. Please try again.' });
    return false;
  }

  if (hasSpamContent(candidateTexts)) {
    logSecurityEvent('SPAM_CONTENT_DETECTED', { path: req.path }, req);
    res.status(400).json({ error: 'Submission contains blocked spam patterns or excessive links.' });
    return false;
  }

  return true;
}

// ==========================================
// 6. JWT SESSION, CSRF & COOKIE MANAGEMENT
// ==========================================
interface ActiveSession {
  userId: string;
  role: string;
  username: string;
  jti: string;
  expiresAt: number;
}

const EPHEMERAL_JWT_SECRET = crypto.randomBytes(32).toString('hex');
function getSessionJwtSecret(): string {
  const configured = (
    process.env.SESSION_SECRET ||
    process.env.JWT_SECRET ||
    process.env.SESSION_SIGNING_SECRET ||
    ''
  ).trim();
  return configured || EPHEMERAL_JWT_SECRET;
}

const revokedSessionJtis = new Map<string, number>();

function pruneRevokedJtis() {
  const now = Date.now();
  for (const [jti, exp] of revokedSessionJtis.entries()) {
    if (now > exp) revokedSessionJtis.delete(jti);
  }
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecodeToString(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

export function issueSessionToken(
  userId: string,
  role: string,
  username = '',
  _reserved = true
): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const expSec = nowSec + 7 * 24 * 60 * 60;
  const headerB64 = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadB64 = base64UrlEncode(
    JSON.stringify({
      sub: userId,
      role: role || 'individual',
      username: sanitizeString(username, 80),
      jti: crypto.randomUUID(),
      iat: nowSec,
      exp: expSec,
    })
  );
  const signingInput = `${headerB64}.${payloadB64}`;
  const sigB64 = crypto
    .createHmac('sha256', getSessionJwtSecret())
    .update(signingInput)
    .digest('base64url');
  return `${signingInput}.${sigB64}`;
}

export function verifySessionToken(token?: string): ActiveSession | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) return null;

  try {
    const header = JSON.parse(base64UrlDecodeToString(headerB64));
    if (!header || header.alg !== 'HS256' || header.typ !== 'JWT') return null;

    const signingInput = `${headerB64}.${payloadB64}`;
    const expectedSigB64 = crypto
      .createHmac('sha256', getSessionJwtSecret())
      .update(signingInput)
      .digest('base64url');

    const providedBuf = Buffer.from(sigB64, 'utf8');
    const expectedBuf = Buffer.from(expectedSigB64, 'utf8');
    if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
      return null;
    }

    const payload = JSON.parse(base64UrlDecodeToString(payloadB64));
    if (!payload || !isNonEmptyString(payload.sub, 128) || !isNonEmptyString(payload.jti, 128)) {
      return null;
    }
    if (typeof payload.exp !== 'number' || Date.now() >= payload.exp * 1000) {
      return null;
    }
    if (revokedSessionJtis.has(payload.jti)) {
      return null;
    }

    return {
      userId: payload.sub,
      role: typeof payload.role === 'string' ? payload.role : 'individual',
      username: typeof payload.username === 'string' ? payload.username : '',
      jti: payload.jti,
      expiresAt: payload.exp * 1000,
    };
  } catch {
    return null;
  }
}

function revokeSessionToken(token?: string) {
  if (!token) return;
  const decoded = verifySessionToken(token);
  if (decoded?.jti) {
    revokedSessionJtis.set(decoded.jti, decoded.expiresAt);
    if (revokedSessionJtis.size > 1000) pruneRevokedJtis();
  }
}

function signCsrfTokenValue(nonce: string): string {
  const sig = crypto
    .createHmac('sha256', getSessionJwtSecret())
    .update(`csrf:${nonce}`)
    .digest('base64url');
  return `${nonce}.${sig}`;
}

function isValidSignedCsrfToken(token: unknown): token is string {
  if (typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [nonce, sig] = parts;
  if (!nonce || !sig || nonce.length < 16) return false;
  const expected = signCsrfTokenValue(nonce);
  const a = Buffer.from(token, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function parseCookies(req: express.Request): Record<string, string> {
  const header = req.headers.cookie;
  const cookies: Record<string, string> = {};
  if (!header) return cookies;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

function appendCookieHeader(res: express.Response, cookieValue: string) {
  const existing = res.getHeader('Set-Cookie');
  if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieValue]);
  } else if (existing) {
    res.setHeader('Set-Cookie', [String(existing), cookieValue]);
  } else {
    res.setHeader('Set-Cookie', [cookieValue]);
  }
}

function isHttpsRequest(req: express.Request): boolean {
  return (
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    process.env.NODE_ENV === 'production'
  );
}

function setSessionCookie(
  req: express.Request,
  res: express.Response,
  name: 'repara_session' | 'repara_admin_session',
  token: string,
  maxAgeSeconds = 7 * 24 * 60 * 60
) {
  const parts = [
    `${name}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttpsRequest(req)) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  appendCookieHeader(res, parts.join('; '));
}

function ensureCsrfCookie(req: express.Request, res: express.Response): string {
  const cookies = parseCookies(req);
  if (isValidSignedCsrfToken(cookies.repara_csrf)) {
    return cookies.repara_csrf;
  }
  const csrfToken = signCsrfTokenValue(crypto.randomBytes(24).toString('base64url'));
  const parts = [
    `repara_csrf=${encodeURIComponent(csrfToken)}`,
    'Path=/',
    `Max-Age=${7 * 24 * 60 * 60}`,
  ];
  if (isHttpsRequest(req)) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  appendCookieHeader(res, parts.join('; '));
  return csrfToken;
}

function clearSessionCookies(req: express.Request, res: express.Response) {
  setSessionCookie(req, res, 'repara_session', '', 0);
  setSessionCookie(req, res, 'repara_admin_session', '', 0);
}

function getAuthTokenFromRequest(req: express.Request): string | undefined {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    const bearer = header.slice(7).trim();
    if (bearer && bearer !== 'undefined' && bearer !== 'null') return bearer;
  }
  const cookies = parseCookies(req);
  return cookies.repara_admin_session || cookies.repara_session || undefined;
}

// ==========================================
// 7. LOCAL PERSISTENT STORES & SEED FALLBACKS
// ==========================================
function getDeletedUsers(): Set<string> {
  const arr = readJsonFile<string[]>(DELETED_USERS_FILE, []);
  return new Set(Array.isArray(arr) ? arr : []);
}

function addDeletedUser(userId: string) {
  const set = getDeletedUsers();
  set.add(userId);
  writeJsonFile(DELETED_USERS_FILE, Array.from(set));
}

function getDeletedGigs(): Set<string> {
  const arr = readJsonFile<string[]>(DELETED_GIGS_FILE, []);
  return new Set(Array.isArray(arr) ? arr : []);
}

function addDeletedGig(gigId: string) {
  const set = getDeletedGigs();
  set.add(gigId);
  writeJsonFile(DELETED_GIGS_FILE, Array.from(set));
}

function getStoredVerifications(): Record<
  string,
  { isVerified: boolean; verificationLabel: string; selfieVideo?: string }
> {
  return readJsonFile(VERIFICATIONS_FILE, {});
}

function saveStoredVerification(userId: string, isVerified: boolean, verificationLabel: string) {
  const store = getStoredVerifications();
  store[userId] = {
    isVerified,
    verificationLabel,
    selfieVideo: isVerified ? '' : store[userId]?.selfieVideo,
  };
  writeJsonFile(VERIFICATIONS_FILE, store);
}

function getStoredProfiles(): Record<string, any> {
  return readJsonFile(USER_PROFILES_FILE, {});
}

function saveStoredProfile(userId: string, profileUpdates: any) {
  const store = getStoredProfiles();
  store[userId] = {
    ...(store[userId] || {}),
    ...profileUpdates,
    id: userId,
    updated_at: new Date().toISOString(),
  };
  writeJsonFile(USER_PROFILES_FILE, store);
  return store[userId];
}

function getStoredGigs(): Record<string, any> {
  return readJsonFile(USER_GIGS_FILE, {});
}

function saveStoredGig(gigId: string, gigData: any) {
  const store = getStoredGigs();
  store[gigId] = {
    ...(store[gigId] || {}),
    ...gigData,
    id: gigId,
    updated_at: new Date().toISOString(),
  };
  writeJsonFile(USER_GIGS_FILE, store);
  return store[gigId];
}

function deleteStoredGig(gigId: string) {
  const store = getStoredGigs();
  if (store[gigId]) {
    delete store[gigId];
    writeJsonFile(USER_GIGS_FILE, store);
  }
}

interface PendingReset {
  userId: string;
  code: string;
  expiresAt: number;
  attempts: number;
  phone: string;
  email: string;
  username: string;
}

function getPendingResets(): Record<string, PendingReset> {
  return readJsonFile(PENDING_RESETS_FILE, {});
}

function savePendingReset(userId: string, data: PendingReset) {
  const resets = getPendingResets();
  resets[userId] = data;
  writeJsonFile(PENDING_RESETS_FILE, resets);
}

const DEMO_USER_IDS = new Set<string>([
  'a1111111-1111-4111-8111-111111111101',
  'a2222222-2222-4222-8222-222222222202',
  'a3333333-3333-4333-8333-333333333303',
  'a4444444-4444-4444-8444-444444444404',
  'a5555555-5555-4555-8555-555555555505',
  'a6666666-6666-4666-8666-666666666606',
  'a7777777-7777-4777-8777-777777777707',
  'a8888888-8888-4888-8888-888888888808',
  'a9999999-9999-4999-8999-999999999909',
  'b1010101-1010-4010-8010-101010101010',
]);

const DEMO_GIG_IDS = new Set<string>([
  'seed_gig_plumber',
  'seed_gig_electrician',
  'seed_gig_ac_tech',
  'seed_gig_painter_nw',
  'seed_gig_carpenter_west',
  'seed_gig_welder_sw',
  'seed_gig_generator_north',
  'seed_gig_solar_fn',
  'seed_gig_plumber_south',
  'seed_gig_electrician_east',
]);

function isDemoAccount(user?: { id?: string; email?: string } | null): boolean {
  if (!user) return false;
  if (user.id && DEMO_USER_IDS.has(String(user.id))) return true;
  if (user.email && String(user.email).trim().toLowerCase().endsWith('@repara.demo')) return true;
  return false;
}

function isDemoGig(gig?: { id?: string; seller_id?: string; sellerId?: string } | null): boolean {
  if (!gig) return false;
  if (gig.id && DEMO_GIG_IDS.has(String(gig.id))) return true;
  const sellerId = gig.seller_id || gig.sellerId;
  if (sellerId && DEMO_USER_IDS.has(String(sellerId))) return true;
  return false;
}

const DEFAULT_SEED_PROFILES: any[] = [
  {
    id: ADMIN_USER_ID,
    username: 'OCTOPUS INC',
    email: 'octopus@repara.app',
    phone: '+237690000000',
    role: 'admin',
    is_verified: true,
    verification_label: 'verified',
    profile_pic: 'https://ui-avatars.com/api/?name=Admin&background=5C3A24&color=FAF3E7',
    bio: 'Platform administration and safety compliance.',
    hq_location: 'Douala, Cameroon',
    company_name: 'OCTOPUS INC',
    registration_number: 'RC/DLA/2026/B/001',
    website_url: 'https://repara.app',
    preferred_language: 'en',
    skills: [],
    created_at: '2026-01-01T00:00:00.000Z',
  },
];

async function purgeDemoAccountsAndGigs() {
  try {
    // 1. Purge demo entries from local JSON stores if present
    if (fs.existsSync(USER_PROFILES_FILE)) {
      const profiles = readJsonFile<Record<string, any>>(USER_PROFILES_FILE, {});
      let changed = false;
      for (const [id, prof] of Object.entries(profiles)) {
        if (isDemoAccount({ id, email: prof?.email })) {
          delete profiles[id];
          changed = true;
        }
      }
      if (changed) writeJsonFile(USER_PROFILES_FILE, profiles);
    }

    if (fs.existsSync(USER_GIGS_FILE)) {
      const gigs = readJsonFile<Record<string, any>>(USER_GIGS_FILE, {});
      let changed = false;
      for (const [id, gig] of Object.entries(gigs)) {
        if (isDemoGig({ id, seller_id: gig?.seller_id, sellerId: gig?.sellerId })) {
          delete gigs[id];
          changed = true;
        }
      }
      if (changed) writeJsonFile(USER_GIGS_FILE, gigs);
    }

    if (fs.existsSync(ORDERS_FILE)) {
      const orders = readJsonFile<any[]>(ORDERS_FILE, []);
      if (Array.isArray(orders)) {
        const filtered = orders.filter(
          (o) =>
            !DEMO_USER_IDS.has(String(o?.buyer_id || o?.buyerId || '')) &&
            !DEMO_USER_IDS.has(String(o?.seller_id || o?.sellerId || '')) &&
            !DEMO_GIG_IDS.has(String(o?.gig_id || o?.gigId || ''))
        );
        if (filtered.length !== orders.length) writeJsonFile(ORDERS_FILE, filtered);
      }
    }

    if (fs.existsSync(MESSAGES_FILE)) {
      const messages = readJsonFile<any[]>(MESSAGES_FILE, []);
      if (Array.isArray(messages)) {
        const filtered = messages.filter(
          (m) =>
            !DEMO_USER_IDS.has(String(m?.sender_id || m?.senderId || '')) &&
            !DEMO_USER_IDS.has(String(m?.receiver_id || m?.receiverId || ''))
        );
        if (filtered.length !== messages.length) writeJsonFile(MESSAGES_FILE, filtered);
      }
    }

    if (fs.existsSync(REVIEWS_FILE)) {
      const reviews = readJsonFile<any[]>(REVIEWS_FILE, []);
      if (Array.isArray(reviews)) {
        const filtered = reviews.filter(
          (r) =>
            !DEMO_USER_IDS.has(String(r?.reviewer_id || r?.reviewerId || '')) &&
            !DEMO_USER_IDS.has(String(r?.reviewee_id || r?.revieweeId || ''))
        );
        if (filtered.length !== reviews.length) writeJsonFile(REVIEWS_FILE, filtered);
      }
    }

    if (fs.existsSync(NOTIFICATIONS_FILE)) {
      const notifications = readJsonFile<any[]>(NOTIFICATIONS_FILE, []);
      if (Array.isArray(notifications)) {
        const filtered = notifications.filter(
          (n) => !DEMO_USER_IDS.has(String(n?.user_id || n?.userId || ''))
        );
        if (filtered.length !== notifications.length) writeJsonFile(NOTIFICATIONS_FILE, filtered);
      }
    }

    // 2. Purge demo accounts & gigs from Supabase if connected with service_role key
    if (supabaseServer && SUPABASE_IS_SERVICE_ROLE) {
      await ensureServiceAuth();
      const demoUserIdsArr = Array.from(DEMO_USER_IDS);
      const demoGigIdsArr = Array.from(DEMO_GIG_IDS);

      const { data: extraDemoProfiles } = await supabaseServer
        .from('profiles')
        .select('id')
        .ilike('email', '%@repara.demo');
      const allDemoUserIds = Array.from(
        new Set([...demoUserIdsArr, ...(extraDemoProfiles || []).map((r: any) => String(r.id))])
      );

      if (allDemoUserIds.length > 0) {
        const userListCsv = allDemoUserIds.join(',');
        await supabaseServer.from('gigs').delete().in('seller_id', allDemoUserIds);
        await supabaseServer.from('orders').delete().or(`buyer_id.in.(${userListCsv}),seller_id.in.(${userListCsv})`);
        await supabaseServer.from('messages').delete().or(`sender_id.in.(${userListCsv}),receiver_id.in.(${userListCsv})`);
        await supabaseServer.from('reviews').delete().or(`reviewer_id.in.(${userListCsv}),reviewee_id.in.(${userListCsv})`);
        await supabaseServer.from('notifications').delete().in('user_id', allDemoUserIds);
        await supabaseServer.from('username_index').delete().in('uid', allDemoUserIds);
        await supabaseServer.from('profiles').delete().in('id', allDemoUserIds);
      }

      await supabaseServer.from('username_index').delete().ilike('email', '%@repara.demo');
      await supabaseServer.from('gigs').delete().in('id', demoGigIdsArr);
      await supabaseServer.from('orders').delete().in('gig_id', demoGigIdsArr);

      await cacheStore.invalidatePrefix('users:');
      await cacheStore.invalidatePrefix('gigs:');
    }
  } catch (err) {
    console.warn('Demo data purge warning:', err instanceof Error ? err.message : 'Purge error');
  }
}

function buildSupabaseProfilePayload(raw: Record<string, any>, userId: string): Record<string, any> {
  const safeRole = raw.role === 'admin' ? 'admin' : raw.role === 'business' ? 'business' : 'individual';
  const username = sanitizeString(raw.username || raw.company_name || '', 100);
  const companyName = sanitizeString(raw.company_name || (safeRole === 'business' ? username : ''), 100);
  const phone = sanitizeString(raw.phone || raw.company_phone || '', 50);
  const companyPhone = sanitizeString(raw.company_phone || (safeRole === 'business' ? phone : ''), 50);
  const email = typeof raw.email === 'string' ? raw.email.trim().toLowerCase() : '';
  const nowIso = new Date().toISOString();

  return {
    id: userId,
    username,
    email,
    phone,
    role: safeRole,
    is_verified: Boolean(raw.is_verified),
    verification_label: ['not verified', 'pending', 'verified', 'rejected'].includes(raw.verification_label)
      ? raw.verification_label
      : 'not verified',
    profile_pic: typeof raw.profile_pic === 'string' ? raw.profile_pic.trim() : '',
    bio: sanitizeString(raw.bio || '', 1000),
    skills: Array.isArray(raw.skills)
      ? raw.skills.map((s: any) => sanitizeString(String(s), 50)).filter(Boolean).slice(0, 20)
      : [],
    id_images:
      raw.id_images && typeof raw.id_images === 'object'
        ? {
            front: typeof raw.id_images.front === 'string' ? raw.id_images.front.trim() : '',
            back: typeof raw.id_images.back === 'string' ? raw.id_images.back.trim() : '',
          }
        : { front: '', back: '' },
    selfie_video: typeof raw.selfie_video === 'string' ? raw.selfie_video.trim() : '',
    is_suspended: Boolean(raw.is_suspended),
    suspension_reason: sanitizeString(raw.suspension_reason || '', 300),
    preferred_language: raw.preferred_language === 'fr' ? 'fr' : 'en',
    company_name: companyName,
    company_phone: companyPhone,
    hq_location: sanitizeString(raw.hq_location || '', 120),
    registration_number: sanitizeString(raw.registration_number || '', 80),
    document_url: typeof raw.document_url === 'string' ? raw.document_url.trim().slice(0, 5_000_000) : '',
    website_url: sanitizeString(raw.website_url || '', 250),
    team_members: Array.isArray(raw.team_members) ? raw.team_members : [],
    buyer_data: raw.buyer_data && typeof raw.buyer_data === 'object' ? raw.buyer_data : { orders: [] },
    seller_data: raw.seller_data && typeof raw.seller_data === 'object' ? raw.seller_data : { gigs: [], ratings: [] },
    created_at: raw.created_at || nowIso,
    updated_at: raw.updated_at || nowIso,
  };
}

async function syncProfileToSupabase(
  rawProfile: Record<string, any>,
  options?: { previousUsername?: string }
): Promise<{ synced: boolean; error?: string }> {
  if (!supabaseServer) {
    return { synced: false, error: 'Supabase not configured' };
  }
  if (!SUPABASE_IS_SERVICE_ROLE) {
    logSupabaseServiceKeyNoticeOnce();
    return { synced: false, error: 'SUPABASE_SERVICE_ROLE_KEY not configured (anon key cannot upsert profiles)' };
  }
  if (supabaseProfileWriteDenied) {
    return { synced: false, error: 'permission denied for table profiles' };
  }
  const userId = String(rawProfile?.id || '').trim();
  if (!userId || isDemoAccount({ id: userId, email: rawProfile?.email })) {
    return { synced: false };
  }

  try {
    await ensureServiceAuth();
    const payload = buildSupabaseProfilePayload(rawProfile, userId);

    const { error: profErr } = await supabaseServer
      .from('profiles')
      .upsert(payload, { onConflict: 'id' });

    if (profErr) {
      if (isPermissionDeniedError(profErr)) {
        supabaseProfileWriteDenied = true;
        console.warn(
          `[Supabase Sync] Permission denied on public.profiles (${profErr.message}). Re-run supabase_schema.sql in Supabase SQL Editor and confirm SUPABASE_SERVICE_ROLE_KEY is the service_role secret key.`
        );
      } else {
        console.warn(
          `[Supabase Sync] Failed to upsert profile (${userId}): ${profErr.message}. Verify SUPABASE_SERVICE_ROLE_KEY is configured and supabase_schema.sql has been run.`
        );
      }
      return { synced: false, error: profErr.message };
    }

    const nextKey = (payload.username || payload.company_name || '').trim().toLowerCase();
    const prevKey = (options?.previousUsername || '').trim().toLowerCase();
    if (prevKey && nextKey && prevKey !== nextKey) {
      const { error: delIdxErr } = await supabaseServer
        .from('username_index')
        .delete()
        .eq('id', prevKey)
        .eq('uid', userId);
      if (delIdxErr) {
        console.warn(`[Supabase Sync] Failed to remove old username_index (${prevKey}): ${delIdxErr.message}`);
      }
    }

    if (nextKey) {
      const { error: idxErr } = await supabaseServer.from('username_index').upsert(
        {
          id: nextKey,
          email: payload.email || '',
          uid: userId,
        },
        { onConflict: 'id' }
      );
      if (idxErr) {
        console.warn(`[Supabase Sync] Failed to upsert username_index (${nextKey}): ${idxErr.message}`);
      }
    }

    return { synced: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown Supabase sync error';
    console.warn(`[Supabase Sync] Exception syncing profile (${userId}): ${msg}`);
    return { synced: false, error: msg };
  }
}

async function syncLocalProfilesToSupabase() {
  if (!supabaseServer) return;
  try {
    await purgeDemoAccountsAndGigs();
    const deletedSet = getDeletedUsers();
    const storedProfiles = getStoredProfiles();
    for (const [id, prof] of Object.entries(storedProfiles)) {
      if (!id || deletedSet.has(id) || isDemoAccount({ id, email: prof?.email })) continue;
      if (prof?.email && String(prof.email).endsWith('@repara.internal')) continue;
      await syncProfileToSupabase({ ...prof, id });
    }
  } catch (err) {
    console.warn(
      '[Supabase Sync] Startup profile backfill warning:',
      err instanceof Error ? err.message : 'Sync error'
    );
  }
}

// ==========================================
// 8. FIELD-LEVEL PII & KYC PROJECTION
// ==========================================
function projectProfile(
  rawUser: any,
  viewer: { uid?: string; isAdmin?: boolean }
): Record<string, any> {
  if (!rawUser) return {};
  const isOwnerOrAdmin =
    Boolean(viewer.isAdmin) || (Boolean(viewer.uid) && viewer.uid === rawUser.id);

  const basePublic = {
    id: rawUser.id,
    username: rawUser.username || rawUser.company_name || '',
    company_name: rawUser.company_name || '',
    profile_pic: rawUser.profile_pic || '',
    bio: rawUser.bio || '',
    skills: Array.isArray(rawUser.skills) ? rawUser.skills : [],
    hq_location: rawUser.hq_location || '',
    website_url: rawUser.website_url || '',
    role: rawUser.role || 'individual',
    is_verified: Boolean(rawUser.is_verified),
    verification_label: rawUser.verification_label || 'not verified',
    is_suspended: Boolean(rawUser.is_suspended),
    preferred_language: rawUser.preferred_language === 'fr' ? 'fr' : 'en',
    buyer_data: rawUser.buyer_data || { orders: [] },
    seller_data: rawUser.seller_data || { gigs: [], ratings: [] },
    created_at: rawUser.created_at || new Date().toISOString(),
    updated_at: rawUser.updated_at || new Date().toISOString(),
  };

  if (!isOwnerOrAdmin) {
    return {
      ...basePublic,
      email: '',
      phone: '',
      company_phone: '',
      registration_number: '',
      document_url: '',
      id_images: { front: '', back: '' },
      selfie_video: '',
      suspension_reason: '',
      team_members: [],
    };
  }

  return {
    ...basePublic,
    email: rawUser.email || '',
    phone: rawUser.phone || '',
    company_phone: rawUser.company_phone || '',
    registration_number: rawUser.registration_number || '',
    document_url: rawUser.document_url || '',
    id_images: rawUser.id_images || { front: '', back: '' },
    selfie_video: rawUser.selfie_video || '',
    suspension_reason: rawUser.suspension_reason || '',
    team_members: Array.isArray(rawUser.team_members) ? rawUser.team_members : [],
  };
}

function projectSellerSummary(sellerRow: any) {
  if (!sellerRow) return undefined;
  return {
    id: sellerRow.id,
    username: sellerRow.username || sellerRow.company_name || '',
    companyName: sellerRow.company_name || '',
    profilePic: sellerRow.profile_pic || '',
    bio: sellerRow.bio || '',
    skills: Array.isArray(sellerRow.skills) ? sellerRow.skills : [],
    hqLocation: sellerRow.hq_location || '',
    websiteUrl: sellerRow.website_url || '',
    role: sellerRow.role || 'individual',
    isVerified: Boolean(sellerRow.is_verified),
    verificationLabel: sellerRow.verification_label || 'not verified',
    isSuspended: Boolean(sellerRow.is_suspended),
    createdAt: sellerRow.created_at || '',
  };
}

// ==========================================
// 9. SUPABASE SERVER CLIENT (ENV-DRIVEN ONLY)
// ==========================================
function normalizeSupabaseUrl(rawUrl?: string): string {
  if (!rawUrl || typeof rawUrl !== 'string' || !rawUrl.trim()) return '';
  let url = rawUrl.trim().replace(/\/+$/, '');
  url = url.replace(/\/rest\/v1\/?$/i, '').replace(/\/rest\/?$/i, '');
  url = url.replace(/\/+$/, '');
  if (url && !url.startsWith('http://') && !url.startsWith('https://')) {
    url = `https://${url}`;
  }
  return url;
}

const PUBLIC_PROFILE_COLUMNS =
  'id, username, company_name, hq_location, website_url, role, is_verified, verification_label, profile_pic, bio, skills, is_suspended, preferred_language, buyer_data, seller_data, created_at, updated_at';
const FULL_PROFILE_COLUMNS =
  'id, username, email, phone, company_name, company_phone, hq_location, registration_number, document_url, website_url, role, is_verified, verification_label, profile_pic, bio, skills, id_images, selfie_video, is_suspended, suspension_reason, preferred_language, team_members, buyer_data, seller_data, created_at, updated_at';

function isSupabaseServiceRoleKey(key: string): boolean {
  const trimmed = (key || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('sb_secret_')) return true;
  if (trimmed.startsWith('sb_publishable_')) return false;
  const parts = trimmed.split('.');
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
      return payload?.role === 'service_role';
    } catch {
      return false;
    }
  }
  return false;
}

function isPermissionDeniedError(err: any): boolean {
  if (!err) return false;
  return err.code === '42501' || /permission denied/i.test(String(err.message || ''));
}

const SUPABASE_URL = normalizeSupabaseUrl(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
);
const SUPABASE_SERVICE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const SUPABASE_KEY = (
  SUPABASE_SERVICE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim();
const SUPABASE_IS_SERVICE_ROLE = isSupabaseServiceRoleKey(SUPABASE_KEY);

let supabaseServiceKeyNoticeLogged = false;
let supabaseProfileWriteDenied = false;
let supabaseProfileReadDenied = false;

function logSupabaseServiceKeyNoticeOnce() {
  if (supabaseServiceKeyNoticeLogged) return;
  supabaseServiceKeyNoticeLogged = true;
  console.warn(
    '[Supabase Sync] SUPABASE_SERVICE_ROLE_KEY is missing or is an anon/publishable key. Server writes and private profile queries will stay in local storage until a valid service_role secret key is configured.'
  );
}

const pooledFetch = createPooledFetch();

export const supabaseServer: SupabaseClient | null =
  SUPABASE_URL && SUPABASE_KEY
    ? createSupabaseClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { fetch: pooledFetch },
      })
    : null;

let serviceSessionReady = false;
async function ensureServiceAuth() {
  if (!supabaseServer || serviceSessionReady) return;
  const email = (process.env.REPARA_SERVICE_EMAIL || '').trim();
  const password = (process.env.REPARA_SERVICE_PASSWORD || '').trim();
  if (!email || !password) {
    serviceSessionReady = true;
    return;
  }
  try {
    const { error } = await supabaseServer.auth.signInWithPassword({ email, password });
    if (error) {
      await supabaseServer.auth.signUp({ email, password });
    }
  } catch {
    // Silent fallback
  } finally {
    serviceSessionReady = true;
  }
}

// ==========================================
// 10. EXPRESS TYPES & AUTH MIDDLEWARES
// ==========================================
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      uid?: string;
      userRole?: string;
      isAdmin?: boolean;
    }
  }
}

async function resolveViewerFromRequest(
  req: express.Request
): Promise<{ uid?: string; role?: string; isAdmin: boolean }> {
  const token = getAuthTokenFromRequest(req);
  if (!token) {
    return { isAdmin: false };
  }

  const localSession = verifySessionToken(token);
  if (localSession) {
    return {
      uid: localSession.userId,
      role: localSession.role,
      isAdmin: localSession.role === 'admin',
    };
  }

  if (supabaseServer) {
    try {
      const {
        data: { user },
        error,
      } = await supabaseServer.auth.getUser(token);
      if (user && !error) {
        const { data: profile } = await supabaseServer
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .maybeSingle();
        const role = profile?.role || 'individual';
        const cookies = parseCookies(req);
        const admCookieSession = verifySessionToken(cookies.repara_admin_session);
        const hasAdminSession = Boolean(
          admCookieSession && admCookieSession.userId === user.id && admCookieSession.role === 'admin'
        );
        return {
          uid: user.id,
          role,
          isAdmin: role === 'admin' && hasAdminSession,
        };
      }
    } catch {}
  }

  return { isAdmin: false };
}

export const requireAuth: express.RequestHandler = async (req, res, next) => {
  try {
    const viewer = await resolveViewerFromRequest(req);
    if (!viewer.uid) {
      logSecurityEvent('MISSING_OR_INVALID_AUTH', { path: req.path }, req);
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }
    req.uid = viewer.uid;
    req.userRole = viewer.role;
    req.isAdmin = viewer.isAdmin;
    next();
  } catch {
    res.status(401).json({ error: 'Authentication failed.' });
  }
};

export const requireAdmin: express.RequestHandler = async (req, res, next) => {
  try {
    const viewer = await resolveViewerFromRequest(req);
    if (!viewer.uid) {
      logSecurityEvent('UNAUTHORIZED_ADMIN_NO_SESSION', { path: req.path }, req);
      res.status(403).json({ error: 'Access denied: Admin authorization required.' });
      return;
    }
    if (viewer.role !== 'admin' || !viewer.isAdmin) {
      logSecurityEvent('UNAUTHORIZED_ADMIN_WRONG_ROLE', { path: req.path, uid: viewer.uid }, req);
      res.status(403).json({ error: 'Access denied: Administrator permissions required.' });
      return;
    }
    req.uid = viewer.uid;
    req.userRole = 'admin';
    req.isAdmin = true;
    next();
  } catch {
    res.status(403).json({ error: 'Admin authorization failed.' });
  }
};

let resendRejectedKey: string | null = null;

function getNormalizedResendApiKey(): string | null {
  const raw = process.env.RESEND_API_KEY;
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^["']|["']$/g, '').trim();
  if (!cleaned) return null;
  // Ignore obvious placeholder values from .env.example
  if (/^(your_|replace_|example|changeme|placeholder)/i.test(cleaned)) return null;
  return cleaned;
}

function canSendResendEmail(): boolean {
  const apiKey = getNormalizedResendApiKey();
  return Boolean(apiKey && apiKey !== resendRejectedKey);
}

async function sendViaResend(to: string, subject: string, html: string) {
  const apiKey = getNormalizedResendApiKey();
  if (!apiKey) {
    return { success: false, skipped: true, reason: 'missing_api_key' };
  }
  if (apiKey === resendRejectedKey) {
    return { success: false, skipped: true, reason: 'invalid_api_key' };
  }
  const resend = new Resend(apiKey);
  const { data, error } = await resend.emails.send({
    from: 'Repara Notifications <onboarding@resend.dev>',
    to,
    subject,
    html,
  });
  if (error) {
    const errObj = typeof error === 'object' && error !== null ? (error as Record<string, any>) : null;
    const statusCode = Number(errObj?.statusCode || errObj?.status || 0);
    const errText = typeof error === 'string' ? error : JSON.stringify(error);
    if (statusCode === 401 || /api key is invalid/i.test(errText)) {
      if (resendRejectedKey !== apiKey) {
        resendRejectedKey = apiKey;
        console.info(
          '[Email] Skipping Resend notifications: RESEND_API_KEY was rejected (401 invalid API key). Update RESEND_API_KEY with a valid Resend key to enable email notifications.'
        );
      }
      return { success: false, skipped: true, reason: 'invalid_api_key' };
    }
    throw new Error(errText);
  }
  return { success: true, data };
}

// Helper: Resolve unified profile by id, username, email, or phone without N+1 queries
async function findMergedProfileById(userId: string): Promise<any | null> {
  const deletedSet = getDeletedUsers();
  if (deletedSet.has(userId)) return null;

  let sbData: any = null;
  if (supabaseServer && !supabaseProfileReadDenied) {
    await ensureServiceAuth();
    const selectCols = SUPABASE_IS_SERVICE_ROLE ? FULL_PROFILE_COLUMNS : PUBLIC_PROFILE_COLUMNS;
    const { data, error } = await (supabaseServer.from('profiles') as any)
      .select(selectCols)
      .eq('id', userId)
      .maybeSingle();
    if (error && isPermissionDeniedError(error)) {
      if (selectCols !== PUBLIC_PROFILE_COLUMNS) {
        const retry = await (supabaseServer.from('profiles') as any)
          .select(PUBLIC_PROFILE_COLUMNS)
          .eq('id', userId)
          .maybeSingle();
        if (!retry.error) sbData = retry.data;
        else if (isPermissionDeniedError(retry.error)) supabaseProfileReadDenied = true;
      } else {
        supabaseProfileReadDenied = true;
      }
    } else {
      sbData = data;
    }
  }

  if (DEMO_USER_IDS.has(userId)) return null;
  const stored = getStoredProfiles()[userId];
  const seed = DEFAULT_SEED_PROFILES.find((p) => p.id === userId);
  const overrides = getStoredVerifications();

  if (!sbData && !stored && !seed && !overrides[userId]) return null;
  if (isDemoAccount(sbData) || isDemoAccount(stored)) return null;

  let merged = {
    ...(seed || {}),
    ...(sbData || {}),
    ...(stored || {}),
    id: userId,
  };
  if (overrides[userId]) {
    merged = {
      ...merged,
      is_verified: overrides[userId].isVerified,
      verification_label: overrides[userId].verificationLabel,
      selfie_video: overrides[userId].isVerified ? '' : merged.selfie_video,
    };
  }
  return merged;
}

async function findProfileByIdentifier(identifier: string): Promise<any | null> {
  const clean = identifier.trim().toLowerCase();
  const cleanDigits = identifier.replace(/\D/g, '');
  const deletedSet = getDeletedUsers();

  const matchesProfile = (p: any) => {
    if (!p || !p.id || deletedSet.has(p.id) || isDemoAccount(p)) return false;
    if (p.id === identifier.trim()) return true;
    if ((p.username || '').toLowerCase() === clean) return true;
    if ((p.company_name || '').toLowerCase() === clean) return true;
    if ((p.email || '').toLowerCase() === clean) return true;
    if (cleanDigits.length >= 6) {
      const ph = (p.phone || '').replace(/\D/g, '');
      const cph = (p.company_phone || '').replace(/\D/g, '');
      if ((ph && (ph === cleanDigits || ph.endsWith(cleanDigits))) || (cph && (cph === cleanDigits || cph.endsWith(cleanDigits)))) {
        return true;
      }
    }
    return false;
  };

  // Check local stored profiles first
  const storedProfiles = getStoredProfiles();
  for (const [id, prof] of Object.entries(storedProfiles)) {
    const candidate = { id, ...prof };
    if (matchesProfile(candidate)) {
      return findMergedProfileById(id);
    }
  }

  // Targeted parameterized query against Supabase (requires service_role for email/phone lookup)
  if (supabaseServer && SUPABASE_IS_SERVICE_ROLE && !supabaseProfileReadDenied) {
    await ensureServiceAuth();
    const safeLike = identifier.trim().replace(/[^a-zA-Z0-9@._+\-\s]/g, '').slice(0, 128);
    if (safeLike) {
      const { data, error } = await supabaseServer
        .from('profiles')
        .select('id, username, email, phone, company_name, company_phone, role')
        .or(`username.ilike.${safeLike},company_name.ilike.${safeLike},email.ilike.${safeLike},phone.eq.${safeLike}`)
        .limit(5);
      if (error && isPermissionDeniedError(error)) {
        supabaseProfileReadDenied = true;
      }
      const matched = (data || []).find(matchesProfile);
      if (matched) {
        return findMergedProfileById(matched.id);
      }
    }
  }

  // Check default seeds (e.g. OCTOPUS INC admin)
  const seedMatch = DEFAULT_SEED_PROFILES.find(matchesProfile);
  if (seedMatch) {
    return findMergedProfileById(seedMatch.id);
  }

  return null;
}

function getAllProfilesMap(): Map<string, any> {
  const map = new Map<string, any>();
  const deletedSet = getDeletedUsers();
  const overrides = getStoredVerifications();
  const stored = getStoredProfiles();

  for (const seed of DEFAULT_SEED_PROFILES) {
    if (!deletedSet.has(seed.id) && !isDemoAccount(seed)) {
      map.set(seed.id, { ...seed });
    }
  }
  for (const [id, prof] of Object.entries(stored)) {
    if (!id || deletedSet.has(id) || isDemoAccount({ id, email: prof?.email })) continue;
    const prev = map.get(id) || {};
    map.set(id, { ...prev, ...prof, id });
  }
  for (const [id, ov] of Object.entries(overrides)) {
    const existing = map.get(id);
    if (existing) {
      map.set(id, {
        ...existing,
        is_verified: ov.isVerified,
        verification_label: ov.verificationLabel,
        selfie_video: ov.isVerified ? '' : existing.selfie_video,
      });
    }
  }
  return map;
}

// ==========================================
// 11. STARTUP ENVIRONMENT VALIDATION & ROUTING
// ==========================================
function validateEnvironmentOnStartup() {
  const isProd = process.env.NODE_ENV === 'production';

  // Detect any private keys accidentally placed under public VITE_ client env names
  const forbiddenPublicVars = [
    'VITE_GEMINI_API_KEY',
    'VITE_RESEND_API_KEY',
    'VITE_SUPABASE_SERVICE_ROLE_KEY',
    'VITE_ADMIN_PASSCODE',
    'VITE_ADMIN_PASSWORD',
    'VITE_WEBHOOK_SECRET',
    'VITE_JWT_SECRET',
    'VITE_SESSION_SECRET',
    'VITE_REPARA_SERVICE_PASSWORD',
  ].filter((name) => Boolean(process.env[name] && String(process.env[name]).trim()));

  if (forbiddenPublicVars.length > 0) {
    console.error(
      `[ENV SECURITY ERROR] Private server variables must NEVER use a VITE_ prefix: ${forbiddenPublicVars.join(', ')}. Rename them to server-only variables.`
    );
  }

  // Validate configured URL formats without printing values
  const urlChecks: Array<[string, string | undefined]> = [
    ['SUPABASE_URL', process.env.SUPABASE_URL],
    ['VITE_SUPABASE_URL', process.env.VITE_SUPABASE_URL],
    ['APP_URL', process.env.APP_URL],
  ];
  for (const [envName, rawVal] of urlChecks) {
    if (rawVal && rawVal.trim()) {
      const normalized = normalizeSupabaseUrl(rawVal);
      try {
        const parsed = new URL(normalized);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          console.error(`[ENV CONFIG ERROR] ${envName} must use http:// or https:// protocol.`);
        }
      } catch {
        console.error(`[ENV CONFIG ERROR] ${envName} is not a valid URL format.`);
      }
    }
  }

  const missingServerVars: string[] = [];
  if (!process.env.GEMINI_API_KEY?.trim()) missingServerVars.push('GEMINI_API_KEY');
  if (!SUPABASE_URL) missingServerVars.push('SUPABASE_URL');
  if (!SUPABASE_KEY || !SUPABASE_IS_SERVICE_ROLE) {
    missingServerVars.push('SUPABASE_SERVICE_ROLE_KEY');
  }
  if (!getAdminEnvPasscode()) missingServerVars.push('ADMIN_PASSCODE');
  if (!process.env.WEBHOOK_SECRET?.trim()) missingServerVars.push('WEBHOOK_SECRET');

  if (missingServerVars.length > 0) {
    const logger = isProd ? console.error : console.warn;
    logger(
      `[ENV VALIDATION] Missing environment variable(s): ${missingServerVars.join(', ')}. Set them in your local .env or deployment secrets (see .env.example).`
    );
  }

  const poolTelemetry = getPoolTelemetry();
  if (!poolTelemetry.regionAligned) {
    console.warn(
      `[LATENCY WARNING] App server region (${poolTelemetry.serverRegion}) differs from DB region (${poolTelemetry.dbRegion}). Co-locate servers with your database to minimize RTT.`
    );
  }
}

async function startServer() {
  validateEnvironmentOnStartup();
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // OpenTelemetry request tracing + Server-Timing + Brotli/Gzip compression + CDN/Browser static caching
  app.use(telemetryMiddleware());
  app.use(compressionMiddleware());
  app.use(staticAssetHeadersMiddleware());

  app.get('/healthz', (_req, res) => {
    res.json({ status: 'ok', pid: process.pid, uptimeSeconds: Math.round(process.uptime()) });
  });
  app.get('/readyz', (_req, res) => {
    res.json({
      status: 'ready',
      pid: process.pid,
      pool: getPoolTelemetry(),
      cacheBackend: cacheStore.stats.backend,
    });
  });

  // Enforce HTTPS in production
  app.use((req, res, next) => {
    if (
      process.env.NODE_ENV === 'production' &&
      req.headers['x-forwarded-proto'] &&
      req.headers['x-forwarded-proto'] !== 'https'
    ) {
      return res.redirect(301, `https://${req.headers.host}${req.url}`);
    }
    next();
  });

  // Security headers compatible with AI Studio preview iframe
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(self)');
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self' https: data: blob: 'unsafe-inline' 'unsafe-eval'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https:; style-src 'self' 'unsafe-inline' https:; img-src 'self' data: https: blob:; font-src 'self' https: data:; connect-src 'self' https: wss:; media-src 'self' https: data: blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self' https://*.google.com https://*.google.corp https://localhost.corp.google.com:* https://*.run.app https://*.aistudio.google.com;"
    );
    next();
  });

  // Fail-closed Webhook Receiver with Raw Body HMAC-SHA256 Signature & Replay Check
  app.post(
    '/api/webhooks/events',
    express.raw({ type: 'application/json', limit: '256kb' }),
    (req, res) => {
      const webhookSecret = (process.env.WEBHOOK_SECRET || '').trim();
      if (!webhookSecret) {
        logSecurityEvent('WEBHOOK_SECRET_NOT_CONFIGURED', { path: req.path }, req);
        return res.status(503).json({ error: 'Webhook verification secret not configured.' });
      }

      const rawSignature = String(req.headers['x-webhook-signature'] || '').trim();
      const rawTimestamp = String(req.headers['x-webhook-timestamp'] || '').trim();
      const tsNum = Number(rawTimestamp);
      const nowSec = Math.floor(Date.now() / 1000);

      if (!rawSignature || !rawTimestamp || Number.isNaN(tsNum) || Math.abs(nowSec - tsNum) > 300) {
        logSecurityEvent('WEBHOOK_SIGNATURE_OR_TIMESTAMP_INVALID', { path: req.path }, req);
        return res.status(401).json({ error: 'Invalid or expired webhook timestamp/signature.' });
      }

      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
      const signedPayload = `${rawTimestamp}.${rawBody.toString('utf8')}`;
      const expectedHex = crypto
        .createHmac('sha256', webhookSecret)
        .update(signedPayload)
        .digest('hex');

      const providedHex = rawSignature.replace(/^sha256=/i, '').toLowerCase();
      if (!/^[a-f0-9]{64}$/.test(providedHex)) {
        logSecurityEvent('WEBHOOK_SIGNATURE_FORMAT_INVALID', { path: req.path }, req);
        return res.status(401).json({ error: 'Invalid webhook signature.' });
      }

      const a = Buffer.from(providedHex, 'hex');
      const b = Buffer.from(expectedHex, 'hex');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        logSecurityEvent('WEBHOOK_SIGNATURE_MISMATCH', { path: req.path }, req);
        return res.status(401).json({ error: 'Webhook signature verification failed.' });
      }

      try {
        const event = rawBody.length > 0 ? JSON.parse(rawBody.toString('utf8')) : {};
        logSecurityEvent('WEBHOOK_EVENT_VERIFIED', { eventType: sanitizeString(event?.type || 'unknown', 60) }, req);
        return res.json({ received: true });
      } catch {
        return res.status(400).json({ error: 'Malformed webhook JSON payload.' });
      }
    }
  );

  // Block sensitive dotfiles, keys, configs, build bundles, & internal server files
  app.use((req, res, next) => {
    const p = req.path.toLowerCase();
    const isSensitive =
      p.startsWith('/.env') ||
      p.includes('/.git') ||
      p.includes('data_') ||
      p.endsWith('.sql') ||
      p.endsWith('.pem') ||
      p.endsWith('.key') ||
      p.endsWith('.p12') ||
      p.endsWith('.pfx') ||
      p.endsWith('.jks') ||
      p.endsWith('.keystore') ||
      p.endsWith('.crt') ||
      p.endsWith('.cer') ||
      p.endsWith('.secret') ||
      p.endsWith('.db') ||
      p.endsWith('.sqlite') ||
      p.endsWith('.sqlite3') ||
      p.endsWith('.log') ||
      p === '/server.ts' ||
      p === '/server.cjs' ||
      p === '/server.cjs.map' ||
      p === '/firebase-applet-config.json' ||
      p === '/package.json' ||
      p === '/package-lock.json' ||
      p === '/walkthrough.md' ||
      p.includes('service-account') ||
      p.includes('serviceaccount') ||
      p.includes('credentials');

    if (isSensitive) {
      logSecurityEvent('BLOCKED_SENSITIVE_FILE_REQUEST', { path: req.path }, req);
      return res.status(404).json({ error: 'Resource not found' });
    }
    next();
  });

  // Restrict CORS & Double-Submit / Origin CSRF Protection
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '');

    const isAllowedOrigin = (rawOrigin: string) => {
      try {
        const parsed = new URL(rawOrigin);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
        const originHost = parsed.hostname.toLowerCase();
        const serverHost = hostHeader.split(',')[0].trim().split(':')[0].toLowerCase();
        return (
          originHost === 'localhost' ||
          originHost === '127.0.0.1' ||
          (Boolean(serverHost) && originHost === serverHost) ||
          originHost.endsWith('.run.app') ||
          originHost.endsWith('.google.com') ||
          originHost.endsWith('.google.corp') ||
          originHost.endsWith('.aistudio.google.com')
        );
      } catch {
        return false;
      }
    };

    if (origin) {
      if (isAllowedOrigin(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type, Authorization, X-Requested-With, X-CSRF-Token'
        );
        res.setHeader('Access-Control-Allow-Credentials', 'true');
      } else if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method)) {
        logSecurityEvent('CSRF_CROSS_ORIGIN_MUTATION_REJECTED', { origin, path: req.path }, req);
        return res.status(403).json({ error: 'Cross-origin request rejected.' });
      }
    } else if (
      ['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method) &&
      req.headers.cookie &&
      req.headers.referer &&
      !isAllowedOrigin(req.headers.referer)
    ) {
      logSecurityEvent('CSRF_REFERER_REJECTED', { path: req.path }, req);
      return res.status(403).json({ error: 'Cross-origin referer rejected.' });
    }

    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }

    // Enforce Double-Submit CSRF Token for cookie-authenticated API mutations
    if (
      req.path.startsWith('/api/') &&
      req.path !== '/api/auth/logout' &&
      !req.path.startsWith('/api/webhooks/') &&
      ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)
    ) {
      const cookies = parseCookies(req);
      const hasSessionCookie = Boolean(cookies.repara_session || cookies.repara_admin_session);
      if (hasSessionCookie) {
        const csrfCookie = cookies.repara_csrf;
        const csrfHeader = String(req.headers['x-csrf-token'] || '').trim();
        const headerMatchesCookie =
          isValidSignedCsrfToken(csrfCookie) &&
          csrfHeader.length === csrfCookie.length &&
          crypto.timingSafeEqual(Buffer.from(csrfHeader, 'utf8'), Buffer.from(csrfCookie, 'utf8'));

        if (!headerMatchesCookie) {
          logSecurityEvent('CSRF_DOUBLE_SUBMIT_MISSING_OR_MISMATCH', { path: req.path }, req);
          return res.status(403).json({ error: 'CSRF validation failed. Please refresh and try again.' });
        }
      } else {
        // For unauthenticated form submissions, require JSON content-type or X-Requested-With to block cross-site HTML form POSTs
        const contentType = String(req.headers['content-type'] || '').toLowerCase();
        const xrw = String(req.headers['x-requested-with'] || '');
        if (!contentType.includes('application/json') && xrw !== 'XMLHttpRequest') {
          logSecurityEvent('CSRF_UNSAFE_CONTENT_TYPE_REJECTED', { path: req.path }, req);
          return res.status(403).json({ error: 'Unsupported request content type.' });
        }
      }
    }

    next();
  });

  const uploadJsonParser = express.json({ limit: '12mb' });
  app.use(['/api/uploads', '/api/auth/register', '/api/profile/update', '/api/gigs/save'], uploadJsonParser);
  app.use(express.json({ limit: '1mb' }));

  app.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err && (err.type === 'entity.too.large' || err.status === 413)) {
      res.status(413).json({ error: 'Uploaded file or request exceeds the maximum allowed size.' });
      return;
    }
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Malformed JSON request body.' });
      return;
    }
    next(err);
  });

  app.use((req, res, next) => {
    if (req.body && !checkPrototypePollution(req.body)) {
      logSecurityEvent('PROTOTYPE_POLLUTION_ATTEMPT', { path: req.path }, req);
      return res.status(400).json({ error: 'Malformed request payload.' });
    }
    next();
  });

  // ==========================================
  // 12. RATE LIMITERS
  // ==========================================
  const globalApiLimiter = rateLimit({
    windowMs: 60_000,
    max: 180,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      logSecurityEvent('GLOBAL_RATE_LIMIT_TRIPPED', { path: req.path }, req);
      res.status(429).json({ error: 'Too many requests. Please slow down.' });
    },
  });
  app.use('/api', globalApiLimiter);

  const chatLimiter = rateLimit({ windowMs: 60_000, max: 20, standardHeaders: true, legacyHeaders: false });
  const diagnoseLimiter = rateLimit({ windowMs: 60_000, max: 30, standardHeaders: true, legacyHeaders: false });
  const emailLimiter = rateLimit({ windowMs: 60_000, max: 10, standardHeaders: true, legacyHeaders: false });
  const smsLimiter = rateLimit({ windowMs: 15 * 60_000, max: 5, standardHeaders: true, legacyHeaders: false });
  const passwordResetLimiter = rateLimit({ windowMs: 15 * 60_000, max: 6, standardHeaders: true, legacyHeaders: false });
  const registerLimiter = rateLimit({ windowMs: 15 * 60_000, max: 15, standardHeaders: true, legacyHeaders: false });
  const writeSpamLimiter = rateLimit({ windowMs: 60_000, max: 30, standardHeaders: true, legacyHeaders: false });
  const uploadLimiter = rateLimit({
    windowMs: 60_000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      logSecurityEvent('UPLOAD_RATE_LIMIT_TRIPPED', { path: req.path }, req);
      res.status(429).json({ error: 'Too many uploads. Please wait a minute.' });
    },
  });

  // ==========================================
  // 12B. SECURE FILE UPLOAD & EXTERNAL DELIVERY
  // ==========================================
  app.post('/api/uploads', requireAuth, uploadLimiter, async (req, res) => {
    try {
      const { purpose, dataUri, fileName } = req.body || {};
      if (!isValidUploadPurpose(purpose)) {
        res.status(400).json({ error: 'Invalid upload category.' });
        return;
      }
      if (typeof dataUri !== 'string' || !dataUri.trim()) {
        res.status(400).json({ error: 'Missing file payload.' });
        return;
      }
      const ownerId = req.uid || 'anonymous';
      if (supabaseServer) {
        try {
          await ensureServiceAuth();
        } catch {
          // continue; fileStorage handles fallback safely
        }
      }
      const stored = await processDataUriAndStore({
        dataUri,
        purpose,
        ownerId,
        originalName: typeof fileName === 'string' ? fileName : undefined,
        supabase: supabaseServer,
      });
      res.json({
        success: true,
        ...stored,
        maxBytes: UPLOAD_POLICIES[purpose].maxBytes,
      });
    } catch (err: any) {
      const status = typeof err?.status === 'number' ? err.status : 400;
      res.status(status).json({ error: err?.message || 'Upload failed validation.' });
    }
  });

  app.get('/api/files/:scope/:fileName', async (req, res) => {
    try {
      const rawScope = getRouteParam(req.params.scope);
      const fileName = getRouteParam(req.params.fileName);
      if (rawScope !== 'media' && rawScope !== 'kyc') {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      const scope: UploadScope = rawScope;
      if (!RANDOM_FILE_NAME_RE.test(fileName)) {
        res.status(400).json({ error: 'Invalid file identifier.' });
        return;
      }

      if (scope === 'kyc') {
        const viewer = await resolveViewerFromRequest(req);
        if (!viewer?.uid) {
          res.status(401).json({ error: 'Authentication required to view private documents.' });
          return;
        }
        const meta = getKycFileMeta(fileName);
        if (!meta) {
          res.status(404).json({ error: 'Document not found.' });
          return;
        }
        if (!viewer.isAdmin && meta.ownerId !== viewer.uid) {
          logSecurityEvent('IDOR_KYC_FILE_ACCESS', { fileName, callerId: viewer.uid }, req);
          res.status(403).json({ error: 'Forbidden' });
          return;
        }
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');

        if (meta.storage === 'supabase' && supabaseServer) {
          await ensureServiceAuth();
          const signedUrl = await getSignedSupabaseKycUrl(supabaseServer, meta.ownerId, fileName, 120);
          if (signedUrl) {
            res.redirect(302, signedUrl);
            return;
          }
        }
      } else {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.setHeader('X-Content-Type-Options', 'nosniff');
      }

      const targetPath = resolveSafeExternalFilePath(scope, fileName);
      if (!targetPath || !fs.existsSync(targetPath)) {
        res.status(404).json({ error: 'File not found.' });
        return;
      }
      const mime = mimeForStoredFileName(fileName);
      res.setHeader('Content-Type', mime);
      if (mime === 'application/pdf') {
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      } else {
        res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
      }
      res.sendFile(targetPath);
    } catch {
      res.status(500).json({ error: 'Failed to retrieve file.' });
    }
  });
  const pinAuthLimiter = rateLimit({
    windowMs: 15 * 60_000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      logSecurityEvent('PIN_BRUTE_FORCE_THROTTLED', { path: req.path }, req);
      res.status(429).json({ error: 'Too many login attempts. Please wait 15 minutes.' });
    },
  });

  // Per-account + IP failed login throttle
  const loginFailureTracker = new Map<string, { count: number; resetAt: number }>();
  const getLoginAttemptKey = (req: express.Request, identifier: string) =>
    `${req.ip || 'unknown'}:${identifier.trim().toLowerCase()}`;

  function isAccountLoginThrottled(req: express.Request, identifier: string): boolean {
    const key = getLoginAttemptKey(req, identifier);
    const entry = loginFailureTracker.get(key);
    if (!entry) return false;
    if (Date.now() > entry.resetAt) {
      loginFailureTracker.delete(key);
      return false;
    }
    return entry.count >= 5;
  }

  function recordFailedLoginAttempt(req: express.Request, identifier: string) {
    const key = getLoginAttemptKey(req, identifier);
    const now = Date.now();
    const entry = loginFailureTracker.get(key);
    if (!entry || now > entry.resetAt) {
      loginFailureTracker.set(key, { count: 1, resetAt: now + 15 * 60_000 });
    } else {
      entry.count += 1;
    }
    if (loginFailureTracker.size > 2000) {
      for (const [k, v] of loginFailureTracker.entries()) {
        if (now > v.resetAt) loginFailureTracker.delete(k);
      }
    }
  }

  function clearFailedLoginAttempts(req: express.Request, identifier: string) {
    loginFailureTracker.delete(getLoginAttemptKey(req, identifier));
  }

  // ==========================================
  // 13. SESSION & AUTH ROUTES
  // ==========================================

  // Current authenticated session lookup (uses HttpOnly cookies or Bearer header + CSRF token)
  app.get('/api/auth/session', async (req, res) => {
    const csrfToken = ensureCsrfCookie(req, res);
    try {
      const viewer = await resolveViewerFromRequest(req);
      if (!viewer.uid) {
        return res.json({ authenticated: false, user: null, isAdmin: false, csrfToken });
      }
      const profile = await findMergedProfileById(viewer.uid);
      if (!profile) {
        return res.json({ authenticated: false, user: null, isAdmin: false, csrfToken });
      }
      const safeUser = projectProfile(profile, { uid: viewer.uid, isAdmin: viewer.isAdmin });
      res.json({
        authenticated: true,
        user: safeUser,
        isAdmin: viewer.isAdmin,
        csrfToken,
      });
    } catch {
      res.json({ authenticated: false, user: null, isAdmin: false, csrfToken });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = getAuthTokenFromRequest(req);
    if (token) revokeSessionToken(token);
    const cookies = parseCookies(req);
    if (cookies.repara_session) revokeSessionToken(cookies.repara_session);
    if (cookies.repara_admin_session) revokeSessionToken(cookies.repara_admin_session);
    clearSessionCookies(req, res);
    res.json({ success: true });
  });

  app.get('/api/auth/admin/setup-status', (_req, res) => {
    res.json({
      adminConfigured: isAdminConfigured(),
      envConfigured: Boolean(getAdminEnvPasscode()),
    });
  });

  // One-time first-run admin password setup (locks itself once claimed or when ADMIN_PASSCODE is set)
  app.post('/api/auth/admin/setup', pinAuthLimiter, async (req, res) => {
    try {
      const { username, password } = req.body || {};
      if (!verifyAntiSpam(req, res, [username])) return;

      if (isAdminConfigured()) {
        res.status(403).json({ error: 'Admin password is already configured. Please sign in.' });
        return;
      }

      if (!isNonEmptyString(password, 100) || password.trim().length < 6) {
        res.status(400).json({ error: 'Admin password must be at least 6 characters.' });
        return;
      }

      const desiredUsername = isNonEmptyString(username, 80)
        ? sanitizeString(username, 80)
        : getAdminExpectedUsername();
      if (!desiredUsername) {
        res.status(400).json({ error: 'Valid admin username is required.' });
        return;
      }

      saveStoredPin(ADMIN_USER_ID, password.trim(), [
        desiredUsername,
        'OCTOPUS INC',
        'octopus@repara.app',
      ]);

      const adminProfile = saveStoredProfile(ADMIN_USER_ID, {
        ...(DEFAULT_SEED_PROFILES[0] || {}),
        id: ADMIN_USER_ID,
        username: desiredUsername,
        role: 'admin',
        is_verified: true,
        verification_label: 'verified',
      });
      await syncProfileToSupabase(adminProfile);

      const adminToken = issueSessionToken(ADMIN_USER_ID, 'admin', desiredUsername);
      setSessionCookie(req, res, 'repara_admin_session', adminToken);
      setSessionCookie(req, res, 'repara_session', adminToken);
      const csrfToken = ensureCsrfCookie(req, res);
      logSecurityEvent('ADMIN_PASSWORD_CLAIMED', { userId: ADMIN_USER_ID }, req);

      res.json({
        success: true,
        user: projectProfile(adminProfile, { uid: ADMIN_USER_ID, isAdmin: true }),
        token: adminToken,
        adminToken,
        csrfToken,
      });
    } catch (e) {
      console.error('Admin setup error:', e instanceof Error ? e.message : 'Error');
      res.status(500).json({ error: 'Failed to configure admin password.' });
    }
  });

  // Register individual or business user (authoritative server creation + scrypt PIN + HttpOnly cookie)
  app.post('/api/auth/register', registerLimiter, async (req, res) => {
    try {
      const {
        role,
        username,
        phone,
        email,
        password,
        companyName,
        companyPhone,
        hqLocation,
        registrationNumber,
        documentUrl,
        idImages,
        websiteUrl,
        preferredLanguage,
      } = req.body || {};

      if (!verifyAntiSpam(req, res, [username, companyName, hqLocation, websiteUrl])) return;

      const safeRole = role === 'business' ? 'business' : 'individual';
      if (!isNonEmptyString(password, 100) || password.trim().length < 4) {
        res.status(400).json({ error: 'Password / PIN must be at least 4 characters.' });
        return;
      }
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Valid email address is required.' });
        return;
      }
      if (websiteUrl && !isSafeHttpUrl(websiteUrl)) {
        res.status(400).json({ error: 'Website URL must use https:// or http://.' });
        return;
      }
      if (documentUrl && !isSafeMediaUrl(documentUrl, { allowPdf: true, allowVideo: false })) {
        res.status(400).json({ error: 'Invalid document attachment format or disallowed file signature.' });
        return;
      }
      let safeIdImages = { front: '', back: '' };
      if (idImages && typeof idImages === 'object') {
        if (idImages.front && !isSafeMediaUrl(idImages.front, { allowPdf: false, allowVideo: false })) {
          res.status(400).json({ error: 'Invalid front ID image format or signature.' });
          return;
        }
        if (idImages.back && !isSafeMediaUrl(idImages.back, { allowPdf: false, allowVideo: false })) {
          res.status(400).json({ error: 'Invalid back ID image format or signature.' });
          return;
        }
        safeIdImages = {
          front: typeof idImages.front === 'string' ? idImages.front.trim() : '',
          back: typeof idImages.back === 'string' ? idImages.back.trim() : '',
        };
      }

      const displayName =
        safeRole === 'business'
          ? sanitizeString(companyName || username, 100)
          : sanitizeString(username, 100);
      if (!displayName) {
        res.status(400).json({ error: 'Username or company name is required.' });
        return;
      }
      if (displayName.toLowerCase() === 'octopus inc') {
        res.status(403).json({ error: 'Reserved system identifier.' });
        return;
      }

      // Check existing account collision
      const existingByName = await findProfileByIdentifier(displayName);
      const existingByEmail = await findProfileByIdentifier(email.trim().toLowerCase());
      if (existingByName || existingByEmail) {
        res.status(409).json({ error: 'An account with this name or email already exists.' });
        return;
      }

      const normalizedEmail = email.trim().toLowerCase();
      const safePhone = sanitizeString(phone || companyPhone || '', 50);
      const safeCompanyPhone = safeRole === 'business' ? sanitizeString(companyPhone || phone || '', 50) : '';
      const safeHqLocation = sanitizeString(hqLocation || '', 120);
      const safeRegistrationNumber = sanitizeString(registrationNumber || '', 80);
      const safeWebsiteUrl = sanitizeString(websiteUrl || '', 250);
      const safePreferredLanguage = preferredLanguage === 'fr' ? 'fr' : 'en';

      let userId: string = crypto.randomUUID();

      if (supabaseServer) {
        try {
          const { data: authRes, error: authErr } = await supabaseServer.auth.signUp({
            email: normalizedEmail,
            password: password.trim(),
            options: {
              data: {
                username: displayName,
                display_name: displayName,
                role: safeRole,
                phone: safePhone,
                company_name: safeRole === 'business' ? displayName : '',
                company_phone: safeCompanyPhone,
                hq_location: safeHqLocation,
                registration_number: safeRegistrationNumber,
                website_url: safeWebsiteUrl,
                preferred_language: safePreferredLanguage,
              },
            },
          });
          if (authErr) {
            console.warn('[Supabase Auth] signUp notice:', authErr.message);
          }
          if (authRes?.user?.id) {
            userId = authRes.user.id;
          }
        } catch (authExc) {
          console.warn('[Supabase Auth] signUp exception:', authExc instanceof Error ? authExc.message : 'Auth error');
        }
      }

      // Store uploaded business doc & CEO ID images externally (validated, resaved, random UUID names)
      let storedDocumentUrl = '';
      if (typeof documentUrl === 'string' && documentUrl.trim()) {
        const trimmedDoc = documentUrl.trim();
        if (trimmedDoc.startsWith('data:')) {
          const stored = await processDataUriAndStore({
            dataUri: trimmedDoc,
            purpose: 'business_doc',
            ownerId: userId,
            supabase: supabaseServer,
          });
          storedDocumentUrl = stored.url;
        } else if (isSafeMediaUrl(trimmedDoc, { allowPdf: true, allowVideo: false })) {
          storedDocumentUrl = trimmedDoc;
        }
      }
      const storedIdImages = { front: '', back: '' };
      if (safeIdImages.front) {
        if (safeIdImages.front.startsWith('data:')) {
          const stored = await processDataUriAndStore({
            dataUri: safeIdImages.front,
            purpose: 'kyc_id',
            ownerId: userId,
            supabase: supabaseServer,
          });
          storedIdImages.front = stored.url;
        } else if (isSafeMediaUrl(safeIdImages.front, { allowPdf: false, allowVideo: false })) {
          storedIdImages.front = safeIdImages.front;
        }
      }
      if (safeIdImages.back) {
        if (safeIdImages.back.startsWith('data:')) {
          const stored = await processDataUriAndStore({
            dataUri: safeIdImages.back,
            purpose: 'kyc_id',
            ownerId: userId,
            supabase: supabaseServer,
          });
          storedIdImages.back = stored.url;
        } else if (isSafeMediaUrl(safeIdImages.back, { allowPdf: false, allowVideo: false })) {
          storedIdImages.back = safeIdImages.back;
        }
      }

      const profileRecord = buildSupabaseProfilePayload(
        {
          id: userId,
          username: displayName,
          email: normalizedEmail,
          phone: safePhone,
          role: safeRole,
          is_verified: false,
          verification_label: 'not verified',
          profile_pic: `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=5C3A24&color=FAF3E7`,
          bio: '',
          skills: [],
          id_images: storedIdImages,
          selfie_video: '',
          preferred_language: safePreferredLanguage,
          company_name: safeRole === 'business' ? displayName : '',
          company_phone: safeCompanyPhone,
          hq_location: safeHqLocation,
          registration_number: safeRegistrationNumber,
          document_url: storedDocumentUrl,
          website_url: safeWebsiteUrl,
          team_members: [],
          buyer_data: { orders: [] },
          seller_data: { gigs: [], ratings: [] },
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        userId
      );

      saveStoredPin(userId, password.trim(), [
        displayName,
        profileRecord.email,
        profileRecord.phone,
        profileRecord.company_phone,
      ]);
      saveStoredProfile(userId, profileRecord);
      await cacheStore.invalidatePrefix('users:');

      await syncProfileToSupabase(profileRecord);

      const token = issueSessionToken(userId, safeRole, displayName, true);
      setSessionCookie(req, res, 'repara_session', token);
      const csrfToken = ensureCsrfCookie(req, res);
      logSecurityEvent('USER_REGISTERED', { userId, role: safeRole }, req);

      res.json({
        success: true,
        user: projectProfile(profileRecord, { uid: userId, isAdmin: false }),
        token,
        csrfToken,
      });
    } catch (e: any) {
      if (typeof e?.status === 'number' && e.status >= 400 && e.status < 500) {
        res.status(e.status).json({ error: e.message || 'Invalid uploaded file.' });
        return;
      }
      console.error('Register error:', e instanceof Error ? e.message : 'Registration error');
      res.status(500).json({ error: 'Registration failed. Please try again.' });
    }
  });

  // Unified Login / PIN verification (Admin authenticates with username + scrypt/env password)
  async function handlePinOrPasswordLogin(req: express.Request, res: express.Response) {
    try {
      const { identifier, pin, password } = req.body || {};
      const secret = typeof pin === 'string' && pin ? pin : password;
      if (!verifyAntiSpam(req, res, [identifier])) return;

      if (!isNonEmptyString(identifier, 254) || !isNonEmptyString(secret, 100)) {
        res.status(400).json({ error: 'Missing identifier or passcode.' });
        return;
      }

      const cleanId = identifier.trim();
      if (isAccountLoginThrottled(req, cleanId)) {
        logSecurityEvent('ACCOUNT_LOGIN_THROTTLED', { identifier: sanitizeString(cleanId, 60) }, req);
        res.status(429).json({ error: 'Too many failed login attempts for this account. Please wait 15 minutes.' });
        return;
      }

      const adminIdMatched = isAdminLoginIdentifier(cleanId);
      const profile = adminIdMatched
        ? (await findMergedProfileById(ADMIN_USER_ID)) || DEFAULT_SEED_PROFILES[0]
        : await findProfileByIdentifier(cleanId);

      if (profile?.role === 'admin' || profile?.id === ADMIN_USER_ID || adminIdMatched) {
        if (!isAdminConfigured()) {
          res.status(403).json({
            error: 'Admin password is not configured yet. Please complete first-run Admin setup.',
            requiresAdminSetup: true,
          });
          return;
        }
        if (!verifyAdminCredentials(cleanId, secret.trim())) {
          recordFailedLoginAttempt(req, cleanId);
          logSecurityEvent('FAILED_ADMIN_LOGIN_ATTEMPT', { identifier: sanitizeString(cleanId, 60) }, req);
          res.status(401).json({ error: 'Invalid admin username or password.' });
          return;
        }
        clearFailedLoginAttempts(req, cleanId);
        const adminProfile = profile || DEFAULT_SEED_PROFILES[0];
        const adminToken = issueSessionToken(
          adminProfile.id,
          'admin',
          adminProfile.username || getAdminExpectedUsername()
        );
        setSessionCookie(req, res, 'repara_admin_session', adminToken);
        setSessionCookie(req, res, 'repara_session', adminToken);
        const csrfToken = ensureCsrfCookie(req, res);
        logSecurityEvent('ADMIN_LOGIN_SUCCESS', { userId: adminProfile.id }, req);

        res.json({
          success: true,
          user: projectProfile(adminProfile, { uid: adminProfile.id, isAdmin: true }),
          token: adminToken,
          adminToken,
          csrfToken,
        });
        return;
      }

      let verified = false;

      if (profile) {
        if (
          checkStoredPin(cleanId, secret.trim()) ||
          checkStoredPin(profile.id, secret.trim()) ||
          (profile.username && checkStoredPin(profile.username, secret.trim()))
        ) {
          verified = true;
        }
      } else {
        verified = checkStoredPin(cleanId, secret.trim());
      }

      // Supabase email/password fallback for non-admin users who registered before local PIN sync
      if (!verified && supabaseServer && profile?.email && SUPABASE_URL && SUPABASE_KEY) {
        try {
          const authCheckClient = createSupabaseClient(SUPABASE_URL, SUPABASE_KEY, {
            auth: { persistSession: false, autoRefreshToken: false },
          });
          const { data: sbAuth, error: sbErr } = await authCheckClient.auth.signInWithPassword({
            email: profile.email,
            password: secret.trim(),
          });
          if (!sbErr && sbAuth?.user) {
            verified = true;
            saveStoredPin(profile.id, secret.trim(), [
              profile.username,
              profile.email,
              profile.phone,
            ]);
          }
        } catch {}
      }

      if (!verified || !profile) {
        recordFailedLoginAttempt(req, cleanId);
        logSecurityEvent('FAILED_LOGIN_ATTEMPT', { identifier: sanitizeString(cleanId, 60) }, req);
        res.status(401).json({ error: 'Invalid credentials or passcode.' });
        return;
      }

      clearFailedLoginAttempts(req, cleanId);
      const token = issueSessionToken(profile.id, profile.role || 'individual', profile.username, true);
      setSessionCookie(req, res, 'repara_session', token);
      const csrfToken = ensureCsrfCookie(req, res);
      logSecurityEvent('SUCCESSFUL_USER_LOGIN', { userId: profile.id, role: profile.role }, req);

      res.json({
        success: true,
        requiresTwoFactor: false,
        user: projectProfile(profile, { uid: profile.id, isAdmin: false }),
        token,
        csrfToken,
      });
    } catch (e) {
      console.error('Login error:', e instanceof Error ? e.message : 'Login error');
      res.status(500).json({ error: 'Authentication failed.' });
    }
  }

  app.post('/api/auth/verify-pin', pinAuthLimiter, handlePinOrPasswordLogin);
  app.post('/api/auth/login', pinAuthLimiter, handlePinOrPasswordLogin);

  // 1. Request PIN Reset (NEVER exposes code or raw phone in HTTP response!)
  app.post('/api/auth/request-pin-reset', passwordResetLimiter, async (req, res) => {
    try {
      const { identifier, username, email, phone } = req.body || {};
      if (!verifyAntiSpam(req, res, [identifier, username, email, phone])) return;

      const targetQuery = sanitizeString(identifier || username || email || phone || '', 100);
      if (!targetQuery) {
        res.status(400).json({ error: 'Please enter your username, email, or phone number.' });
        return;
      }

      const profile = await findProfileByIdentifier(targetQuery);
      if (!profile) {
        logSecurityEvent('PIN_RESET_USER_NOT_FOUND', { query: targetQuery }, req);
        res.status(404).json({ error: 'No account found matching this identifier.' });
        return;
      }
      if (profile.role === 'admin' || profile.id === ADMIN_USER_ID) {
        res.status(403).json({
          error: 'Admin password cannot be reset via standard user PIN reset.',
        });
        return;
      }

      const code = String(crypto.randomInt(100000, 999999));
      const targetPhone = profile.phone || profile.company_phone || '';
      const targetEmail = profile.email || '';

      savePendingReset(profile.id, {
        userId: profile.id,
        code,
        expiresAt: Date.now() + 15 * 60 * 1000,
        attempts: 0,
        phone: targetPhone,
        email: targetEmail,
        username: profile.username || profile.company_name || 'User',
      });

      let deliveryChannel: 'email' | 'masked_notification' = 'masked_notification';
      if (targetEmail && process.env.RESEND_API_KEY) {
        backgroundQueue.enqueue('reset-email', () =>
          sendViaResend(
            targetEmail,
            'Repara PIN Reset Verification Code',
            `<h2>PIN Reset Request</h2><p>Hello <b>${escapeHtml(profile.username || 'User')}</b>,</p><p>Your 6-digit verification code is: <strong style="font-size:20px;letter-spacing:3px;">${escapeHtml(code)}</strong></p><p>This code expires in 15 minutes.</p>`
          )
        );
        deliveryChannel = 'email';
      }

      logSecurityEvent('PIN_RESET_REQUESTED', { userId: profile.id, channel: deliveryChannel }, req);

      const maskedContact = targetEmail ? maskEmail(targetEmail) : maskPhone(targetPhone);
      res.json({
        success: true,
        userId: profile.id,
        username: profile.username || profile.company_name || 'Account',
        maskedPhone: maskedContact || '••••',
        maskedContact: maskedContact || '••••',
        deliveryChannel,
        expiresInMinutes: 15,
        message: 'A 6-digit verification code has been dispatched and expires in 15 minutes.',
      });
    } catch (e) {
      console.error('Request PIN reset error:', e instanceof Error ? e.message : 'Reset error');
      res.status(500).json({ error: 'Failed to process PIN reset request.' });
    }
  });

  // 2. Verify code and set new PIN / password
  app.post('/api/auth/verify-and-reset-pin', passwordResetLimiter, async (req, res) => {
    try {
      const { userId, code, newPin } = req.body || {};
      if (!verifyAntiSpam(req, res, [])) return;
      if (!isNonEmptyString(userId, 128) || !isNonEmptyString(code, 12) || !isNonEmptyString(newPin, 100)) {
        res.status(400).json({ error: 'Missing required parameters (userId, code, newPin).' });
        return;
      }
      if (userId === ADMIN_USER_ID) {
        res.status(403).json({ error: 'Admin password cannot be reset via standard user PIN reset.' });
        return;
      }

      const trimmedPin = newPin.trim();
      if (trimmedPin.length < 4) {
        res.status(400).json({ error: 'PIN / Password must be at least 4 characters/digits.' });
        return;
      }

      const resets = getPendingResets();
      const pending = resets[userId];
      if (!pending) {
        res.status(400).json({ error: 'No active reset request found. Please request a new code.' });
        return;
      }

      if (Date.now() > pending.expiresAt) {
        delete resets[userId];
        writeJsonFile(PENDING_RESETS_FILE, resets);
        res.status(400).json({ error: 'Verification code has expired. Please request a new code.' });
        return;
      }

      pending.attempts = (pending.attempts || 0) + 1;
      if (pending.attempts > 3) {
        delete resets[userId];
        writeJsonFile(PENDING_RESETS_FILE, resets);
        logSecurityEvent('RESET_CODE_MAX_ATTEMPTS_EXCEEDED', { userId }, req);
        res.status(400).json({ error: 'Too many incorrect code attempts. Reset code invalidated.' });
        return;
      }

      const codeBuf = Buffer.from(pending.code);
      const submittedBuf = Buffer.from(code.trim());
      const codeMatch = codeBuf.length === submittedBuf.length && crypto.timingSafeEqual(codeBuf, submittedBuf);

      if (!codeMatch) {
        writeJsonFile(PENDING_RESETS_FILE, resets);
        res.status(400).json({ error: `Invalid verification code. ${4 - pending.attempts} attempts remaining.` });
        return;
      }

      saveStoredPin(userId, trimmedPin, [pending.username, pending.email, pending.phone]);
      delete resets[userId];
      writeJsonFile(PENDING_RESETS_FILE, resets);

      logSecurityEvent('PIN_RESET_COMPLETED', { userId }, req);
      res.json({ success: true, message: 'Your PIN has been updated successfully!' });
    } catch (e) {
      console.error('Verify and reset PIN error:', e instanceof Error ? e.message : 'Reset error');
      res.status(500).json({ error: 'Failed to reset PIN.' });
    }
  });

  // ==========================================
  // 14. COMMUNICATIONS & AUTHORIZED NOTIFICATIONS
  // ==========================================
  app.post('/api/send-email', requireAuth, emailLimiter, async (req, res) => {
    try {
      const { to, subject, text, html } = req.body || {};
      if (!verifyAntiSpam(req, res, [subject, text])) return;
      if (!isValidEmail(to) || !isNonEmptyString(subject, 200)) {
        res.status(400).json({ error: 'Invalid email payload.' });
        return;
      }
      if (!req.isAdmin) {
        const callerProfile = await findMergedProfileById(req.uid!);
        const callerEmail = (callerProfile?.email || '').trim().toLowerCase();
        if (!callerEmail || callerEmail !== to.trim().toLowerCase()) {
          logSecurityEvent('BOLA_EMAIL_RELAY_BLOCKED', { uid: req.uid, path: req.path }, req);
          res.status(403).json({ error: 'Forbidden: You may only send verification emails to your own address.' });
          return;
        }
      }
      // Escape plain body to prevent raw HTML relay abuse and offload to async background queue
      const safeBody = isNonEmptyString(text, 5000)
        ? `<p>${escapeHtml(text)}</p>`
        : `<p>${escapeHtml(sanitizeString(String(html || ''), 5000))}</p>`;
      const jobId = backgroundQueue.enqueue('send-email', () =>
        sendViaResend(to, sanitizeString(subject, 200), safeBody)
      );
      res.status(202).json({ success: true, queued: true, jobId });
    } catch {
      res.status(500).json({ error: 'Failed to send email.' });
    }
  });

  app.post('/api/send-sms', requireAuth, smsLimiter, async (req, res) => {
    try {
      const { to, message } = req.body || {};
      if (!verifyAntiSpam(req, res, [message])) return;
      if (!isNonEmptyString(to, 32) || !isNonEmptyString(message, 500)) {
        res.status(400).json({ error: 'Invalid SMS payload.' });
        return;
      }
      if (!req.isAdmin) {
        const callerProfile = await findMergedProfileById(req.uid!);
        const callerDigits = String(callerProfile?.phone || callerProfile?.company_phone || '').replace(/\D/g, '');
        const targetDigits = String(to).replace(/\D/g, '');
        if (!callerDigits || callerDigits !== targetDigits) {
          logSecurityEvent('BOLA_SMS_RELAY_BLOCKED', { uid: req.uid, path: req.path }, req);
          res.status(403).json({ error: 'Forbidden: You may only dispatch SMS notices to your own verified phone.' });
          return;
        }
      }
      const safeMessage = sanitizeString(message, 500);
      res.json({ success: true, message: `Verification notice queued for ${maskPhone(to)}`, previewLength: safeMessage.length });
    } catch {
      res.status(500).json({ error: 'Failed to send SMS.' });
    }
  });

  app.post('/api/notify-order-update', requireAuth, emailLimiter, async (req, res) => {
    try {
      const { orderId, status } = req.body || {};
      if (!isNonEmptyString(orderId, 100) || !['delivered', 'completed'].includes(status)) {
        res.status(400).json({ error: 'Invalid payload.' });
        return;
      }

      let orderWithParticipants: any = null;
      if (supabaseServer) {
        await ensureServiceAuth();
        const { data } = await supabaseServer
          .from('orders')
          .select(
            'id, buyer_id, seller_id, status, buyer:profiles!orders_buyer_id_fkey(id, username, company_name, email), seller:profiles!orders_seller_id_fkey(id, username, company_name, email)'
          )
          .eq('id', orderId)
          .maybeSingle();
        orderWithParticipants = data;
      }

      if (!orderWithParticipants) {
        const localOrders = readJsonFile<Record<string, any>>(ORDERS_FILE, {});
        const ord = localOrders[orderId];
        if (ord) {
          const profilesMap = getAllProfilesMap();
          orderWithParticipants = {
            ...ord,
            buyer: profilesMap.get(ord.buyer_id),
            seller: profilesMap.get(ord.seller_id),
          };
        }
      }

      if (!orderWithParticipants) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      if (
        req.uid !== orderWithParticipants.buyer_id &&
        req.uid !== orderWithParticipants.seller_id &&
        !req.isAdmin
      ) {
        logSecurityEvent('UNAUTHORIZED_ORDER_NOTIFY_ATTEMPT', { orderId, uid: req.uid }, req);
        res.status(403).json({ error: 'Not a party to this order.' });
        return;
      }

      const buyerName = escapeHtml(
        orderWithParticipants.buyer?.username || orderWithParticipants.buyer?.company_name || 'The buyer'
      );
      const sellerName = escapeHtml(
        orderWithParticipants.seller?.username || orderWithParticipants.seller?.company_name || 'The specialist'
      );
      const buyerEmail = orderWithParticipants.buyer?.email || '';
      const sellerEmail = orderWithParticipants.seller?.email || '';

      let toEmail = '';
      let subject = '';
      let html = '';

      if (status === 'delivered' && buyerEmail) {
        toEmail = buyerEmail;
        subject = `Order Delivered - ${sanitizeString(orderId, 60)}`;
        html = `<h2>Your order has been marked as delivered</h2><p>Specialist <b>${sellerName}</b> has marked your order as delivered. Please review and confirm.</p>`;
      } else if (status === 'completed' && sellerEmail) {
        toEmail = sellerEmail;
        subject = `Order Completed - ${sanitizeString(orderId, 60)}`;
        html = `<h2>Your order has been completed!</h2><p><b>${buyerName}</b> confirmed the delivery and completed the order.</p>`;
      }

      if (toEmail && canSendResendEmail()) {
        backgroundQueue.enqueue('order-notify-email', () => sendViaResend(toEmail, subject, html));
      }
      res.json({ success: true, queued: Boolean(toEmail && canSendResendEmail()) });
    } catch {
      res.status(500).json({ error: 'Internal order notification error.' });
    }
  });

  // ==========================================
  // 15. PROFILES & USER DATA (PII/KYC SCRUBBED FOR NON-OWNERS)
  // ==========================================
  app.get('/api/users', async (req, res) => {
    try {
      const viewer = await resolveViewerFromRequest(req);
      const { page, limit, hasExplicitPagination } = parsePagination(req, 30, 100);
      const searchQ = String(req.query.search || '').trim().toLowerCase();
      const roleFilter = String(req.query.role || '').trim().toLowerCase();
      const canUsePublicCache = !viewer.isAdmin && !viewer.uid && !searchQ && !roleFilter;
      const cacheKey = 'users:public:v1';

      let users: any[] | null = null;
      if (canUsePublicCache) {
        const cached = await cacheStore.get<any[]>(cacheKey);
        if (cached.hit && cached.value) {
          res.setHeader('X-Cache', `HIT (${cached.source})`);
          users = cached.value;
        }
      }

      if (!users) {
        res.setHeader('X-Cache', 'MISS');
        const deletedSet = getDeletedUsers();
        const overrides = getStoredVerifications();
        const storedProfiles = getStoredProfiles();
        const profilesMap = new Map<string, any>();

        for (const seed of DEFAULT_SEED_PROFILES) {
          if (!deletedSet.has(seed.id) && !isDemoAccount(seed) && seed.role !== 'admin') {
            profilesMap.set(seed.id, { ...seed });
          }
        }

        if (supabaseServer && !supabaseProfileReadDenied) {
          await ensureServiceAuth();
          const useFullCols = viewer.isAdmin && SUPABASE_IS_SERVICE_ROLE;
          const columns = useFullCols ? FULL_PROFILE_COLUMNS : PUBLIC_PROFILE_COLUMNS;

          let { data, error } = await (supabaseServer.from('profiles') as any).select(columns);
          if (error && isPermissionDeniedError(error)) {
            if (columns !== PUBLIC_PROFILE_COLUMNS) {
              const retry = await (supabaseServer.from('profiles') as any).select(PUBLIC_PROFILE_COLUMNS);
              data = retry.data;
              error = retry.error;
            }
            if (error && isPermissionDeniedError(error)) {
              supabaseProfileReadDenied = true;
              console.warn(
                'Supabase /api/users query warning: permission denied for table profiles. Re-run supabase_schema.sql in Supabase SQL Editor and verify SUPABASE_SERVICE_ROLE_KEY.'
              );
            }
          } else if (error) {
            console.warn('Supabase /api/users query warning:', error.message);
          }

          for (const u of data || []) {
            if (!u || !u.id || deletedSet.has(u.id) || isDemoAccount(u)) continue;
            if (u.email && String(u.email).endsWith('@repara.internal')) continue;
            profilesMap.set(u.id, { ...(profilesMap.get(u.id) || {}), ...u });
          }
        }

        for (const [id, stored] of Object.entries(storedProfiles)) {
          if (!id || deletedSet.has(id) || isDemoAccount({ id, email: stored?.email })) continue;
          if (stored.email && String(stored.email).endsWith('@repara.internal')) continue;
          profilesMap.set(id, { ...(profilesMap.get(id) || {}), ...stored, id });
        }

        users = Array.from(profilesMap.values()).map((u) => {
          let merged = u;
          if (overrides[u.id]) {
            merged = {
              ...u,
              is_verified: overrides[u.id].isVerified,
              verification_label: overrides[u.id].verificationLabel,
              selfie_video: overrides[u.id].isVerified ? '' : u.selfie_video,
            };
          }
          return projectProfile(merged, { uid: viewer.uid, isAdmin: viewer.isAdmin });
        });

        if (canUsePublicCache) {
          await cacheStore.set(cacheKey, users, 45);
        }
      }

      let filtered = users;
      if (roleFilter) {
        filtered = filtered.filter((u) => String(u.role || '').toLowerCase() === roleFilter);
      }
      if (searchQ) {
        filtered = filtered.filter(
          (u) =>
            String(u.username || '').toLowerCase().includes(searchQ) ||
            String(u.company_name || '').toLowerCase().includes(searchQ) ||
            String(u.hq_location || '').toLowerCase().includes(searchQ)
        );
      }

      if (hasExplicitPagination) {
        const paged = paginateArray(filtered, page, limit);
        return res.json({ users: paged.items, pagination: paged.pagination });
      }
      res.json({ users: filtered, pagination: paginateArray(filtered, 1, Math.max(1, filtered.length)).pagination });
    } catch (err) {
      console.error('Failed to get users:', err instanceof Error ? err.message : 'Query error');
      res.json({ users: [], pagination: { page: 1, limit: 30, total: 0, totalPages: 1, hasMore: false } });
    }
  });

  app.get('/api/profile/:userId', async (req, res) => {
    try {
      const userId = getRouteParam(req.params.userId);
      if (!isValidSafeId(userId)) {
        res.status(400).json({ error: 'Invalid user identifier.' });
        return;
      }
      const viewer = await resolveViewerFromRequest(req);
      const merged = await findMergedProfileById(userId);
      if (!merged) {
        res.status(404).json({ error: 'User not found' });
        return;
      }
      res.json({ user: projectProfile(merged, { uid: viewer.uid, isAdmin: viewer.isAdmin }) });
    } catch {
      res.status(500).json({ error: 'Failed to get profile' });
    }
  });

  // Profile update (STRICT Auth + Ownership Check + Spam Guard + Field Whitelisting)
  app.post('/api/profile/update', requireAuth, writeSpamLimiter, async (req, res) => {
    try {
      const { userId, data } = req.body || {};
      if (!isNonEmptyString(userId, 128) || !data || typeof data !== 'object') {
        res.status(400).json({ error: 'Invalid profile update request.' });
        return;
      }
      if (!verifyAntiSpam(req, res, [data.username, data.bio, data.companyName, data.hqLocation])) return;

      if (req.uid !== userId && !req.isAdmin) {
        logSecurityEvent('IDOR_PROFILE_UPDATE_ATTEMPT', { targetId: userId, callerId: req.uid }, req);
        res.status(403).json({ error: "Forbidden: You cannot modify another user's profile." });
        return;
      }

      const existingProfile = await findMergedProfileById(userId);
      const supabaseUpdates: Record<string, any> = {};
      if (data.username !== undefined) {
        const cleanU = sanitizeString(data.username, 100);
        if (cleanU.toLowerCase() === 'octopus inc' && !req.isAdmin) {
          res.status(403).json({ error: 'Reserved username.' });
          return;
        }
        supabaseUpdates.username = cleanU;
      }
      if (data.phone !== undefined) supabaseUpdates.phone = sanitizeString(data.phone, 50);
      if (data.email !== undefined && isValidEmail(data.email)) supabaseUpdates.email = data.email.trim().toLowerCase();

      const nextPic = data.profilePic !== undefined ? data.profilePic : data.profile_pic;
      if (nextPic !== undefined) {
        const trimmedPic = String(nextPic || '').trim();
        if (trimmedPic.startsWith('data:')) {
          const stored = await processDataUriAndStore({
            dataUri: trimmedPic,
            purpose: 'avatar',
            ownerId: userId,
            supabase: supabaseServer,
          });
          supabaseUpdates.profile_pic = stored.url;
        } else {
          if (trimmedPic && !isSafeMediaUrl(trimmedPic, { allowPdf: false, allowVideo: false })) {
            res.status(400).json({ error: 'Invalid profile picture format or file signature.' });
            return;
          }
          supabaseUpdates.profile_pic = trimmedPic;
        }
      }
      if (data.bio !== undefined) supabaseUpdates.bio = sanitizeString(data.bio, 1000);
      if (data.skills !== undefined) {
        supabaseUpdates.skills = Array.isArray(data.skills)
          ? data.skills.map((s: any) => sanitizeString(String(s), 50)).filter(Boolean).slice(0, 20)
          : [];
      }
      if (data.preferredLanguage !== undefined || data.preferred_language !== undefined) {
        const lang = data.preferredLanguage ?? data.preferred_language;
        supabaseUpdates.preferred_language = lang === 'fr' ? 'fr' : 'en';
      }
      if (data.companyName !== undefined || data.company_name !== undefined) {
        supabaseUpdates.company_name = sanitizeString(data.companyName ?? data.company_name, 100);
      }
      if (data.companyPhone !== undefined || data.company_phone !== undefined) {
        supabaseUpdates.company_phone = sanitizeString(data.companyPhone ?? data.company_phone, 50);
      }
      if (data.hqLocation !== undefined || data.hq_location !== undefined) {
        supabaseUpdates.hq_location = sanitizeString(data.hqLocation ?? data.hq_location, 120);
      }
      if (data.websiteUrl !== undefined || data.website_url !== undefined) {
        const rawUrl = String(data.websiteUrl ?? data.website_url ?? '').trim();
        if (rawUrl && !isSafeHttpUrl(rawUrl)) {
          res.status(400).json({ error: 'Website URL must use https:// or http://.' });
          return;
        }
        supabaseUpdates.website_url = sanitizeString(rawUrl, 250);
      }
      if (data.registrationNumber !== undefined || data.registration_number !== undefined) {
        supabaseUpdates.registration_number = sanitizeString(
          data.registrationNumber ?? data.registration_number,
          80
        );
      }
      if (data.documentUrl !== undefined || data.document_url !== undefined) {
        const docUrl = data.documentUrl ?? data.document_url;
        const trimmedDoc = typeof docUrl === 'string' ? docUrl.trim() : '';
        if (trimmedDoc.startsWith('data:')) {
          const stored = await processDataUriAndStore({
            dataUri: trimmedDoc,
            purpose: 'business_doc',
            ownerId: userId,
            supabase: supabaseServer,
          });
          supabaseUpdates.document_url = stored.url;
        } else {
          if (trimmedDoc && !isSafeMediaUrl(trimmedDoc, { allowPdf: true, allowVideo: false })) {
            res.status(400).json({ error: 'Invalid verification document format or signature.' });
            return;
          }
          supabaseUpdates.document_url = trimmedDoc;
        }
      }
      if (data.idImages !== undefined || data.id_images !== undefined) {
        const imgs = data.idImages ?? data.id_images;
        if (imgs && typeof imgs === 'object') {
          let front = imgs.front ? String(imgs.front).trim() : '';
          let back = imgs.back ? String(imgs.back).trim() : '';
          if (front.startsWith('data:')) {
            const stored = await processDataUriAndStore({
              dataUri: front,
              purpose: 'kyc_id',
              ownerId: userId,
              supabase: supabaseServer,
            });
            front = stored.url;
          } else if (front && !isSafeMediaUrl(front, { allowPdf: false, allowVideo: false })) {
            res.status(400).json({ error: 'Invalid front ID image format or signature.' });
            return;
          }
          if (back.startsWith('data:')) {
            const stored = await processDataUriAndStore({
              dataUri: back,
              purpose: 'kyc_id',
              ownerId: userId,
              supabase: supabaseServer,
            });
            back = stored.url;
          } else if (back && !isSafeMediaUrl(back, { allowPdf: false, allowVideo: false })) {
            res.status(400).json({ error: 'Invalid back ID image format or signature.' });
            return;
          }
          supabaseUpdates.id_images = { front, back };
        }
      }
      if (data.selfieVideo !== undefined || data.selfie_video !== undefined) {
        const vid = data.selfieVideo ?? data.selfie_video;
        const trimmedVid = vid ? String(vid).trim() : '';
        if (trimmedVid.startsWith('data:')) {
          const stored = await processDataUriAndStore({
            dataUri: trimmedVid,
            purpose: 'selfie_video',
            ownerId: userId,
            supabase: supabaseServer,
          });
          supabaseUpdates.selfie_video = stored.url;
        } else {
          if (trimmedVid && !isSafeMediaUrl(trimmedVid, { allowPdf: false, allowVideo: true })) {
            res.status(400).json({ error: 'Invalid biometric video format or signature.' });
            return;
          }
          supabaseUpdates.selfie_video = trimmedVid;
        }
      }
      if (data.teamMembers !== undefined || data.team_members !== undefined) {
        const rawMembers = data.teamMembers ?? data.team_members;
        if (Array.isArray(rawMembers)) {
          supabaseUpdates.team_members = rawMembers
            .filter((m: any) => m && isValidEmail(m.email))
            .slice(0, 25)
            .map((m: any) => ({
              email: m.email.trim().toLowerCase(),
              role: m.role === 'Editor' ? 'Editor' : 'Viewer',
            }));
        }
      }

      // Allow non-privileged verification submission ONLY transitioning to 'pending' (never self-verifying!)
      if (data.verificationLabel === 'pending' || data.verification_label === 'pending') {
        supabaseUpdates.verification_label = 'pending';
        supabaseUpdates.is_verified = false;
        saveStoredVerification(userId, false, 'pending');
      }
      if (req.isAdmin) {
        if (data.isVerified !== undefined) supabaseUpdates.is_verified = Boolean(data.isVerified);
        if (data.verificationLabel !== undefined && ['not verified', 'pending', 'verified', 'rejected'].includes(data.verificationLabel)) {
          supabaseUpdates.verification_label = data.verificationLabel;
        }
      }

      supabaseUpdates.updated_at = new Date().toISOString();

      if (data.password && typeof data.password === 'string' && data.password.trim().length >= 4) {
        saveStoredPin(userId, data.password.trim(), [
          supabaseUpdates.username || existingProfile?.username || '',
          supabaseUpdates.company_name || existingProfile?.company_name || '',
          supabaseUpdates.email || existingProfile?.email || '',
          supabaseUpdates.phone || existingProfile?.phone || '',
          supabaseUpdates.company_phone || existingProfile?.company_phone || '',
        ]);
      }

      const savedStored = saveStoredProfile(userId, {
        ...(existingProfile || {}),
        ...supabaseUpdates,
        id: userId,
      });

      const previousUsername = String(existingProfile?.username || existingProfile?.company_name || '').trim();
      await syncProfileToSupabase(savedStored, { previousUsername });

      const finalUser = projectProfile(savedStored, { uid: req.uid, isAdmin: req.isAdmin });
      await Promise.all([
        cacheStore.invalidatePrefix('users:'),
        cacheStore.invalidatePrefix('gigs:'),
      ]);
      res.json({ success: true, user: finalUser });
    } catch (err: any) {
      if (typeof err?.status === 'number' && err.status >= 400 && err.status < 500) {
        res.status(err.status).json({ error: err.message || 'Invalid uploaded file.' });
        return;
      }
      console.error('Failed to update profile:', err instanceof Error ? err.message : 'Profile update error');
      res.status(500).json({ error: 'Failed to update profile.' });
    }
  });

  // ==========================================
  // 16. ADMIN ROUTES (LOCKED BEHIND requireAdmin)
  // ==========================================
  app.post('/api/admin/verify-user', requireAdmin, writeSpamLimiter, async (req, res) => {
    try {
      const { userId, status } = req.body || {};
      if (!isNonEmptyString(userId, 128) || !['verified', 'not verified', 'pending', 'rejected'].includes(status)) {
        res.status(400).json({ error: 'Invalid verification parameters.' });
        return;
      }

      const isVerified = status === 'verified';
      saveStoredVerification(userId, isVerified, status);
      const existing = await findMergedProfileById(userId);
      if (isVerified && existing?.selfie_video) {
        await deleteStoredFileByUrl(existing.selfie_video, userId, supabaseServer);
      }
      const savedVerified = saveStoredProfile(userId, {
        ...(existing || {}),
        id: userId,
        verification_label: status,
        is_verified: isVerified,
        updated_at: new Date().toISOString(),
        ...(isVerified ? { selfie_video: '' } : {}),
      });

      if (supabaseServer) {
        await syncProfileToSupabase(savedVerified);
        const { error: notifErr } = await supabaseServer.from('notifications').insert({
          id: 'notif_' + Date.now(),
          user_id: userId,
          type: 'system',
          text_en: isVerified
            ? 'Congratulations! Your account has received the Golden Tick verification.'
            : status === 'rejected'
            ? 'Your verification request was rejected. You can review your details and try again.'
            : 'Your account verification status was updated to: ' + status,
          text_fr: isVerified
            ? 'Félicitations ! Votre compte a reçu la coche dorée de vérification.'
            : status === 'rejected'
            ? 'Votre demande de vérification a été rejetée. Vous pouvez revoir vos pièces et réessayer.'
            : 'Le statut de vérification de votre compte a été mis à jour: ' + status,
          timestamp: new Date().toISOString(),
          is_read: false,
        });
        if (notifErr) {
          console.warn('[Supabase Sync] Verification notification warning:', notifErr.message);
        }
      }

      logSecurityEvent('ADMIN_VERIFIED_USER', { targetUserId: userId, status }, req);
      await Promise.all([cacheStore.invalidatePrefix('users:'), cacheStore.invalidatePrefix('gigs:')]);
      res.json({ success: true, userId, status, isVerified });
    } catch {
      res.status(500).json({ error: 'Failed to update verification status.' });
    }
  });

  app.post('/api/admin/suspend-user', requireAdmin, writeSpamLimiter, async (req, res) => {
    try {
      const { userId, isSuspended, reason } = req.body || {};
      if (!isNonEmptyString(userId, 128)) {
        res.status(400).json({ error: 'Invalid parameters.' });
        return;
      }
      const cleanReason = sanitizeString(reason || '', 300);
      saveStoredProfile(userId, {
        is_suspended: Boolean(isSuspended),
        suspension_reason: cleanReason,
      });
      if (supabaseServer) {
        await ensureServiceAuth();
        const { error: suspErr } = await supabaseServer
          .from('profiles')
          .update({ is_suspended: Boolean(isSuspended), suspension_reason: cleanReason, updated_at: new Date().toISOString() })
          .eq('id', userId);
        if (suspErr) {
          console.warn('[Supabase Sync] Suspend user warning:', suspErr.message);
        }
      }
      logSecurityEvent('ADMIN_SUSPENDED_USER', { targetUserId: userId, isSuspended }, req);
      await Promise.all([cacheStore.invalidatePrefix('users:'), cacheStore.invalidatePrefix('gigs:')]);
      res.json({ success: true });
    } catch {
      res.status(500).json({ error: 'Failed to update suspension status.' });
    }
  });

  app.post('/api/admin/delete-user', requireAdmin, writeSpamLimiter, async (req, res) => {
    try {
      const { userId } = req.body || {};
      if (!isNonEmptyString(userId, 128)) {
        res.status(400).json({ error: 'Invalid parameters.' });
        return;
      }
      if (userId === ADMIN_USER_ID) {
        res.status(400).json({ error: 'Cannot delete primary admin account.' });
        return;
      }
      addDeletedUser(userId);
      if (supabaseServer) {
        await ensureServiceAuth();
        await supabaseServer.from('gigs').delete().eq('seller_id', userId);
        await supabaseServer.from('username_index').delete().eq('uid', userId);
        const { error: delErr } = await supabaseServer.from('profiles').delete().eq('id', userId);
        if (delErr) {
          console.warn('[Supabase Sync] Delete user warning:', delErr.message);
        }
      }
      logSecurityEvent('ADMIN_DELETED_USER', { targetUserId: userId }, req);
      await Promise.all([cacheStore.invalidatePrefix('users:'), cacheStore.invalidatePrefix('gigs:')]);
      res.json({ success: true });
    } catch {
      res.status(500).json({ error: 'Failed to delete user.' });
    }
  });

  app.post('/api/admin/delete-gig', requireAdmin, writeSpamLimiter, async (req, res) => {
    try {
      const { gigId } = req.body || {};
      if (!isNonEmptyString(gigId, 128)) {
        res.status(400).json({ error: 'Invalid gig ID.' });
        return;
      }
      addDeletedGig(gigId);
      deleteStoredGig(gigId);
      if (supabaseServer) {
        await ensureServiceAuth();
        await supabaseServer.from('gigs').delete().eq('id', gigId);
      }
      logSecurityEvent('ADMIN_DELETED_GIG', { gigId }, req);
      await cacheStore.invalidatePrefix('gigs:');
      res.json({ success: true });
    } catch {
      res.status(500).json({ error: 'Failed to delete gig.' });
    }
  });

  app.get('/api/admin/all-gigs', requireAdmin, async (req, res) => {
    try {
      const gigs = await fetchJoinedGigs();
      const { page, limit, hasExplicitPagination } = parsePagination(req, 30, 100);
      if (hasExplicitPagination) {
        const paged = paginateArray(gigs, page, limit);
        return res.json({ gigs: paged.items, pagination: paged.pagination });
      }
      res.json({ gigs, pagination: paginateArray(gigs, 1, Math.max(1, gigs.length)).pagination });
    } catch {
      res.status(500).json({ error: 'Failed to fetch gigs.' });
    }
  });

  // ==========================================
  // 17. GIGS MANAGEMENT WITH RELATIONAL JOINS (ZERO N+1!)
  // ==========================================
  async function fetchJoinedGigs() {
    const deletedGigs = getDeletedGigs();
    const deletedUsers = getDeletedUsers();
    const storedGigs = getStoredGigs();
    const profilesMap = getAllProfilesMap();
    const gigsMap = new Map<string, any>();

    if (supabaseServer) {
      await ensureServiceAuth();
      const { data, error } = await supabaseServer
        .from('gigs')
        .select(
          'id, seller_id, gig_type, title_en, title_fr, category_en, category_fr, description_en, description_fr, packages, media, media_url, media_type, price, service_radius, reviews, created_at, updated_at, seller:profiles!gigs_seller_id_fkey(id, username, company_name, profile_pic, hq_location, bio, skills, website_url, role, is_verified, verification_label, is_suspended, created_at)'
        );
      if (error) console.warn('Supabase joined gigs warning:', error.message);

      for (const g of data || []) {
        if (!g || !g.id || deletedGigs.has(String(g.id)) || isDemoGig(g)) continue;
        if (g.seller_id && deletedUsers.has(String(g.seller_id))) continue;
        const localSeller = profilesMap.get(String(g.seller_id));
        const joinedSeller = g.seller || localSeller;
        gigsMap.set(String(g.id), {
          ...g,
          seller: projectSellerSummary({ ...(joinedSeller || {}), ...(localSeller || {}) }),
        });
      }
    }

    for (const [id, g] of Object.entries(storedGigs)) {
      if (!g || !id || deletedGigs.has(String(id)) || isDemoGig({ id, seller_id: g.seller_id })) continue;
      if (g.seller_id && deletedUsers.has(String(g.seller_id))) continue;
      const existing = gigsMap.get(id);
      const sellerRow = existing?.seller || profilesMap.get(String(g.seller_id));
      gigsMap.set(id, {
        ...(existing || {}),
        ...g,
        seller: sellerRow ? projectSellerSummary(sellerRow) : existing?.seller,
      });
    }

    return Array.from(gigsMap.values());
  }

  app.get('/api/gigs', async (req, res) => {
    try {
      const { page, limit, hasExplicitPagination } = parsePagination(req, 24, 100);
      const searchQ = String(req.query.search || '').trim().toLowerCase();
      const categoryQ = String(req.query.category || '').trim().toLowerCase();
      const cacheKey = 'gigs:all:v1';

      let gigs: any[] | null = null;
      const cached = await cacheStore.get<any[]>(cacheKey);
      if (cached.hit && cached.value) {
        res.setHeader('X-Cache', `HIT (${cached.source})`);
        gigs = cached.value;
      } else {
        res.setHeader('X-Cache', 'MISS');
        gigs = await fetchJoinedGigs();
        await cacheStore.set(cacheKey, gigs, 45);
      }

      let filtered = gigs;
      if (categoryQ) {
        filtered = filtered.filter(
          (g) =>
            String(g.category_en || '').toLowerCase().includes(categoryQ) ||
            String(g.category_fr || '').toLowerCase().includes(categoryQ)
        );
      }
      if (searchQ) {
        filtered = filtered.filter(
          (g) =>
            String(g.title_en || '').toLowerCase().includes(searchQ) ||
            String(g.title_fr || '').toLowerCase().includes(searchQ) ||
            String(g.description_en || '').toLowerCase().includes(searchQ) ||
            String(g.description_fr || '').toLowerCase().includes(searchQ) ||
            String(g.seller?.username || '').toLowerCase().includes(searchQ)
        );
      }

      if (hasExplicitPagination) {
        const paged = paginateArray(filtered, page, limit);
        return res.json({ gigs: paged.items, pagination: paged.pagination });
      }
      res.json({ gigs: filtered, pagination: paginateArray(filtered, 1, Math.max(1, filtered.length)).pagination });
    } catch {
      res.json({ gigs: [], pagination: paginateArray([], 1, 24).pagination });
    }
  });

  app.post('/api/gigs/save', requireAuth, writeSpamLimiter, async (req, res) => {
    try {
      const { gig, gigId, updates } = req.body || {};
      const targetId = (gig && gig.id) || gigId;
      if (!isNonEmptyString(targetId, 128)) {
        res.status(400).json({ error: 'Invalid gig ID' });
        return;
      }

      if (
        !verifyAntiSpam(req, res, [
          gig?.title_en ?? updates?.title_en,
          gig?.title_fr ?? updates?.title_fr,
          gig?.description_en ?? updates?.description_en,
          gig?.description_fr ?? updates?.description_fr,
        ])
      ) {
        return;
      }

      let existingStored = getStoredGigs()[targetId] || {};
      if (!existingStored.seller_id && supabaseServer) {
        const { data } = await supabaseServer.from('gigs').select('seller_id').eq('id', targetId).maybeSingle();
        if (data) existingStored = { ...existingStored, ...data };
      }

      const sellerId = (gig && gig.sellerId) || (updates && updates.sellerId) || existingStored.seller_id || req.uid;
      if (existingStored.seller_id && existingStored.seller_id !== req.uid && !req.isAdmin) {
        logSecurityEvent('IDOR_GIG_SAVE_ATTEMPT', { targetGigId: targetId, callerId: req.uid }, req);
        res.status(403).json({ error: "Forbidden: You cannot modify another user's gig." });
        return;
      }
      if (sellerId !== req.uid && !req.isAdmin) {
        logSecurityEvent('IDOR_GIG_SELLER_SPOOF', { targetGigId: targetId, callerId: req.uid, sellerId }, req);
        res.status(403).json({ error: 'Forbidden: Cannot create a gig under another user ID.' });
        return;
      }

      let mediaUrl = (gig && gig.mediaUrl) || (updates && updates.mediaUrl);
      if (typeof mediaUrl === 'string' && mediaUrl.trim().startsWith('data:')) {
        const trimmedMedia = mediaUrl.trim();
        const isVideoData = /^data:video\//i.test(trimmedMedia);
        const stored = await processDataUriAndStore({
          dataUri: trimmedMedia,
          purpose: isVideoData ? 'gig_video' : 'gig_image',
          ownerId: sellerId,
          supabase: supabaseServer,
        });
        mediaUrl = stored.url;
      } else if (mediaUrl && !isSafeMediaUrl(mediaUrl, { allowPdf: false, allowVideo: true })) {
        res.status(400).json({ error: 'Invalid gig media format or file signature.' });
        return;
      }

      const rawPrice =
        gig && gig.price !== undefined
          ? Number(gig.price)
          : updates && updates.price !== undefined
          ? Number(updates.price)
          : undefined;
      const safePrice =
        rawPrice !== undefined && !isNaN(rawPrice) && rawPrice >= 0
          ? Math.min(rawPrice, 10_000_000)
          : undefined;

      const payload: Record<string, any> = {
        ...existingStored,
        id: targetId,
        seller_id: sellerId,
        gig_type: (gig && gig.gig_type) || existingStored.gig_type || 'local',
        title_en: sanitizeString((gig && gig.title_en) ?? (updates && updates.title_en) ?? existingStored.title_en ?? '', 150),
        title_fr: sanitizeString((gig && gig.title_fr) ?? (updates && updates.title_fr) ?? existingStored.title_fr ?? '', 150),
        category_en: sanitizeString((gig && gig.category_en) ?? (updates && updates.category_en) ?? existingStored.category_en ?? '', 60),
        category_fr: sanitizeString((gig && gig.category_fr) ?? (updates && updates.category_fr) ?? existingStored.category_fr ?? '', 60),
        description_en: sanitizeString((gig && gig.description_en) ?? (updates && updates.description_en) ?? existingStored.description_en ?? '', 2000),
        description_fr: sanitizeString((gig && gig.description_fr) ?? (updates && updates.description_fr) ?? existingStored.description_fr ?? '', 2000),
        service_radius: Number((gig && (gig.size ?? gig.service_radius)) ?? (updates && (updates.size ?? updates.service_radius)) ?? existingStored.service_radius ?? 10),
        updated_at: new Date().toISOString(),
      };

      if (safePrice !== undefined) {
        payload.price = safePrice;
        payload.packages = [
          {
            tier: 'basic',
            price: safePrice,
            name_en: 'Standard',
            name_fr: 'Standard',
            revisions: 1,
            deliveryDays: 3,
            description_en: '',
            description_fr: '',
          },
        ];
      } else if (gig && Array.isArray(gig.packages)) {
        payload.packages = gig.packages.map((pkg: any) => ({
          ...pkg,
          price: Math.max(0, Number(pkg.price) || 0),
        }));
      }

      const mediaType = (gig && gig.mediaType) || (updates && updates.mediaType) || existingStored.media_type || 'image';
      if (mediaUrl) {
        payload.media_url = mediaUrl;
        payload.media_type = mediaType === 'video' ? 'video' : 'image';
        payload.media = [{ url: mediaUrl, type: payload.media_type }];
      }

      if (gig && gig.reviews) {
        payload.reviews = gig.reviews;
      } else if (!payload.reviews) {
        payload.reviews = existingStored.reviews || [];
      }
      if (!payload.created_at) {
        payload.created_at = (gig && gig.createdAt) || new Date().toISOString();
      }

      const sourceLocale = req.body?.sourceLocale === 'fr' ? 'fr' : 'en';
      const shouldTranslate =
        Boolean(req.body?.autoTranslate) || needsBilingualTranslation(payload);

      if (shouldTranslate && process.env.GEMINI_API_KEY) {
        try {
          const translatedMap = await translateGigsWithGemini([
            {
              id: targetId,
              title_en: payload.title_en,
              title_fr: payload.title_fr,
              description_en: payload.description_en,
              description_fr: payload.description_fr,
              category_en: payload.category_en,
              category_fr: payload.category_fr,
              sourceLocale,
            },
          ]);
          const translated = translatedMap.get(targetId);
          if (translated) {
            payload.title_en = translated.title_en;
            payload.title_fr = translated.title_fr;
            payload.description_en = translated.description_en;
            payload.description_fr = translated.description_fr;
            if (translated.category_en) payload.category_en = translated.category_en;
            if (translated.category_fr) payload.category_fr = translated.category_fr;
          }
        } catch (trErr) {
          const msg = trErr instanceof Error ? trErr.message : 'Translation error';
          if (trErr instanceof TranslationConfigError && trErr.status === 503) {
            console.info('Auto-translation during gig save deferred:', msg);
          } else {
            console.warn('Auto-translation during gig save deferred:', msg);
          }
        }
      }

      const saved = saveStoredGig(targetId, payload);
      if (supabaseServer) {
        try {
          await ensureServiceAuth();
          await supabaseServer.from('gigs').upsert(payload);
        } catch {}
      }
      await cacheStore.invalidatePrefix('gigs:');

      res.json({ success: true, gig: saved || payload });
    } catch (err: any) {
      if (typeof err?.status === 'number' && err.status >= 400 && err.status < 500) {
        res.status(err.status).json({ error: err.message || 'Invalid uploaded media.' });
        return;
      }
      console.error('Failed to save gig:', err instanceof Error ? err.message : 'Save gig error');
      res.status(500).json({ error: 'Failed to save gig.' });
    }
  });

  app.post('/api/gigs/delete', requireAuth, writeSpamLimiter, async (req, res) => {
    try {
      const { gigId } = req.body || {};
      if (!isNonEmptyString(gigId, 128)) {
        res.status(400).json({ error: 'Invalid gig ID.' });
        return;
      }

      let ownerId = getStoredGigs()[gigId]?.seller_id;
      if (!ownerId && supabaseServer) {
        const { data } = await supabaseServer.from('gigs').select('seller_id').eq('id', gigId).maybeSingle();
        ownerId = data?.seller_id;
      }

      if (ownerId && ownerId !== req.uid && !req.isAdmin) {
        logSecurityEvent('IDOR_GIG_DELETE_ATTEMPT', { gigId, callerId: req.uid, ownerId }, req);
        res.status(403).json({ error: "Forbidden: You cannot delete another user's gig." });
        return;
      }

      addDeletedGig(gigId);
      deleteStoredGig(gigId);
      if (supabaseServer) {
        await ensureServiceAuth();
        await supabaseServer.from('gigs').delete().eq('id', gigId);
      }
      await cacheStore.invalidatePrefix('gigs:');
      res.json({ success: true });
    } catch {
      res.status(500).json({ error: 'Failed to delete gig.' });
    }
  });

  // ==========================================
  // 18. ORDERS, MESSAGES, REVIEWS, NOTIFICATIONS & FOLDERS (ALL JOINED, ZERO N+1!)
  // ==========================================
  // Real-time Server-Sent Events stream for order progress updates (scoped strictly to authenticated user)
  app.get('/api/orders/stream', requireAuth, (req, res) => {
    if (!req.uid) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    subscribeOrderEvents(req.uid, req, res);
  });

  app.get('/api/orders/user/:userId', requireAuth, async (req, res) => {
    try {
      const userId = getRouteParam(req.params.userId);
      if (!isValidSafeId(userId)) {
        res.status(400).json({ error: 'Invalid user identifier.' });
        return;
      }
      if (req.uid !== userId && !req.isAdmin) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }

      const ordersMap = new Map<string, any>();
      const profilesMap = getAllProfilesMap();

      if (supabaseServer) {
        await ensureServiceAuth();
        const { data } = await supabaseServer
          .from('orders')
          .select(
            'id, buyer_id, seller_id, gig_id, status, is_buyer_confirmed, expected_delivery_time, price, package_tier, package_name_en, package_name_fr, delivery_days, created_at, completed_at, buyer:profiles!orders_buyer_id_fkey(id, username, company_name), seller:profiles!orders_seller_id_fkey(id, username, company_name), gig:gigs!orders_gig_id_fkey(id, title_en, title_fr, media, media_url, price, packages)'
          )
          .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`);
        for (const o of data || []) {
          ordersMap.set(o.id, o);
        }
      }

      const localOrders = readJsonFile<Record<string, any>>(ORDERS_FILE, {});
      for (const [id, o] of Object.entries(localOrders)) {
        if (o && (o.buyer_id === userId || o.seller_id === userId)) {
          ordersMap.set(id, { ...(ordersMap.get(id) || {}), ...o });
        }
      }

      const gigsMap = new Map(Object.entries(getStoredGigs()));
      const result = Array.from(ordersMap.values())
        .map((o: any) => {
          const buyer = o.buyer || profilesMap.get(o.buyer_id);
          const seller = o.seller || profilesMap.get(o.seller_id);
          const gig = o.gig || gigsMap.get(o.gig_id);
          return {
            id: o.id,
            buyerId: o.buyer_id,
            sellerId: o.seller_id,
            gigId: o.gig_id,
            status: o.status,
            isBuyerConfirmed: Boolean(o.is_buyer_confirmed),
            expectedDeliveryTime: o.expected_delivery_time,
            createdAt: o.created_at,
            acceptedAt: o.accepted_at,
            deliveredAt: o.delivered_at,
            completedAt: o.completed_at,
            updatedAt: o.updated_at,
            price: Number(o.price || gig?.price || 5000),
            buyerName: buyer?.username || buyer?.company_name || '',
            sellerName: seller?.username || seller?.company_name || '',
            gigTitleEn: gig?.title_en || o.package_name_en || '',
            gigTitleFr: gig?.title_fr || o.package_name_fr || '',
            gigMediaUrl: gig?.media_url || gig?.media?.[0]?.url || '',
            gigPrice: Number(gig?.price || o.price || 5000),
          };
        })
        .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

      const { page, limit, hasExplicitPagination } = parsePagination(req, 25, 100);
      if (hasExplicitPagination) {
        const paged = paginateArray(result, page, limit);
        return res.json({ orders: paged.items, pagination: paged.pagination });
      }
      res.json({ orders: result, pagination: paginateArray(result, 1, Math.max(1, result.length)).pagination });
    } catch {
      res.status(500).json({ error: 'Failed to load orders.' });
    }
  });

  app.post('/api/orders/create', requireAuth, writeSpamLimiter, async (req, res) => {
    try {
      const {
        buyerId,
        sellerId,
        gigId,
        packageTier = 'basic',
        requestedPrice,
        expectedDeliveryTime,
      } = req.body || {};

      if (!verifyAntiSpam(req, res, [])) return;
      if (!isNonEmptyString(buyerId, 128) || !isNonEmptyString(sellerId, 128) || !isNonEmptyString(gigId, 128)) {
        res.status(400).json({ error: 'Missing required order parameters.' });
        return;
      }
      if (req.uid !== buyerId && !req.isAdmin) {
        logSecurityEvent('IDOR_ORDER_CREATE_ATTEMPT', { buyerId, callerId: req.uid }, req);
        res.status(403).json({ error: 'Forbidden: Cannot create order as another buyer.' });
        return;
      }

      const storedGigs = getStoredGigs();
      let gig = storedGigs[gigId];
      if (!gig && supabaseServer) {
        await ensureServiceAuth();
        const { data } = await supabaseServer.from('gigs').select('id, seller_id, price, packages').eq('id', gigId).maybeSingle();
        gig = data;
      }
      if (!gig) {
        res.status(404).json({ error: 'Gig not found.' });
        return;
      }

      const authoritativeSellerId = String(gig.seller_id || '').trim();
      if (!authoritativeSellerId || sellerId !== authoritativeSellerId) {
        logSecurityEvent(
          'BOLA_ORDER_SELLER_MISMATCH',
          { buyerId, gigId, suppliedSellerId: sellerId, authoritativeSellerId },
          req
        );
        res.status(403).json({ error: 'Order seller does not match the owner of the selected service.' });
        return;
      }
      if (buyerId === authoritativeSellerId && !req.isAdmin) {
        res.status(400).json({ error: 'You cannot place an order on your own service listing.' });
        return;
      }

      let authoritativePrice = 5000;
      let matchedPackageNameEn = 'Standard Service';
      let matchedPackageNameFr = 'Service Standard';
      let deliveryDays = 3;

      if (Array.isArray(gig.packages) && gig.packages.length > 0) {
        const foundPkg = gig.packages.find((p: any) => p.tier === packageTier) || gig.packages[0];
        if (foundPkg && foundPkg.price !== undefined) {
          authoritativePrice = Number(foundPkg.price);
          matchedPackageNameEn = foundPkg.name_en || 'Standard Service';
          matchedPackageNameFr = foundPkg.name_fr || 'Service Standard';
          deliveryDays = Number(foundPkg.deliveryDays) || 3;
        }
      } else if (gig.price !== undefined) {
        authoritativePrice = Number(gig.price);
      }

      if (requestedPrice !== undefined && Math.abs(Number(requestedPrice) - authoritativePrice) > 0.01) {
        logSecurityEvent('PRICE_TAMPERING_ATTEMPT', { buyerId, gigId, requestedPrice, authoritativePrice }, req);
        res.status(400).json({ error: 'Price verification failed.' });
        return;
      }

      const orderId = `o_${Date.now()}_${crypto.randomInt(100, 999)}`;
      const createdAt = new Date().toISOString();
      const newOrder = {
        id: orderId,
        buyer_id: buyerId,
        seller_id: authoritativeSellerId,
        gig_id: gigId,
        status: 'pending',
        is_buyer_confirmed: false,
        expected_delivery_time: expectedDeliveryTime || createdAt,
        price: authoritativePrice,
        package_tier: packageTier,
        package_name_en: matchedPackageNameEn,
        package_name_fr: matchedPackageNameFr,
        delivery_days: deliveryDays,
        created_at: createdAt,
      };

      const ordersStore = readJsonFile<Record<string, any>>(ORDERS_FILE, {});
      ordersStore[orderId] = newOrder;
      writeJsonFile(ORDERS_FILE, ordersStore);

      if (supabaseServer) {
        await ensureServiceAuth();
        await supabaseServer.from('orders').insert(newOrder);
      }

      logSecurityEvent(
        'ORDER_CREATED_WITH_VERIFIED_PRICE',
        { orderId, buyerId, sellerId: authoritativeSellerId, price: authoritativePrice },
        req
      );

      const profilesMap = getAllProfilesMap();
      const buyerProfile = profilesMap.get(buyerId);
      const sellerProfile = profilesMap.get(authoritativeSellerId);
      const createdOrderPayload = {
        id: orderId,
        buyerId,
        sellerId: authoritativeSellerId,
        gigId,
        status: 'pending',
        isBuyerConfirmed: false,
        expectedDeliveryTime: newOrder.expected_delivery_time,
        createdAt,
        updatedAt: createdAt,
        price: authoritativePrice,
        buyerName: buyerProfile?.username || buyerProfile?.company_name || '',
        sellerName: sellerProfile?.username || sellerProfile?.company_name || '',
        gigTitleEn: gig?.title_en || matchedPackageNameEn,
        gigTitleFr: gig?.title_fr || matchedPackageNameFr,
        gigMediaUrl: gig?.media_url || gig?.media?.[0]?.url || '',
        gigPrice: Number(gig?.price || authoritativePrice),
      };

      emitOrderEvent([buyerId, authoritativeSellerId], 'order:created', createdOrderPayload);

      res.json({
        success: true,
        order: createdOrderPayload,
      });
    } catch {
      res.status(500).json({ error: 'Failed to process verified order.' });
    }
  });

  app.post('/api/orders/update-status', requireAuth, writeSpamLimiter, async (req, res) => {
    try {
      const { orderId, status } = req.body || {};
      if (!isNonEmptyString(orderId, 128) || !['pending', 'ongoing', 'delivered', 'completed'].includes(status)) {
        res.status(400).json({ error: 'Invalid order status update payload.' });
        return;
      }

      const ordersStore = readJsonFile<Record<string, any>>(ORDERS_FILE, {});
      let order: any = ordersStore[orderId];

      if (supabaseServer) {
        await ensureServiceAuth();
        const { data } = await supabaseServer
          .from('orders')
          .select(
            'id, buyer_id, seller_id, gig_id, status, is_buyer_confirmed, expected_delivery_time, price, package_name_en, package_name_fr, created_at, completed_at, buyer:profiles!orders_buyer_id_fkey(id, username, company_name, email), seller:profiles!orders_seller_id_fkey(id, username, company_name, email)'
          )
          .eq('id', orderId)
          .maybeSingle();
        if (data) order = { ...(order || {}), ...data };
      }

      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      if (req.uid !== order.buyer_id && req.uid !== order.seller_id && !req.isAdmin) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }

      // Role-specific order state transition guards
      if (!req.isAdmin) {
        if ((status === 'ongoing' || status === 'delivered') && req.uid !== order.seller_id) {
          logSecurityEvent('BOLA_ORDER_SELLER_STATUS_ATTEMPT', { orderId, uid: req.uid, status }, req);
          res.status(403).json({ error: 'Only the assigned specialist may mark this order ongoing or delivered.' });
          return;
        }
        if (status === 'completed' && req.uid !== order.buyer_id) {
          logSecurityEvent('BOLA_ORDER_BUYER_COMPLETE_ATTEMPT', { orderId, uid: req.uid, status }, req);
          res.status(403).json({ error: 'Only the buyer may confirm completion of an order.' });
          return;
        }
      }

      const nowIso = new Date().toISOString();
      const localUpdates: Record<string, any> = { status, updated_at: nowIso };
      const supabaseUpdates: Record<string, any> = { status };

      if (status === 'ongoing') {
        localUpdates.accepted_at = order.accepted_at || nowIso;
      } else if (status === 'delivered') {
        localUpdates.accepted_at = order.accepted_at || nowIso;
        localUpdates.delivered_at = order.delivered_at || nowIso;
      } else if (status === 'completed') {
        localUpdates.accepted_at = order.accepted_at || nowIso;
        localUpdates.delivered_at = order.delivered_at || nowIso;
        localUpdates.is_buyer_confirmed = true;
        localUpdates.completed_at = order.completed_at || nowIso;
        supabaseUpdates.is_buyer_confirmed = true;
        supabaseUpdates.completed_at = localUpdates.completed_at;
      }

      const mergedOrder = { ...order, ...localUpdates };
      const { buyer: _joinedBuyer, seller: _joinedSeller, ...persistableOrder } = mergedOrder;
      ordersStore[orderId] = persistableOrder;
      writeJsonFile(ORDERS_FILE, ordersStore);

      if (supabaseServer) {
        await supabaseServer.from('orders').update(supabaseUpdates).eq('id', orderId);
      }

      // Enqueue order notification emails on background queue so response is instant
      const profilesMap = getAllProfilesMap();
      const gigsMap = new Map(Object.entries(getStoredGigs()));
      const buyer = order.buyer || profilesMap.get(order.buyer_id);
      const seller = order.seller || profilesMap.get(order.seller_id);
      const gig = mergedOrder.gig_id ? gigsMap.get(mergedOrder.gig_id) : undefined;

      if (status === 'delivered' && buyer?.email && canSendResendEmail()) {
        backgroundQueue.enqueue('order-delivered-email', () =>
          sendViaResend(
            buyer.email,
            `Order Delivered - ${sanitizeString(orderId, 60)}`,
            `<h2>Order Delivered</h2><p>Specialist <b>${escapeHtml(seller?.username || 'Specialist')}</b> marked your order as delivered.</p>`
          )
        );
      } else if (status === 'completed' && seller?.email && canSendResendEmail()) {
        backgroundQueue.enqueue('order-completed-email', () =>
          sendViaResend(
            seller.email,
            `Order Completed - ${sanitizeString(orderId, 60)}`,
            `<h2>Order Completed</h2><p><b>${escapeHtml(buyer?.username || 'Buyer')}</b> confirmed delivery and completed the order.</p>`
          )
        );
      }

      const updatedOrderPayload = {
        id: mergedOrder.id,
        buyerId: mergedOrder.buyer_id,
        sellerId: mergedOrder.seller_id,
        gigId: mergedOrder.gig_id,
        status: mergedOrder.status,
        isBuyerConfirmed: Boolean(mergedOrder.is_buyer_confirmed),
        expectedDeliveryTime: mergedOrder.expected_delivery_time,
        createdAt: mergedOrder.created_at,
        acceptedAt: mergedOrder.accepted_at,
        deliveredAt: mergedOrder.delivered_at,
        completedAt: mergedOrder.completed_at,
        updatedAt: mergedOrder.updated_at,
        price: Number(mergedOrder.price || gig?.price || 5000),
        buyerName: buyer?.username || buyer?.company_name || '',
        sellerName: seller?.username || seller?.company_name || '',
        gigTitleEn: gig?.title_en || mergedOrder.package_name_en || '',
        gigTitleFr: gig?.title_fr || mergedOrder.package_name_fr || '',
        gigMediaUrl: gig?.media_url || gig?.media?.[0]?.url || '',
        gigPrice: Number(gig?.price || mergedOrder.price || 5000),
      };

      emitOrderEvent(
        [mergedOrder.buyer_id, mergedOrder.seller_id],
        'order:updated',
        updatedOrderPayload
      );

      res.json({ success: true, order: updatedOrderPayload });
    } catch {
      res.status(500).json({ error: 'Failed to update order status.' });
    }
  });

  // Reviews with relational join (replaces getUsers() full table scan!)
  app.get('/api/reviews/:providerId', async (req, res) => {
    try {
      const providerId = getRouteParam(req.params.providerId);
      if (!isValidSafeId(providerId)) {
        res.status(400).json({ error: 'Invalid provider identifier.' });
        return;
      }
      const cacheKey = `reviews:${providerId}:v1`;
      let allReviews: any[] | null = null;
      const cached = await cacheStore.get<any[]>(cacheKey);
      if (cached.hit && cached.value) {
        res.setHeader('X-Cache', `HIT (${cached.source})`);
        allReviews = cached.value;
      } else {
        res.setHeader('X-Cache', 'MISS');
        const profilesMap = getAllProfilesMap();
        const reviewMap = new Map<string, any>();

        if (supabaseServer) {
          await ensureServiceAuth();
          const { data } = await supabaseServer
            .from('reviews')
            .select(
              'id, order_id, reviewer_id, reviewee_id, rating, comment, is_anonymous, timestamp, created_at, reviewer:profiles!reviews_reviewer_id_fkey(id, username, company_name, profile_pic, is_verified, verification_label)'
            )
            .eq('reviewee_id', providerId)
            .order('timestamp', { ascending: false });

          for (const r of data || []) {
            const rev = r.reviewer || profilesMap.get(r.reviewer_id);
            reviewMap.set(r.id, {
              id: r.id,
              orderId: r.order_id,
              reviewerId: r.reviewer_id,
              revieweeId: r.reviewee_id,
              rating: Number(r.rating),
              comment: r.comment || '',
              isAnonymous: Boolean(r.is_anonymous),
              timestamp: r.timestamp || r.created_at,
              reviewerName: r.is_anonymous ? 'Anonymous Client' : rev?.username || rev?.company_name || 'Verified Client',
              reviewerPic: r.is_anonymous
                ? 'https://ui-avatars.com/api/?name=A&background=5C3A24&color=FAF3E7'
                : rev?.profile_pic || 'https://ui-avatars.com/api/?name=U&background=5C3A24&color=FAF3E7',
              isVerifiedClient: Boolean(rev?.is_verified),
            });
          }
        }

        const localReviews = readJsonFile<any[]>(REVIEWS_FILE, []);
        for (const r of localReviews) {
          if (r.reviewee_id === providerId && !reviewMap.has(r.id)) {
            const rev = profilesMap.get(r.reviewer_id);
            reviewMap.set(r.id, {
              id: r.id,
              orderId: r.order_id,
              reviewerId: r.reviewer_id,
              revieweeId: r.reviewee_id,
              rating: Number(r.rating),
              comment: r.comment || '',
              isAnonymous: Boolean(r.is_anonymous),
              timestamp: r.timestamp,
              reviewerName: r.is_anonymous ? 'Anonymous Client' : rev?.username || rev?.company_name || 'Verified Client',
              reviewerPic: r.is_anonymous
                ? 'https://ui-avatars.com/api/?name=A&background=5C3A24&color=FAF3E7'
                : rev?.profile_pic || 'https://ui-avatars.com/api/?name=U&background=5C3A24&color=FAF3E7',
              isVerifiedClient: Boolean(rev?.is_verified),
            });
          }
        }

        allReviews = Array.from(reviewMap.values());
        await cacheStore.set(cacheKey, allReviews, 60);
      }

      const { page, limit, hasExplicitPagination } = parsePagination(req, 20, 100);
      if (hasExplicitPagination) {
        const paged = paginateArray(allReviews, page, limit);
        return res.json({ reviews: paged.items, pagination: paged.pagination });
      }
      res.json({ reviews: allReviews, pagination: paginateArray(allReviews, 1, Math.max(1, allReviews.length)).pagination });
    } catch {
      res.json({ reviews: [] });
    }
  });

  app.post('/api/reviews/submit', requireAuth, writeSpamLimiter, async (req, res) => {
    try {
      const { revieweeId, rating, comment, isAnonymous, orderId } = req.body || {};
      if (!verifyAntiSpam(req, res, [comment])) return;

      const reviewerId = req.uid!;
      if (!isNonEmptyString(revieweeId, 128) || reviewerId === revieweeId) {
        res.status(400).json({ error: 'Invalid review target.' });
        return;
      }

      const numRating = Math.round(Number(rating));
      if (isNaN(numRating) || numRating < 1 || numRating > 5) {
        res.status(400).json({ error: 'Rating must be between 1 and 5.' });
        return;
      }

      const reviewerProfile = await findMergedProfileById(reviewerId);
      if (!reviewerProfile || (!reviewerProfile.is_verified && !req.isAdmin)) {
        res.status(403).json({ error: 'Account must be verified before leaving public reviews.' });
        return;
      }

      if (orderId) {
        const cleanOrderId = sanitizeString(orderId, 128);
        const ordersStore = readJsonFile<Record<string, any>>(ORDERS_FILE, {});
        let matchedOrder = ordersStore[cleanOrderId];
        if (!matchedOrder && supabaseServer) {
          await ensureServiceAuth();
          const { data } = await supabaseServer.from('orders').select('id, buyer_id, seller_id').eq('id', cleanOrderId).maybeSingle();
          matchedOrder = data;
        }
        if (
          !matchedOrder ||
          ((matchedOrder.buyer_id !== reviewerId || matchedOrder.seller_id !== revieweeId) &&
            (matchedOrder.seller_id !== reviewerId || matchedOrder.buyer_id !== revieweeId) &&
            !req.isAdmin)
        ) {
          res.status(403).json({ error: 'Order reference does not match review participants.' });
          return;
        }
      }

      const reviewRecord = {
        id: 'rev_' + Date.now() + '_' + crypto.randomInt(100, 999),
        order_id: sanitizeString(orderId || '', 128) || null,
        reviewer_id: reviewerId,
        reviewee_id: revieweeId,
        rating: numRating,
        comment: sanitizeString(comment || '', 1500),
        is_anonymous: Boolean(isAnonymous),
        timestamp: new Date().toISOString(),
      };

      const localReviews = readJsonFile<any[]>(REVIEWS_FILE, []);
      localReviews.unshift(reviewRecord);
      writeJsonFile(REVIEWS_FILE, localReviews);

      if (supabaseServer) {
        await ensureServiceAuth();
        await supabaseServer.from('reviews').insert(reviewRecord);
      }
      await cacheStore.invalidatePrefix(`reviews:${revieweeId}`);

      res.json({ success: true, review: reviewRecord });
    } catch {
      res.status(500).json({ error: 'Failed to submit review.' });
    }
  });

  // Messages with relational join (eliminates N+1 getUsers() scan!)
  app.get('/api/messages/:userId', requireAuth, async (req, res) => {
    try {
      const userId = getRouteParam(req.params.userId);
      if (!isValidSafeId(userId)) {
        res.status(400).json({ error: 'Invalid user identifier.' });
        return;
      }
      if (req.uid !== userId && !req.isAdmin) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }
      const profilesMap = getAllProfilesMap();
      const msgMap = new Map<string, any>();

      if (supabaseServer) {
        await ensureServiceAuth();
        const { data } = await supabaseServer
          .from('messages')
          .select(
            'id, sender_id, receiver_id, gig_id, text, is_read, timestamp, sender:profiles!messages_sender_id_fkey(id, username, company_name, profile_pic), receiver:profiles!messages_receiver_id_fkey(id, username, company_name, profile_pic)'
          )
          .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
          .order('timestamp', { ascending: true });

        for (const m of data || []) {
          const s = m.sender || profilesMap.get(m.sender_id);
          const r = m.receiver || profilesMap.get(m.receiver_id);
          msgMap.set(m.id, {
            id: m.id,
            senderId: m.sender_id,
            receiverId: m.receiver_id,
            gigId: m.gig_id,
            text: m.text,
            timestamp: m.timestamp,
            isRead: Boolean(m.is_read),
            senderName: s?.username || s?.company_name || 'User',
            senderPic: s?.profile_pic || '',
            receiverName: r?.username || r?.company_name || 'User',
            receiverPic: r?.profile_pic || '',
          });
        }
      }

      const localMsgs = readJsonFile<any[]>(MESSAGES_FILE, []);
      for (const m of localMsgs) {
        if ((m.sender_id === userId || m.receiver_id === userId) && !msgMap.has(m.id)) {
          const s = profilesMap.get(m.sender_id);
          const r = profilesMap.get(m.receiver_id);
          msgMap.set(m.id, {
            id: m.id,
            senderId: m.sender_id,
            receiverId: m.receiver_id,
            gigId: m.gig_id,
            text: m.text,
            timestamp: m.timestamp,
            isRead: Boolean(m.is_read),
            senderName: s?.username || s?.company_name || 'User',
            senderPic: s?.profile_pic || '',
            receiverName: r?.username || r?.company_name || 'User',
            receiverPic: r?.profile_pic || '',
          });
        }
      }

      const allMsgs = Array.from(msgMap.values());
      const { page, limit, hasExplicitPagination } = parsePagination(req, 50, 200);
      if (hasExplicitPagination) {
        const paged = paginateArray(allMsgs, page, limit);
        return res.json({ messages: paged.items, pagination: paged.pagination });
      }
      res.json({ messages: allMsgs, pagination: paginateArray(allMsgs, 1, Math.max(1, allMsgs.length)).pagination });
    } catch {
      res.json({ messages: [] });
    }
  });

  app.post('/api/messages/send', requireAuth, writeSpamLimiter, async (req, res) => {
    try {
      const { receiverId, text, gigId } = req.body || {};
      if (!verifyAntiSpam(req, res, [text])) return;
      if (!isNonEmptyString(receiverId, 128) || !isNonEmptyString(text, 2000)) {
        res.status(400).json({ error: 'Invalid message payload.' });
        return;
      }

      const msgRecord = {
        id: `m_${Date.now()}_${crypto.randomInt(100, 999)}`,
        sender_id: req.uid!,
        receiver_id: receiverId,
        gig_id: gigId ? sanitizeString(gigId, 128) : null,
        text: sanitizeString(text, 2000),
        timestamp: new Date().toISOString(),
        is_read: false,
      };

      const localMsgs = readJsonFile<any[]>(MESSAGES_FILE, []);
      localMsgs.push(msgRecord);
      writeJsonFile(MESSAGES_FILE, localMsgs);

      if (supabaseServer) {
        await ensureServiceAuth();
        await supabaseServer.from('messages').insert(msgRecord);
      }

      res.json({ success: true, message: msgRecord });
    } catch {
      res.status(500).json({ error: 'Failed to send message.' });
    }
  });

  // Notifications & Shared Folders routes (Auth + Ownership + Spam Guard)
  app.get('/api/notifications/:userId', requireAuth, async (req, res) => {
    try {
      const userId = getRouteParam(req.params.userId);
      if (!isValidSafeId(userId)) {
        res.status(400).json({ error: 'Invalid user identifier.' });
        return;
      }
      if (req.uid !== userId && !req.isAdmin) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }
      const list: any[] = [];
      if (supabaseServer) {
        await ensureServiceAuth();
        const { data } = await supabaseServer
          .from('notifications')
          .select('id, user_id, type, text_en, text_fr, is_read, link, metadata, timestamp')
          .eq('user_id', userId)
          .order('timestamp', { ascending: false });
        if (data) list.push(...data);
      }
      const local = readJsonFile<any[]>(NOTIFICATIONS_FILE, []).filter((n) => n.user_id === userId);
      const seen = new Set(list.map((n) => n.id));
      for (const n of local) {
        if (!seen.has(n.id)) list.push(n);
      }
      const { page, limit, hasExplicitPagination } = parsePagination(req, 30, 100);
      if (hasExplicitPagination) {
        const paged = paginateArray(list, page, limit);
        return res.json({ notifications: paged.items, pagination: paged.pagination });
      }
      res.json({ notifications: list, pagination: paginateArray(list, 1, Math.max(1, list.length)).pagination });
    } catch {
      res.json({ notifications: [] });
    }
  });

  app.post('/api/notifications/create', requireAuth, writeSpamLimiter, async (req, res) => {
    try {
      const { userId, type, text_en, text_fr, link, metadata } = req.body || {};
      if (!verifyAntiSpam(req, res, [text_en, text_fr])) return;
      if (!isNonEmptyString(userId, 128) || !isNonEmptyString(text_en, 1000)) {
        res.status(400).json({ error: 'Invalid notification payload.' });
        return;
      }

      const isSelfOrAdminTarget =
        userId === req.uid ||
        Boolean(req.isAdmin) ||
        userId === 'octopus_admin' ||
        userId === ADMIN_USER_ID;

      let hasRelationship = isSelfOrAdminTarget;
      if (!hasRelationship) {
        const localOrders = Object.values(readJsonFile<Record<string, any>>(ORDERS_FILE, {}));
        hasRelationship = localOrders.some(
          (o: any) =>
            (o.buyer_id === req.uid && o.seller_id === userId) ||
            (o.seller_id === req.uid && o.buyer_id === userId)
        );
      }
      if (!hasRelationship) {
        const localNotifs = readJsonFile<any[]>(NOTIFICATIONS_FILE, []);
        hasRelationship = localNotifs.some(
          (n) =>
            n.user_id === req.uid &&
            (n.metadata?.senderId === userId || n.metadata?.buyerId === userId)
        );
      }
      if (!hasRelationship && supabaseServer) {
        await ensureServiceAuth();
        const { data: relOrders } = await supabaseServer
          .from('orders')
          .select('id')
          .or(`and(buyer_id.eq.${req.uid},seller_id.eq.${userId}),and(seller_id.eq.${req.uid},buyer_id.eq.${userId})`)
          .limit(1);
        if (relOrders && relOrders.length > 0) {
          hasRelationship = true;
        }
      }

      if (!hasRelationship) {
        logSecurityEvent('BOLA_NOTIFICATION_TARGET_BLOCKED', { callerId: req.uid, targetUserId: userId }, req);
        res.status(403).json({ error: 'Forbidden: No active marketplace relationship with target user.' });
        return;
      }

      const safeLink = typeof link === 'string' && link.trim() && isSafeHttpUrl(link) ? sanitizeString(link, 200) : null;

      const notifRecord = {
        id: `n_${Date.now()}_${crypto.randomInt(100, 999)}`,
        user_id: userId,
        type: ['order', 'message', 'system', 'hire_request'].includes(type) ? type : 'system',
        text_en: sanitizeString(text_en, 1000),
        text_fr: sanitizeString(text_fr || text_en, 1000),
        is_read: false,
        link: safeLink,
        metadata: metadata && typeof metadata === 'object' ? { ...metadata, senderId: req.uid } : { senderId: req.uid },
        timestamp: new Date().toISOString(),
      };

      const local = readJsonFile<any[]>(NOTIFICATIONS_FILE, []);
      local.unshift(notifRecord);
      writeJsonFile(NOTIFICATIONS_FILE, local);

      if (supabaseServer) {
        await ensureServiceAuth();
        await supabaseServer.from('notifications').insert(notifRecord);
      }

      res.json({ success: true, notification: notifRecord });
    } catch {
      res.status(500).json({ error: 'Failed to create notification.' });
    }
  });

  app.post('/api/notifications/read', requireAuth, async (req, res) => {
    try {
      const { notifId } = req.body || {};
      if (!isNonEmptyString(notifId, 128)) return res.status(400).json({ error: 'Invalid ID' });

      const local = readJsonFile<any[]>(NOTIFICATIONS_FILE, []);
      const idx = local.findIndex((n) => n.id === notifId && (n.user_id === req.uid || req.isAdmin));
      if (idx !== -1) {
        local[idx].is_read = true;
        writeJsonFile(NOTIFICATIONS_FILE, local);
      }
      if (supabaseServer) {
        await ensureServiceAuth();
        await supabaseServer
          .from('notifications')
          .update({ is_read: true })
          .eq('id', notifId)
          .eq('user_id', req.uid!);
      }
      res.json({ success: true });
    } catch {
      res.status(500).json({ error: 'Failed to mark notification read.' });
    }
  });

  app.post('/api/notifications/delete', requireAuth, async (req, res) => {
    try {
      const { notifId } = req.body || {};
      if (!isNonEmptyString(notifId, 128)) return res.status(400).json({ error: 'Invalid ID' });
      const local = readJsonFile<any[]>(NOTIFICATIONS_FILE, []).filter(
        (n) => !(n.id === notifId && (n.user_id === req.uid || req.isAdmin))
      );
      writeJsonFile(NOTIFICATIONS_FILE, local);
      if (supabaseServer) {
        await ensureServiceAuth();
        await supabaseServer
          .from('notifications')
          .delete()
          .eq('id', notifId)
          .eq('user_id', req.uid!);
      }
      res.json({ success: true });
    } catch {
      res.status(500).json({ error: 'Failed to delete notification.' });
    }
  });

  app.get('/api/folders/:businessId', requireAuth, async (req, res) => {
    const businessId = getRouteParam(req.params.businessId);
    if (!isValidSafeId(businessId)) {
      return res.status(400).json({ error: 'Invalid business identifier.' });
    }
    if (req.uid !== businessId && !req.isAdmin) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const all = readJsonFile<Record<string, any[]>>(SHARED_FOLDERS_FILE, {});
    res.json({ folders: all[businessId] || [] });
  });

  app.post('/api/folders/save', requireAuth, writeSpamLimiter, (req, res) => {
    const { businessId, name, folders } = req.body || {};
    if (!verifyAntiSpam(req, res, [name])) return;
    if (!isNonEmptyString(businessId, 128) || (req.uid !== businessId && !req.isAdmin)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const all = readJsonFile<Record<string, any[]>>(SHARED_FOLDERS_FILE, {});
    if (Array.isArray(folders)) {
      all[businessId] = folders.slice(0, 50);
    } else if (isNonEmptyString(name, 80)) {
      const list = all[businessId] || [];
      list.push({ id: `f_${Date.now()}`, businessId, name: sanitizeString(name, 80), savedSpecialists: [] });
      all[businessId] = list;
    }
    writeJsonFile(SHARED_FOLDERS_FILE, all);
    res.json({ success: true, folders: all[businessId] || [] });
  });

  // ==========================================
  // 19. AI FEATURES (RATE LIMITED + ANTI-SPAM + SERVER KEY)
  // ==========================================
  app.post('/api/chat', chatLimiter, async (req, res) => {
    try {
      const { message, history } = req.body || {};
      if (!verifyAntiSpam(req, res, [message])) return;
      if (!isNonEmptyString(message, 2000)) {
        res.status(400).json({ error: 'Invalid message.' });
        return;
      }
      if (history !== undefined && (!Array.isArray(history) || history.length > 40)) {
        res.status(400).json({ error: 'Invalid history.' });
        return;
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(500).json({ error: 'AI capabilities unavailable. API key not configured.' });
        return;
      }

      const ai = createServerGeminiClient(apiKey);
      const formattedHistory = (history || [])
        .filter((msg: any) => msg && isNonEmptyString(msg.text, 2000))
        .slice(-40)
        .map((msg: any) => ({
          role: msg.role === 'model' ? 'model' : 'user',
          parts: [{ text: sanitizeString(msg.text, 2000) }],
        }));

      const chatSession = ai.chats.create({
        model: 'gemini-3.1-pro-preview',
        config: {
          systemInstruction:
            'You are the helpful AI assistant for the Repara App, a platform connecting users (buyers and businesses) with vetted specialists (e.g. plumbers, electricians, AC technicians) in Cameroon (Douala, Yaoundé). You provide concise, polite answers. IMPORTANT: Always clarify that Repara does NOT process or handle payments. All payments are person-to-person and negotiated directly between the buyer and the specialist.',
        },
        history: formattedHistory,
      });

      const responseStream = await chatSession.sendMessageStream({
        message: sanitizeString(message, 2000),
      });

      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');

      for await (const chunk of responseStream) {
        if (chunk.text) {
          res.write(`data: ${JSON.stringify({ text: chunk.text })}\n\n`);
        }
      }
      res.write('data: [DONE]\n\n');
      res.end();
    } catch {
      if (!res.headersSent) {
        res.status(500).json({ error: 'Internal AI generation error' });
      } else {
        res.write(`data: ${JSON.stringify({ error: 'Error occurred during generation' })}\n\n`);
        res.end();
      }
    }
  });

  app.post('/api/smart-diagnose', diagnoseLimiter, async (req, res) => {
    try {
      const { query, locale } = req.body || {};
      if (!verifyAntiSpam(req, res, [query])) return;
      if (!isNonEmptyString(query, 300)) {
        res.status(400).json({ error: 'Invalid query.' });
        return;
      }
      const safeLocale = locale === 'fr' ? 'fr' : 'en';

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(500).json({ error: 'AI capabilities unavailable.' });
        return;
      }
      const ai = createServerGeminiClient(apiKey);

      const response = await ai.models.generateContent({
        model: 'gemini-3.1-pro-preview',
        contents: `The user is searching for a blue-collar specialist (e.g. plumber, electrician, AC technician, cleaner).
Query: "${sanitizeString(query, 300)}"
Language: ${safeLocale}

Return ONLY a JSON array of up to 3 objects, no markdown formatting:
[
  {
    "title": "Short recommended gig title",
    "category": "plumbing",
    "diagnosis": "Brief issue diagnosis if applicable"
  }
]`,
        config: { responseMimeType: 'application/json' },
      });
      res.json({ text: response.text });
    } catch {
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.post('/api/gigs/translate', diagnoseLimiter, async (req, res) => {
    try {
      const { items } = req.body || {};
      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'Translation items array is required.' });
      }

      const sanitizedItems = items
        .slice(0, 20)
        .filter((it: any) => it && isNonEmptyString(it.id, 128))
        .map((it: any) => ({
          id: sanitizeString(String(it.id), 128),
          title_en: sanitizeString(String(it.title_en || ''), 150),
          title_fr: sanitizeString(String(it.title_fr || ''), 150),
          description_en: sanitizeString(String(it.description_en || ''), 2000),
          description_fr: sanitizeString(String(it.description_fr || ''), 2000),
          category_en: sanitizeString(String(it.category_en || ''), 60),
          category_fr: sanitizeString(String(it.category_fr || ''), 60),
          sourceLocale: it.sourceLocale === 'fr' ? ('fr' as const) : ('en' as const),
        }));

      if (sanitizedItems.length === 0) {
        return res.json({ translations: [] });
      }

      const translatedMap = await translateGigsWithGemini(sanitizedItems);
      const translations = Array.from(translatedMap.values());

      // Persist bilingual fields onto existing uploaded gigs so subsequent loads need zero re-translation
      if (translations.length > 0) {
        const storedGigs = getStoredGigs();
        let persistedAny = false;

        for (const tr of translations) {
          const existing = storedGigs[tr.id];
          if (existing && needsBilingualTranslation(existing)) {
            const updatedPayload = {
              ...existing,
              title_en: tr.title_en,
              title_fr: tr.title_fr,
              description_en: tr.description_en,
              description_fr: tr.description_fr,
              category_en: tr.category_en || existing.category_en,
              category_fr: tr.category_fr || existing.category_fr,
              updated_at: new Date().toISOString(),
            };
            saveStoredGig(tr.id, updatedPayload);
            persistedAny = true;
            if (supabaseServer) {
              try {
                await ensureServiceAuth();
                await supabaseServer
                  .from('gigs')
                  .update({
                    title_en: updatedPayload.title_en,
                    title_fr: updatedPayload.title_fr,
                    description_en: updatedPayload.description_en,
                    description_fr: updatedPayload.description_fr,
                    category_en: updatedPayload.category_en,
                    category_fr: updatedPayload.category_fr,
                    updated_at: updatedPayload.updated_at,
                  })
                  .eq('id', tr.id);
              } catch {}
            }
          } else if (supabaseServer) {
            try {
              await ensureServiceAuth();
              const { data: dbGig } = await supabaseServer
                .from('gigs')
                .select('id, title_en, title_fr, description_en, description_fr')
                .eq('id', tr.id)
                .maybeSingle();
              if (dbGig && needsBilingualTranslation(dbGig)) {
                await supabaseServer
                  .from('gigs')
                  .update({
                    title_en: tr.title_en,
                    title_fr: tr.title_fr,
                    description_en: tr.description_en,
                    description_fr: tr.description_fr,
                    category_en: tr.category_en,
                    category_fr: tr.category_fr,
                    updated_at: new Date().toISOString(),
                  })
                  .eq('id', tr.id);
                persistedAny = true;
              }
            } catch {}
          }
        }

        if (persistedAny) {
          await cacheStore.invalidatePrefix('gigs:');
        }
      }

      return res.json({ translations });
    } catch (err) {
      if (err instanceof TranslationConfigError) {
        return res.status(err.status).json({ error: err.message });
      }
      console.error('Gig translation error:', err instanceof Error ? err.message : 'Translation error');
      return res.status(500).json({ error: 'Failed to translate gig content.' });
    }
  });

  app.get('/api/admin/security-status', requireAdmin, (_req, res) => {
    res.json({
      status: 'secure',
      timestamp: new Date().toISOString(),
      adminConfigured: isAdminConfigured(),
      measures: {
        authentication: 'HttpOnly JWT cookies (HS256) with server-side revocation & scrypt hashes',
        adminAuth: 'Server-verified admin username & scrypt/env passcode',
        apiKeysHidden: 'Zero keys in client code; server-side proxies only',
        piiProjection: 'Public profile endpoints stripped of PII & KYC biometrics',
        spamProtection: 'Honeypot, timing, content heuristics, and rate budgets active',
        joinedQueries: 'Single relational joins for gigs, orders, reviews, and messages',
        httpsEnforced: 'Production redirect and HSTS enabled',
        corsAndCsrf: 'Strict Origin/Referer allowlist + signed double-submit CSRF active',
        webhooks: 'Raw-body HMAC-SHA256 signature & replay window enforcement',
      },
    });
  });

  // ==========================================
  // 19B. REAL USER MONITORING (RUM) & PERFORMANCE OBSERVABILITY
  // ==========================================
  const rumLimiter = rateLimit({ windowMs: 60_000, max: 60, standardHeaders: true, legacyHeaders: false });

  app.post('/api/rum', rumLimiter, (req, res) => {
    const body = req.body;
    const items = Array.isArray(body?.metrics) ? body.metrics : Array.isArray(body) ? body : [body];
    const allowedMetrics = new Set(['LCP', 'INP', 'CLS', 'FCP', 'TTFB']);

    for (const item of items.slice(0, 10)) {
      if (!item || typeof item !== 'object') continue;
      const metric = String(item.metric || '').toUpperCase();
      const val = Number(item.value);
      if (!allowedMetrics.has(metric) || !Number.isFinite(val) || val < 0 || val > 120_000) continue;
      const rating =
        item.rating === 'poor' || item.rating === 'needs-improvement' || item.rating === 'good'
          ? item.rating
          : 'good';
      recordRumMetric({
        metric: metric as 'LCP' | 'INP' | 'CLS' | 'FCP' | 'TTFB',
        value: val,
        rating,
        path: sanitizeString(String(item.path || '/'), 120),
        effectiveType: sanitizeString(String(item.effectiveType || ''), 16) || undefined,
        deviceMemory: Number.isFinite(Number(item.deviceMemory)) ? Number(item.deviceMemory) : undefined,
        timestamp: new Date().toISOString(),
      });
    }
    res.status(202).json({ ok: true });
  });

  app.get('/api/admin/performance', requireAdmin, (_req, res) => {
    res.json({
      rum: getRumSummary(),
      telemetry: getTelemetrySummary(),
      cache: cacheStore.stats,
      queue: backgroundQueue.stats,
      pool: getPoolTelemetry(),
      process: {
        pid: process.pid,
        uptimeSeconds: Math.round(process.uptime()),
        memoryMb: Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10,
      },
    });
  });

  // ==========================================
  // 20. VITE INTEGRATION, SSR SHELL & STATIC FILES
  // ==========================================
  const isHtmlPageRequest = (req: express.Request) => {
    if (req.method !== 'GET') return false;
    const p = req.path;
    if (p.startsWith('/api/') || p.startsWith('/@') || p.startsWith('/node_modules/') || p.startsWith('/src/')) return false;
    if (/\.[a-z0-9]{2,6}$/i.test(p) && !p.endsWith('.html')) return false;
    const accept = String(req.headers.accept || '');
    return !accept || accept.includes('text/html') || accept.includes('*/*');
  };

  async function buildSsrBootstrapData(reqPath: string) {
    try {
      if (reqPath === '/' || reqPath.startsWith('/marketplace')) {
        const cached = await cacheStore.get<any[]>('gigs:all:v1');
        const list = cached.value || [];
        return {
          totalGigs: list.length,
          gigs: list.slice(0, 6).map((g: any) => ({
            id: g.id,
            title_en: g.title_en,
            title_fr: g.title_fr,
            category_en: g.category_en,
            category_fr: g.category_fr,
            price: g.price,
            media_url: g.media_url,
          })),
        };
      }
    } catch {}
    return {};
  }

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      configFile: path.resolve(process.cwd(), 'vite.config.ts'),
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'custom',
    });
    app.use(vite.middlewares);
    app.get('/{*splat}', async (req, res, next) => {
      if (!isHtmlPageRequest(req)) return next();
      try {
        const rawHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        const ssrData = await buildSsrBootstrapData(req.path);
        const ssrHtml = injectSsrShellIntoHtml(transformed, req.path, ssrData);
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').end(ssrHtml);
      } catch (e) {
        next(e);
      }
    });
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    const cachedDistIndexHtml = fs.existsSync(path.join(distPath, 'index.html'))
      ? fs.readFileSync(path.join(distPath, 'index.html'), 'utf-8')
      : '';

    app.use((req, res, next) => {
      const p = req.path.toLowerCase();
      if (p.endsWith('.map') || p.endsWith('.cjs') || p.startsWith('/.vite')) {
        return res.status(404).json({ error: 'Resource not found' });
      }
      next();
    });
    app.use(express.static(distPath, { dotfiles: 'ignore', index: false, maxAge: '1y', immutable: true }));
    app.get('/{*splat}', async (req, res) => {
      if (cachedDistIndexHtml) {
        const ssrData = await buildSsrBootstrapData(req.path);
        const ssrHtml = injectSsrShellIntoHtml(cachedDistIndexHtml, req.path, ssrData);
        return res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').end(ssrHtml);
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.use((err: any, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    logSecurityEvent('UNHANDLED_EXCEPTION', { message: err?.message || 'Unknown error' }, req);
    if (!res.headersSent) {
      res.status(500).json({ error: 'An unexpected internal error occurred. Please try again later.' });
    }
  });

  void syncLocalProfilesToSupabase();

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Repara Server pid=${process.pid}] Running on http://localhost:${PORT}`);
  });
}

const rawClusterWorkers = (process.env.CLUSTER_WORKERS || '').trim().toLowerCase();
const requestedWorkers =
  rawClusterWorkers === 'auto'
    ? Math.max(1, Math.min(4, os.cpus().length))
    : Math.max(1, Number(rawClusterWorkers) || 1);

if (requestedWorkers > 1 && cluster.isPrimary) {
  console.log(`[Load Balancer Primary] Spawning ${requestedWorkers} worker instances on port 3000`);
  for (let i = 0; i < requestedWorkers; i += 1) {
    cluster.fork();
  }
  cluster.on('exit', (worker) => {
    console.warn(`[Load Balancer Primary] Worker pid=${worker.process.pid} exited; respawning...`);
    cluster.fork();
  });
} else {
  startServer();
}
