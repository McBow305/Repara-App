import type { Request, Response } from 'express';

export type OrderEventType = 'order:created' | 'order:updated';

export interface OrderEventPayload {
  id: string;
  buyerId: string;
  sellerId: string;
  gigId?: string;
  status: string;
  isBuyerConfirmed?: boolean;
  expectedDeliveryTime?: string;
  createdAt?: string;
  acceptedAt?: string;
  deliveredAt?: string;
  completedAt?: string;
  updatedAt?: string;
  price?: number;
  buyerName?: string;
  sellerName?: string;
  gigTitleEn?: string;
  gigTitleFr?: string;
  gigMediaUrl?: string;
  gigPrice?: number;
}

const MAX_CONNECTIONS_PER_USER = 6;
const HEARTBEAT_INTERVAL_MS = 25_000;

const clientsByUser = new Map<string, Set<Response>>();

export function subscribeOrderEvents(userId: string, req: Request, res: Response): void {
  let set = clientsByUser.get(userId);
  if (!set) {
    set = new Set<Response>();
    clientsByUser.set(userId, set);
  }

  // Cap concurrent tabs per user to avoid unbounded memory growth
  if (set.size >= MAX_CONNECTIONS_PER_USER) {
    const oldest = set.values().next().value;
    if (oldest) {
      set.delete(oldest);
      try {
        oldest.end();
      } catch {
        // ignore already closed socket
      }
    }
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  set.add(res);

  // Advise EventSource reconnection interval and confirm open stream
  try {
    res.write(`retry: 3000\nevent: ready\ndata: ${JSON.stringify({ ok: true })}\n\n`);
  } catch {
    set.delete(res);
    return;
  }

  const heartbeat = setInterval(() => {
    try {
      res.write(': heartbeat\n\n');
    } catch {
      cleanup();
    }
  }, HEARTBEAT_INTERVAL_MS);

  let closed = false;
  const cleanup = () => {
    if (closed) return;
    closed = true;
    clearInterval(heartbeat);
    const active = clientsByUser.get(userId);
    if (active) {
      active.delete(res);
      if (active.size === 0) {
        clientsByUser.delete(userId);
      }
    }
  };

  req.on('close', cleanup);
  req.on('aborted', cleanup);
  res.on('close', cleanup);
}

export function emitOrderEvent(
  userIds: Array<string | undefined | null>,
  type: OrderEventType,
  order: OrderEventPayload
): void {
  const uniqueUsers = new Set(
    userIds.map((id) => (typeof id === 'string' ? id.trim() : '')).filter(Boolean)
  );
  if (uniqueUsers.size === 0) return;

  const frame = `event: ${type}\ndata: ${JSON.stringify({ type, order })}\n\n`;
  for (const uid of uniqueUsers) {
    const sockets = clientsByUser.get(uid);
    if (!sockets || sockets.size === 0) continue;
    for (const res of Array.from(sockets)) {
      try {
        res.write(frame);
      } catch {
        sockets.delete(res);
      }
    }
    if (sockets.size === 0) {
      clientsByUser.delete(uid);
    }
  }
}
