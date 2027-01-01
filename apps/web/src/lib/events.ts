import type { QueryClient } from '@tanstack/react-query';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

const EVENT_NAMES = [
  'order.created',
  'order.updated',
  'ticket.updated',
  'table.updated',
  'availability.changed',
  'menu.changed',
  'session.revoked',
] as const;

const FAILURES_BEFORE_POLLING = 3;
const RETRY_MIN_MS = 3_000;
const RETRY_MAX_MS = 30_000;

interface Stream {
  addListener: (listener: (unstable: boolean) => void) => () => void;
}

/**
 * Section 9: one EventSource per path, shared by every component on the page, because browsers
 * allow only six HTTP/1.1 connections per site. Clients never patch state from the payload; they
 * invalidate the matching query keys. While the stream is down the callers poll instead.
 */
function createStream(
  path: string,
  queryClient: QueryClient,
  keys: readonly string[][],
  onEmpty: () => void,
): Stream {
  const listeners = new Set<(unstable: boolean) => void>();
  let source: EventSource | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let retryMs = RETRY_MIN_MS;
  let failures = 0;
  let unstable = false;

  const refresh = () => {
    for (const key of keys) void queryClient.invalidateQueries({ queryKey: key });
  };
  const setUnstable = (value: boolean) => {
    if (unstable === value) return;
    unstable = value;
    for (const listener of listeners) listener(value);
  };

  const connect = () => {
    const current = new EventSource(path, { withCredentials: true });
    source = current;
    current.onopen = () => {
      failures = 0;
      retryMs = RETRY_MIN_MS;
      setUnstable(false);
      refresh();
    };
    current.onerror = () => {
      failures += 1;
      // EventSource only reconnects after a network drop. When the server answers with an error
      // (a restart behind the proxy, an ended session) it closes for good, so retry it here.
      if (current.readyState === EventSource.CLOSED) {
        setUnstable(true);
        refresh();
        retryTimer = setTimeout(connect, retryMs);
        retryMs = Math.min(retryMs * 2, RETRY_MAX_MS);
      } else if (failures >= FAILURES_BEFORE_POLLING) {
        setUnstable(true);
      }
    };
    if (path === '/api/s/events') {
      current.addEventListener('menu.changed', () => {
        void queryClient.invalidateQueries({ queryKey: ['me'] });
      });
    }
    for (const event of EVENT_NAMES) current.addEventListener(event, refresh);
  };

  return {
    addListener(listener) {
      listeners.add(listener);
      listener(unstable);
      if (listeners.size === 1) connect();
      return () => {
        listeners.delete(listener);
        if (listeners.size > 0) return;
        clearTimeout(retryTimer);
        source?.close();
        onEmpty();
      };
    },
  };
}

const streams = new Map<string, Stream>();

function useEvents(
  path: string,
  keys: readonly string[][],
  enabled: boolean,
): { unstable: boolean } {
  const queryClient = useQueryClient();
  const [unstable, setUnstable] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let stream = streams.get(path);
    if (!stream) {
      stream = createStream(path, queryClient, keys, () => streams.delete(path));
      streams.set(path, stream);
    }
    return stream.addListener(setUnstable);
  }, [path, keys, enabled, queryClient]);

  return { unstable };
}

const STAFF_KEYS = [
  ['me'],
  ['floor'],
  ['staff-order'],
  ['staff-menu'],
  ['station-tickets'],
  ['availability'],
  ['staff-bill'],
  ['recently-closed'],
  ['order-history'],
  ['staff-order-detail'],
  ['today'],
];

const CUSTOMER_KEYS = [
  ['customer-menu'],
  ['customer-orders'],
  ['customer-order'],
  ['customer-bill'],
];

export function useStaffEvents(enabled = true): { unstable: boolean } {
  return useEvents('/api/s/events', STAFF_KEYS, enabled);
}

export function useCustomerEvents(enabled: boolean): { unstable: boolean } {
  return useEvents('/api/c/events', CUSTOMER_KEYS, enabled);
}
