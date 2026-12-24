import zlib from 'zlib';
import net from 'net';
import tls from 'tls';
import http from 'http';
import https from 'https';
import crypto from 'crypto';
import type express from 'express';

// ==========================================
// 1. DATABASE CONNECTION POOLING & REGION CHECK
// ==========================================
const httpPoolAgent = new http.Agent({
  keepAlive: true,
  keepAliveMsecs: 30_000,
  maxSockets: 50,
  maxFreeSockets: 15,
  timeout: 30_000,
});

const httpsPoolAgent = new https.Agent({
  keepAlive: true,
  keepAliveMsecs: 30_000,
  maxSockets: 50,
  maxFreeSockets: 15,
  timeout: 30_000,
});

let pooledFetchCalls = 0;

/**
 * Custom keep-alive fetch wrapper injected into Supabase client so outbound
 * Postgres/PostgREST HTTP calls reuse TLS sockets from a bounded 50-socket pool
 * instead of paying a TCP + TLS handshake per query.
 */
export function createPooledFetch(): typeof fetch {
  return (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    pooledFetchCalls += 1;
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (!rawUrl.startsWith('http://') && !rawUrl.startsWith('https://')) {
      return fetch(input, init);
    }

    const parsed = new URL(rawUrl);
    const mod = parsed.protocol === 'https:' ? https : http;
    const agent = parsed.protocol === 'https:' ? httpsPoolAgent : httpPoolAgent;

    const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const outHeaders: Record<string, string> = {};

    if (input instanceof Request) {
      input.headers.forEach((v, k) => {
        outHeaders[k] = v;
      });
    }
    if (init?.headers) {
      const h = new Headers(init.headers);
      h.forEach((v, k) => {
        outHeaders[k] = v;
      });
    }

    return new Promise<Response>((resolve, reject) => {
      const req = mod.request(
        parsed,
        {
          method,
          headers: outHeaders,
          agent,
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
          res.on('end', () => {
            const bodyBuf = Buffer.concat(chunks);
            const resHeaders = new Headers();
            for (const [k, v] of Object.entries(res.headers)) {
              if (Array.isArray(v)) {
                v.forEach((item) => resHeaders.append(k, item));
              } else if (typeof v === 'string') {
                resHeaders.set(k, v);
              }
            }
            const status = res.statusCode || 200;
            const emptyBodyStatuses = new Set([204, 205, 304]);
            resolve(
              new Response(emptyBodyStatuses.has(status) ? null : bodyBuf, {
                status,
                statusText: res.statusMessage || '',
                headers: resHeaders,
              })
            );
          });
        }
      );

      if (init?.signal) {
        if (init.signal.aborted) {
          req.destroy(new Error('Request aborted'));
          return;
        }
        init.signal.addEventListener('abort', () => req.destroy(new Error('Request aborted')), { once: true });
      }

      req.on('error', reject);

      if (init?.body !== undefined && init.body !== null) {
        if (typeof init.body === 'string' || Buffer.isBuffer(init.body)) {
          req.write(init.body);
          req.end();
        } else if (init.body instanceof Uint8Array) {
          req.write(Buffer.from(init.body));
          req.end();
        } else if (init.body instanceof URLSearchParams) {
          req.write(init.body.toString());
          req.end();
        } else {
          req.end();
        }
      } else {
        req.end();
      }
    });
  };
}

export function getPoolTelemetry() {
  const serverRegion = (process.env.SERVER_REGION || process.env.CLOUD_RUN_REGION || 'europe-west2').trim();
  const dbRegion = (process.env.DB_REGION || 'europe-west2').trim();
  const aligned =
    serverRegion.toLowerCase() === dbRegion.toLowerCase() ||
    serverRegion.split('-')[0] === dbRegion.split('-')[0];

  const getCount = (map: Record<string, unknown[] | undefined>) =>
    Object.values(map).reduce((sum, list) => sum + (Array.isArray(list) ? list.length : 0), 0);

  return {
    maxSockets: 50,
    pooledFetchCalls,
    activeHttpsSockets: getCount(httpsPoolAgent.sockets as any),
    idleHttpsSockets: getCount(httpsPoolAgent.freeSockets as any),
    hasPoolUrl: Boolean(process.env.DATABASE_POOL_URL?.trim()),
    serverRegion,
    dbRegion,
    regionAligned: aligned,
  };
}

// ==========================================
// 2. BROTLI & GZIP RESPONSE COMPRESSION
// ==========================================
const COMPRESSIBLE_RE = /^(text\/|application\/json|application\/javascript|application\/xml|image\/svg\+xml)/i;

export function compressionMiddleware(): express.RequestHandler {
  return (req, res, next) => {
    // Skip Server-Sent Events or already negotiated ranges
    if (req.path === '/api/chat' || req.headers.range) {
      return next();
    }

    const acceptEncoding = String(req.headers['accept-encoding'] || '').toLowerCase();
    const method: 'br' | 'gzip' | null = acceptEncoding.includes('br')
      ? 'br'
      : acceptEncoding.includes('gzip')
      ? 'gzip'
      : null;

    if (!method) return next();

    const prevVary = res.getHeader('Vary');
    if (!prevVary) {
      res.setHeader('Vary', 'Accept-Encoding');
    } else if (!String(prevVary).toLowerCase().includes('accept-encoding')) {
      res.setHeader('Vary', `${prevVary}, Accept-Encoding`);
    }

    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);
    const chunks: Buffer[] = [];
    let decided = false;
    let passthrough = false;

    const shouldCompress = (): boolean => {
      if (res.getHeader('Content-Encoding')) return false;
      const ct = String(res.getHeader('Content-Type') || '');
      if (!ct || !COMPRESSIBLE_RE.test(ct)) return false;
      if (ct.includes('text/event-stream')) return false;
      return true;
    };

    (res as any).write = function (chunk: any, encoding?: any, cb?: any) {
      if (!decided) {
        decided = true;
        if (!shouldCompress()) {
          passthrough = true;
        }
      }
      if (passthrough) {
        return origWrite(chunk, encoding, cb);
      }
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, typeof encoding === 'string' ? (encoding as BufferEncoding) : 'utf8'));
      }
      if (typeof encoding === 'function') encoding();
      else if (typeof cb === 'function') cb();
      return true;
    };

    (res as any).end = function (chunk?: any, encoding?: any, cb?: any) {
      if (typeof chunk === 'function') {
        cb = chunk;
        chunk = undefined;
      } else if (typeof encoding === 'function') {
        cb = encoding;
        encoding = undefined;
      }

      if (!decided) {
        decided = true;
        if (!shouldCompress()) passthrough = true;
      }

      if (passthrough) {
        return origEnd(chunk, encoding, cb);
      }

      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, typeof encoding === 'string' ? (encoding as BufferEncoding) : 'utf8'));
      }

      const rawBuf = Buffer.concat(chunks);
      if (rawBuf.length < 512) {
        return origEnd(rawBuf, cb);
      }

      try {
        const compressed =
          method === 'br'
            ? zlib.brotliCompressSync(rawBuf, {
                params: {
                  [zlib.constants.BROTLI_PARAM_QUALITY]: 4,
                  [zlib.constants.BROTLI_PARAM_SIZE_HINT]: rawBuf.length,
                },
              })
            : zlib.gzipSync(rawBuf, { level: 6 });

        res.removeHeader('Content-Length');
        res.setHeader('Content-Encoding', method);
        res.setHeader('Content-Length', String(compressed.length));
        return origEnd(compressed, cb);
      } catch {
        return origEnd(rawBuf, cb);
      }
    };

    next();
  };
}

// ==========================================
// 3. STATIC CACHE & CDN ASSET HEADERS
// ==========================================
export function staticAssetHeadersMiddleware(): express.RequestHandler {
  return (req, res, next) => {
    const p = req.path.toLowerCase();
    const isProd = process.env.NODE_ENV === 'production';

    // Never aggressively cache Vite dev-server module graphs or pre-bundled deps
    // (caching chunk-*.js as immutable causes mismatched React copies on restart).
    const isViteDevModule =
      p.startsWith('/node_modules/') ||
      p.startsWith('/@vite/') ||
      p.startsWith('/@fs/') ||
      p.startsWith('/@id/') ||
      p.startsWith('/@react-refresh') ||
      p.startsWith('/src/');

    if (isViteDevModule || (!isProd && /\.(m?js|ts|tsx|jsx|css)$/i.test(p))) {
      res.setHeader('Cache-Control', 'no-store, must-revalidate');
      return next();
    }

    const isImmutableAsset =
      p.startsWith('/assets/') ||
      p.startsWith('/fonts/') ||
      /\.(woff2|webp|avif|svg|png|jpg|jpeg|css|js)$/i.test(p);

    if (isImmutableAsset && !p.startsWith('/api/')) {
      const hasHash =
        p.startsWith('/assets/') ||
        /-[a-z0-9_-]{6,}\.(js|css|woff2|webp|avif|png)$/i.test(p) ||
        p.startsWith('/fonts/') ||
        p.endsWith('.webp') ||
        p.endsWith('.avif');
      res.setHeader(
        'Cache-Control',
        hasHash ? 'public, max-age=31536000, immutable' : 'public, max-age=86400, stale-while-revalidate=604800'
      );
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      if (!res.getHeader('Access-Control-Allow-Origin')) {
        res.setHeader('Access-Control-Allow-Origin', '*');
      }
    } else if (p === '/' || p.endsWith('.html')) {
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    }
    next();
  };
}

export function resolveServerAssetUrl(localPath: string): string {
  const cdn = (process.env.ASSET_CDN_URL || process.env.VITE_CDN_URL || '').trim().replace(/\/+$/, '');
  if (!cdn) return localPath;
  if (localPath.startsWith('http://') || localPath.startsWith('https://')) return localPath;
  return `${cdn}${localPath.startsWith('/') ? localPath : `/${localPath}`}`;
}

// ==========================================
// 4. REDIS CACHE + IN-MEMORY LRU FALLBACK
// ==========================================
interface MemoryCacheEntry {
  value: string;
  expiresAt: number;
}

class CacheStore {
  private memory = new Map<string, MemoryCacheEntry>();
  private readonly maxMemoryEntries = 500;
  private redisUrl = (process.env.REDIS_URL || '').trim();
  private redisHealthy = false;
  private lastRedisCheck = 0;

  public stats = {
    backend: 'memory-lru' as 'redis' | 'memory-lru',
    hits: 0,
    misses: 0,
    writes: 0,
    invalidations: 0,
  };

  private parseRedisConfig() {
    if (!this.redisUrl) return null;
    try {
      const u = new URL(this.redisUrl);
      return {
        tls: u.protocol === 'rediss:',
        host: u.hostname || '127.0.0.1',
        port: Number(u.port) || 6379,
        password: u.password ? decodeURIComponent(u.password) : '',
        username: u.username ? decodeURIComponent(u.username) : '',
        db: u.pathname && u.pathname.length > 1 ? Number(u.pathname.slice(1)) : 0,
      };
    } catch {
      return null;
    }
  }

  private async runRedisCommand(args: string[]): Promise<string | null> {
    const cfg = this.parseRedisConfig();
    if (!cfg) return null;

    // Backoff failed Redis checks for 15s so requests remain sub-millisecond on fallback
    if (!this.redisHealthy && Date.now() - this.lastRedisCheck < 15_000) {
      return null;
    }

    const encodeCmd = (parts: string[]): Buffer => {
      let out = `*${parts.length}\r\n`;
      for (const p of parts) {
        const b = Buffer.byteLength(p, 'utf8');
        out += `$${b}\r\n${p}\r\n`;
      }
      return Buffer.from(out, 'utf8');
    };

    return new Promise<string | null>((resolve) => {
      let settled = false;
      const done = (val: string | null) => {
        if (settled) return;
        settled = true;
        try {
          sock.destroy();
        } catch {}
        resolve(val);
      };

      const sock: net.Socket = cfg.tls
        ? tls.connect({ host: cfg.host, port: cfg.port, rejectUnauthorized: true })
        : net.createConnection({ host: cfg.host, port: cfg.port });

      sock.setTimeout(600);
      sock.on('timeout', () => {
        this.redisHealthy = false;
        this.lastRedisCheck = Date.now();
        done(null);
      });
      sock.on('error', () => {
        this.redisHealthy = false;
        this.lastRedisCheck = Date.now();
        done(null);
      });

      const expectedReplies = (cfg.password ? 1 : 0) + (cfg.db > 0 ? 1 : 0) + 1;
      sock.on('connect', () => {
        this.redisHealthy = true;
        this.stats.backend = 'redis';
        const pipeline: Buffer[] = [];
        if (cfg.password) {
          pipeline.push(cfg.username ? encodeCmd(['AUTH', cfg.username, cfg.password]) : encodeCmd(['AUTH', cfg.password]));
        }
        if (cfg.db > 0) {
          pipeline.push(encodeCmd(['SELECT', String(cfg.db)]));
        }
        pipeline.push(encodeCmd(args));
        sock.write(Buffer.concat(pipeline));
      });

      let buf = '';
      sock.on('data', (chunk) => {
        buf += chunk.toString('utf8');
        const lines = buf.split('\r\n');
        // Minimal RESP2 final response extraction
        if (lines.length >= expectedReplies + 1) {
          if (buf.includes('\r\n$-1\r\n') || buf.startsWith('$-1\r\n')) {
            return done(null);
          }
          const bulkMatches = [...buf.matchAll(/\$(\d+)\r\n([\s\S]*?)\r\n/g)];
          if (bulkMatches.length > 0) {
            const last = bulkMatches[bulkMatches.length - 1];
            return done(last[2]);
          }
          if (lines.some((l) => l.startsWith('+OK') || l.startsWith(':'))) {
            return done('OK');
          }
        }
      });
    });
  }

  private getMemory<T>(key: string): T | null {
    const entry = this.memory.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.memory.delete(key);
      return null;
    }
    // LRU touch
    this.memory.delete(key);
    this.memory.set(key, entry);
    try {
      return JSON.parse(entry.value) as T;
    } catch {
      return null;
    }
  }

  private setMemory(key: string, serialized: string, ttlSeconds: number) {
    if (this.memory.has(key)) {
      this.memory.delete(key);
    } else if (this.memory.size >= this.maxMemoryEntries) {
      const oldestKey = this.memory.keys().next().value;
      if (oldestKey) this.memory.delete(oldestKey);
    }
    this.memory.set(key, { value: serialized, expiresAt: Date.now() + ttlSeconds * 1000 });
  }

  async get<T>(key: string): Promise<{ value: T | null; hit: boolean; source: string }> {
    if (this.redisUrl) {
      const raw = await this.runRedisCommand(['GET', key]);
      if (raw !== null) {
        try {
          this.stats.hits += 1;
          return { value: JSON.parse(raw) as T, hit: true, source: 'redis' };
        } catch {}
      }
    }
    const local = this.getMemory<T>(key);
    if (local !== null) {
      this.stats.hits += 1;
      return { value: local, hit: true, source: 'memory-lru' };
    }
    this.stats.misses += 1;
    return { value: null, hit: false, source: 'miss' };
  }

  async set(key: string, value: unknown, ttlSeconds = 60): Promise<void> {
    const serialized = JSON.stringify(value);
    this.stats.writes += 1;
    this.setMemory(key, serialized, ttlSeconds);
    if (this.redisUrl) {
      await this.runRedisCommand(['SET', key, serialized, 'EX', String(ttlSeconds)]);
    }
  }

  async invalidatePrefix(prefix: string): Promise<void> {
    this.stats.invalidations += 1;
    for (const k of Array.from(this.memory.keys())) {
      if (k.startsWith(prefix)) {
        this.memory.delete(k);
      }
    }
    if (this.redisUrl && this.redisHealthy) {
      // Non-blocking best-effort direct key cleanup for known canonical prefixes
      await this.runRedisCommand(['DEL', prefix, `${prefix}:public`, `${prefix}:all`]).catch(() => {});
    }
  }
}

export const cacheStore = new CacheStore();

// ==========================================
// 5. BACKGROUND JOB QUEUE (ASYNC WORKERS & RETRIES)
// ==========================================
interface QueuedJob {
  id: string;
  type: string;
  attempt: number;
  maxAttempts: number;
  run: () => Promise<unknown>;
  enqueuedAt: number;
}

class BackgroundQueue {
  private queue: QueuedJob[] = [];
  private activeCount = 0;
  private readonly concurrency = 4;

  public stats = {
    enqueued: 0,
    completed: 0,
    failed: 0,
    retried: 0,
    pending: 0,
    active: 0,
    avgDurationMs: 0,
  };
  private totalDurationMs = 0;

  enqueue(type: string, run: () => Promise<unknown>, maxAttempts = 3): string {
    const id = `job_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    this.queue.push({
      id,
      type,
      attempt: 0,
      maxAttempts,
      run,
      enqueuedAt: Date.now(),
    });
    this.stats.enqueued += 1;
    this.stats.pending = this.queue.length;
    setImmediate(() => this.drain());
    return id;
  }

  private drain() {
    while (this.activeCount < this.concurrency && this.queue.length > 0) {
      const job = this.queue.shift()!;
      this.activeCount += 1;
      this.stats.pending = this.queue.length;
      this.stats.active = this.activeCount;
      this.executeJob(job);
    }
  }

  private async executeJob(job: QueuedJob) {
    const start = performance.now();
    job.attempt += 1;
    try {
      await job.run();
      this.stats.completed += 1;
      const dur = performance.now() - start;
      this.totalDurationMs += dur;
      this.stats.avgDurationMs = Math.round((this.totalDurationMs / this.stats.completed) * 100) / 100;
    } catch (err) {
      if (job.attempt < job.maxAttempts) {
        this.stats.retried += 1;
        const delay = 300 * Math.pow(2, job.attempt - 1);
        setTimeout(() => {
          this.queue.push(job);
          this.stats.pending = this.queue.length;
          this.drain();
        }, delay);
      } else {
        this.stats.failed += 1;
        console.warn(`[QUEUE] Job ${job.type} (${job.id}) permanently failed:`, err instanceof Error ? err.message : 'Error');
      }
    } finally {
      this.activeCount = Math.max(0, this.activeCount - 1);
      this.stats.active = this.activeCount;
      setImmediate(() => this.drain());
    }
  }
}

export const backgroundQueue = new BackgroundQueue();

// ==========================================
// 6. OPENTELEMETRY TRACING & SLOW REQUEST LOGS
// ==========================================
export interface TelemetrySpan {
  traceId: string;
  spanId: string;
  name: string;
  method: string;
  path: string;
  statusCode: number;
  durationMs: number;
  timestamp: string;
  slow: boolean;
}

const recentSpans: TelemetrySpan[] = [];
const slowSpans: TelemetrySpan[] = [];
const MAX_SPANS = 200;
let pendingOtlpSpans: TelemetrySpan[] = [];
let otlpFlushScheduled = false;

function scheduleOtlpExport() {
  const endpoint = (process.env.OTEL_EXPORTER_OTLP_ENDPOINT || '').trim();
  if (!endpoint || otlpFlushScheduled || pendingOtlpSpans.length === 0) return;
  otlpFlushScheduled = true;
  setTimeout(async () => {
    otlpFlushScheduled = false;
    const batch = pendingOtlpSpans.splice(0, 50);
    if (batch.length === 0) return;
    try {
      const targetUrl = endpoint.endsWith('/v1/traces') ? endpoint : `${endpoint.replace(/\/+$/, '')}/v1/traces`;
      const payload = {
        resourceSpans: [
          {
            resource: {
              attributes: [
                { key: 'service.name', value: { stringValue: 'repara-backend' } },
                { key: 'cloud.region', value: { stringValue: process.env.SERVER_REGION || 'europe-west2' } },
              ],
            },
            scopeSpans: [
              {
                scope: { name: 'repara.http.tracer', version: '1.0.0' },
                spans: batch.map((s) => {
                  const endNs = BigInt(Date.parse(s.timestamp) * 1_000_000);
                  const startNs = endNs - BigInt(Math.max(1, Math.round(s.durationMs * 1_000_000)));
                  return {
                    traceId: s.traceId,
                    spanId: s.spanId,
                    name: s.name,
                    kind: 2,
                    startTimeUnixNano: String(startNs),
                    endTimeUnixNano: String(endNs),
                    attributes: [
                      { key: 'http.method', value: { stringValue: s.method } },
                      { key: 'http.route', value: { stringValue: s.path } },
                      { key: 'http.status_code', value: { intValue: String(s.statusCode) } },
                    ],
                  };
                }),
              },
            ],
          },
        ],
      };
      await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).catch(() => {});
    } catch {}
  }, 5000);
}

export function telemetryMiddleware(): express.RequestHandler {
  return (req, res, next) => {
    const startNs = process.hrtime.bigint();
    const incomingTp = String(req.headers.traceparent || '').trim();
    const tpMatch = incomingTp.match(/^00-([a-f0-9]{32})-([a-f0-9]{16})-[0-9]{2}$/i);
    const traceId = tpMatch ? tpMatch[1].toLowerCase() : crypto.randomBytes(16).toString('hex');
    const spanId = crypto.randomBytes(8).toString('hex');
    const traceparent = `00-${traceId}-${spanId}-01`;

    res.setHeader('traceparent', traceparent);
    res.setHeader('X-Trace-Id', traceId);
    res.setHeader('X-Instance-Id', `pid-${process.pid}`);

    const origWriteHead = res.writeHead.bind(res);
    (res as any).writeHead = function (...args: any[]) {
      if (!res.headersSent) {
        const durMs = Number(process.hrtime.bigint() - startNs) / 1e6;
        if (!res.getHeader('Server-Timing')) {
          res.setHeader('Server-Timing', `app;dur=${durMs.toFixed(1)}`);
        }
      }
      return origWriteHead(...args);
    };

    res.on('finish', () => {
      if (!req.path.startsWith('/api/')) return;
      const durMs = Math.round((Number(process.hrtime.bigint() - startNs) / 1e6) * 100) / 100;
      const slow = durMs > 250;
      const span: TelemetrySpan = {
        traceId,
        spanId,
        name: `${req.method} ${req.path}`,
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
        durationMs: durMs,
        timestamp: new Date().toISOString(),
        slow,
      };
      recentSpans.unshift(span);
      if (recentSpans.length > MAX_SPANS) recentSpans.length = MAX_SPANS;
      if (slow) {
        slowSpans.unshift(span);
        if (slowSpans.length > 50) slowSpans.length = 50;
        console.warn(`[OTEL SLOW SPAN] ${span.name} status=${span.statusCode} dur=${durMs}ms traceId=${traceId}`);
      }
      if (process.env.OTEL_EXPORTER_OTLP_ENDPOINT) {
        pendingOtlpSpans.push(span);
        if (pendingOtlpSpans.length > 200) pendingOtlpSpans.shift();
        scheduleOtlpExport();
      }
    });

    next();
  };
}

export function getTelemetrySummary() {
  const durations = recentSpans.map((s) => s.durationMs).sort((a, b) => a - b);
  const p = (pct: number) => (durations.length ? durations[Math.min(durations.length - 1, Math.floor((pct / 100) * durations.length))] : 0);
  return {
    totalRecorded: recentSpans.length,
    slowCount: slowSpans.length,
    p50Ms: p(50),
    p95Ms: p(95),
    recentSlowSpans: slowSpans.slice(0, 15),
    otlpConfigured: Boolean(process.env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim()),
  };
}

// ==========================================
// 7. PAGINATION HELPERS
// ==========================================
export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

export function parsePagination(req: express.Request, defaultLimit = 24, maxLimit = 100) {
  const rawPage = Number(req.query.page);
  const rawLimit = Number(req.query.limit);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(maxLimit, Math.floor(rawLimit)) : defaultLimit;
  const hasExplicitPagination = req.query.page !== undefined || req.query.limit !== undefined;
  return { page, limit, hasExplicitPagination };
}

export function paginateArray<T>(items: T[], page: number, limit: number): { items: T[]; pagination: PaginationMeta } {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * limit;
  const sliced = items.slice(start, start + limit);
  return {
    items: sliced,
    pagination: {
      page: safePage,
      limit,
      total,
      totalPages,
      hasMore: safePage < totalPages,
    },
  };
}

// ==========================================
// 8. REAL USER MONITORING (WEB VITALS STORE)
// ==========================================
export interface RumSample {
  metric: 'LCP' | 'INP' | 'CLS' | 'FCP' | 'TTFB';
  value: number;
  rating: 'good' | 'needs-improvement' | 'poor';
  path: string;
  effectiveType?: string;
  deviceMemory?: number;
  timestamp: string;
}

const rumSamples: RumSample[] = [];
const MAX_RUM_SAMPLES = 400;

export function recordRumMetric(sample: RumSample) {
  rumSamples.unshift(sample);
  if (rumSamples.length > MAX_RUM_SAMPLES) rumSamples.length = MAX_RUM_SAMPLES;
}

export function getRumSummary() {
  const metrics = ['LCP', 'INP', 'CLS', 'FCP', 'TTFB'] as const;
  const summary: Record<string, { count: number; p50: number; p75: number; p95: number; goodPct: number }> = {};

  for (const m of metrics) {
    const matched = rumSamples.filter((s) => s.metric === m);
    const vals = matched.map((s) => s.value).sort((a, b) => a - b);
    const q = (pct: number) =>
      vals.length ? Math.round(vals[Math.min(vals.length - 1, Math.floor((pct / 100) * vals.length))] * 1000) / 1000 : 0;
    const goodCount = matched.filter((s) => s.rating === 'good').length;
    summary[m] = {
      count: matched.length,
      p50: q(50),
      p75: q(75),
      p95: q(95),
      goodPct: matched.length ? Math.round((goodCount / matched.length) * 100) : 100,
    };
  }

  return {
    totalBeacons: rumSamples.length,
    metrics: summary,
    recentSamples: rumSamples.slice(0, 20),
  };
}

// ==========================================
// 9. SSR METADATA & INITIAL HTML SHELL RENDERER
// ==========================================
interface SsrRouteMeta {
  title: string;
  description: string;
  heading: string;
  subheading: string;
}

function getRouteMeta(pathname: string): SsrRouteMeta {
  if (pathname.startsWith('/marketplace')) {
    return {
      title: 'Repara Marketplace — Verified Artisans & Local Services',
      description: 'Browse verified plumbers, electricians, AC technicians, carpenters, and solar installers across Cameroon.',
      heading: 'Repara Service Marketplace',
      subheading: 'Verified technicians & artisans ready for direct booking across all 10 regions.',
    };
  }
  if (pathname.startsWith('/auth')) {
    return {
      title: 'Sign In or Join Repara — Artisans & Clients',
      description: 'Access your Repara account to book local experts or offer your skilled services.',
      heading: 'Welcome to Repara',
      subheading: 'Sign in or create an individual or enterprise account.',
    };
  }
  if (pathname.startsWith('/legal')) {
    return {
      title: 'Legal, Terms & Privacy Policy — Repara',
      description: 'Read Repara platform terms of service, privacy protections, and user safety rules.',
      heading: 'Repara Legal & Safety Policies',
      subheading: 'Privacy, security, and marketplace compliance information.',
    };
  }
  return {
    title: 'Repara — Trusted Artisans & Repair Pros in Cameroon',
    description: 'Hire verified plumbers, electricians, AC technicians, and skilled tradespeople across all 10 regions of Cameroon. Fast direct quotes.',
    heading: 'Find Trusted Artisans & Repair Pros Near You',
    subheading: 'Verified plumbers, electricians, AC technicians, solar specialists & carpenters across Cameroon.',
  };
}

function escapeJsonForHtml(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

export function injectSsrShellIntoHtml(
  html: string,
  pathname: string,
  bootstrapData: { gigs?: unknown[]; totalGigs?: number }
): string {
  const meta = getRouteMeta(pathname);
  const safeDataJson = escapeJsonForHtml(bootstrapData);

  const ssrShell = `<div id="root"><main data-ssr-shell="true" class="min-h-screen bg-coffee-dark text-cream flex flex-col items-center justify-center p-6 text-center"><img src="${resolveServerAssetUrl('/app-icon.webp')}" alt="Repara" width="64" height="64" class="rounded-2xl mb-4" /><h1 class="font-display text-2xl sm:text-4xl font-bold mb-2 text-cream">${meta.heading}</h1><p class="max-w-lg text-sm opacity-85">${meta.subheading}</p></main></div><script id="repara-ssr-data" type="application/json">${safeDataJson}</script>`;

  let result = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${meta.title}</title>`);
  result = result.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${meta.description}" />`
  );
  result = result.replace('<div id="root"></div>', ssrShell);
  return result;
}
