type WebVitalName = 'LCP' | 'INP' | 'CLS' | 'FCP' | 'TTFB';

interface RumSample {
  name: WebVitalName;
  value: number;
  rating: 'good' | 'needs-improvement' | 'poor';
  path: string;
  connectionType?: string;
  deviceMemory?: number;
}

const queuedSamples = new Map<WebVitalName, RumSample>();
let initialized = false;
let flushTimer: number | null = null;

function rateMetric(name: WebVitalName, value: number): 'good' | 'needs-improvement' | 'poor' {
  switch (name) {
    case 'LCP':
      return value <= 2500 ? 'good' : value <= 4000 ? 'needs-improvement' : 'poor';
    case 'INP':
      return value <= 200 ? 'good' : value <= 500 ? 'needs-improvement' : 'poor';
    case 'CLS':
      return value <= 0.1 ? 'good' : value <= 0.25 ? 'needs-improvement' : 'poor';
    case 'FCP':
      return value <= 1800 ? 'good' : value <= 3000 ? 'needs-improvement' : 'poor';
    case 'TTFB':
      return value <= 800 ? 'good' : value <= 1800 ? 'needs-improvement' : 'poor';
  }
}

function getDeviceHints(): { connectionType?: string; deviceMemory?: number } {
  const nav = navigator as Navigator & {
    connection?: { effectiveType?: string };
    deviceMemory?: number;
  };
  return {
    connectionType: nav.connection?.effectiveType,
    deviceMemory: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : undefined,
  };
}

function recordVital(name: WebVitalName, value: number) {
  if (!Number.isFinite(value) || value < 0) return;
  const rounded = name === 'CLS' ? Math.round(value * 10000) / 10000 : Math.round(value);
  const hints = getDeviceHints();
  queuedSamples.set(name, {
    name,
    value: rounded,
    rating: rateMetric(name, rounded),
    path: window.location.pathname,
    connectionType: hints.connectionType,
    deviceMemory: hints.deviceMemory,
  });

  if (flushTimer === null) {
    flushTimer = window.setTimeout(() => {
      flushTimer = null;
      flushRumSamples();
    }, 3500);
  }
}

export function flushRumSamples(): void {
  if (queuedSamples.size === 0) return;
  const metrics = Array.from(queuedSamples.values());
  queuedSamples.clear();

  const payload = JSON.stringify({ metrics });
  try {
    if (typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      const sent = navigator.sendBeacon('/api/rum', blob);
      if (sent) return;
    }
    void fetch('/api/rum', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
      credentials: 'same-origin',
    }).catch(() => {});
  } catch {
    // Telemetry must never degrade UX
  }
}

export function initRumObserver(): void {
  if (initialized || typeof window === 'undefined' || typeof PerformanceObserver === 'undefined') {
    return;
  }
  initialized = true;

  try {
    const navEntries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    if (navEntries.length > 0 && navEntries[0].responseStart > 0) {
      recordVital('TTFB', navEntries[0].responseStart);
    }
  } catch {
    // Ignore unsupported entry types
  }

  try {
    const paintObserver = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.name === 'first-contentful-paint') {
          recordVital('FCP', entry.startTime);
          paintObserver.disconnect();
        }
      }
    });
    paintObserver.observe({ type: 'paint', buffered: true });
  } catch {
    // Ignore
  }

  try {
    let latestLcp = 0;
    const lcpObserver = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      const last = entries[entries.length - 1];
      if (last) {
        latestLcp = last.startTime;
        recordVital('LCP', latestLcp);
      }
    });
    lcpObserver.observe({ type: 'largest-contentful-paint', buffered: true });
  } catch {
    // Ignore
  }

  try {
    let clsScore = 0;
    const clsObserver = new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as Array<PerformanceEntry & { value?: number; hadRecentInput?: boolean }>) {
        if (!entry.hadRecentInput && typeof entry.value === 'number') {
          clsScore += entry.value;
          recordVital('CLS', clsScore);
        }
      }
    });
    clsObserver.observe({ type: 'layout-shift', buffered: true });
  } catch {
    // Ignore
  }

  try {
    let maxInp = 0;
    const inpObserver = new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as Array<PerformanceEntry & { duration: number; interactionId?: number }>) {
        if ((entry.interactionId || entry.entryType === 'first-input') && entry.duration > maxInp) {
          maxInp = entry.duration;
          recordVital('INP', maxInp);
        }
      }
    });
    inpObserver.observe({ type: 'event', buffered: true } as PerformanceObserverInit);
  } catch {
    try {
      const fidObserver = new PerformanceObserver((list) => {
        const first = list.getEntries()[0] as (PerformanceEntry & { processingStart?: number }) | undefined;
        if (first && typeof first.processingStart === 'number') {
          recordVital('INP', Math.max(0, first.processingStart - first.startTime));
          fidObserver.disconnect();
        }
      });
      fidObserver.observe({ type: 'first-input', buffered: true });
    } catch {
      // Ignore
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushRumSamples();
    }
  });
  window.addEventListener('pagehide', flushRumSamples);
}
