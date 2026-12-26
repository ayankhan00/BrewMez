import type { Response } from 'express';

/** Section 9: an in-memory SSE hub. One API instance in R1, so no pub/sub yet. */
export const REALTIME_EVENTS = [
  'order.created',
  'order.updated',
  'ticket.updated',
  'table.updated',
  'availability.changed',
  'menu.changed',
  'session.revoked',
] as const;
export type RealtimeEvent = (typeof REALTIME_EVENTS)[number];

/** Who a staff stream belongs to, so it can be cut when that login ends. */
export interface StreamOwner {
  userId: string;
  sessionId: string;
}

interface Subscriber {
  res: Response;
  owner?: StreamOwner | undefined;
  heartbeat: NodeJS.Timeout;
}

const channels = new Map<string, Set<Subscriber>>();
let nextId = 1;

export function branchChannel(branchId: string): string {
  return `branch:${branchId}`;
}

export function deviceChannel(deviceSessionId: string): string {
  return `device:${deviceSessionId}`;
}

export function subscribe(res: Response, channel: string, owner?: StreamOwner): void {
  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  res.write('retry: 3000\n\n');

  const heartbeat = setInterval(() => {
    if (!res.writableEnded) res.write(': heartbeat\n\n');
  }, 25_000);
  heartbeat.unref();

  let subscribers = channels.get(channel);
  if (!subscribers) {
    subscribers = new Set();
    channels.set(channel, subscribers);
  }
  const subscriber: Subscriber = { res, owner, heartbeat };
  subscribers.add(subscriber);

  const cleanup = () => {
    clearInterval(heartbeat);
    subscribers.delete(subscriber);
    if (subscribers.size === 0 && channels.get(channel) === subscribers) channels.delete(channel);
    res.off('close', cleanup);
  };
  res.once('close', cleanup);
}

export function publish(channel: string, event: RealtimeEvent, data: object): void {
  const subscribers = channels.get(channel);
  if (!subscribers || subscribers.size === 0) return;
  const payload = `event: ${event}\nid: ${nextId++}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const subscriber of subscribers) {
    if (!subscriber.res.writableEnded) subscriber.res.write(payload);
  }
}

/** Ends every stream on a channel; the browser's next connect is refused by authentication. */
export function closeChannel(channel: string): void {
  for (const subscriber of [...(channels.get(channel) ?? [])]) subscriber.res.end();
}

/** Ends the live streams of staff logins that were just signed out or revoked. */
export function closeStaffStreams(matches: (owner: StreamOwner) => boolean): void {
  for (const subscribers of [...channels.values()]) {
    for (const subscriber of [...subscribers]) {
      if (subscriber.owner && matches(subscriber.owner)) subscriber.res.end();
    }
  }
}

/** Tests reset the hub between cases; the server never clears live connections. */
export function clearHub(): void {
  for (const subscribers of channels.values()) {
    for (const subscriber of subscribers) clearInterval(subscriber.heartbeat);
    subscribers.clear();
  }
  channels.clear();
  nextId = 1;
}
