import type {
  BlockDeviceRequest,
  Floor,
  FloorPendingOrder,
  Order,
  RecentlyClosedSession,
  RejectOrderRequest,
} from '@brewmez/shared';
import { formatMoney, REJECT_REASONS } from '@brewmez/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Alert, Button, Dialog, EmptyState, ErrorState, Loading, Section } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useStaffEvents } from '../../lib/events';
import { useOnline } from '../../lib/online';
import { useMe } from '../../lib/session';
import { playChime, soundUnlocked } from '../../lib/sound';
import { ProductImage } from '../../components/ProductImage';

const REASON_LABEL = REJECT_REASONS;
const REASON_KEYS = Object.keys(REJECT_REASONS) as RejectOrderRequest['reason'][];

function useFloor() {
  const events = useStaffEvents();
  const floor = useQuery({
    queryKey: ['floor'],
    queryFn: () => api.get<Floor>('/api/s/floor'),
    refetchInterval: events.unstable ? 10_000 : false,
  });
  return { floor, unstable: events.unstable };
}

/** S2: pending approvals, the tables grid and ready-to-serve tickets. */
export function FloorPage() {
  const me = useMe();
  const online = useOnline();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { floor } = useFloor();
  const isManager = me.data?.user.role === 'manager' || me.data?.user.role === 'owner';
  const toast = (location.state as { toast?: string } | null)?.toast;
  const recentlyClosed = useQuery({
    queryKey: ['recently-closed'],
    queryFn: () => api.get<RecentlyClosedSession[]>('/api/s/table-sessions/recent'),
    enabled: isManager,
  });
  const [rejecting, setRejecting] = useState<FloorPendingOrder | null>(null);
  const [blocking, setBlocking] = useState<FloorPendingOrder | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [occupiedOnly, setOccupiedOnly] = useState(false);
  const [reason, setReason] = useState<RejectOrderRequest['reason']>('table_empty');
  const [note, setNote] = useState('');
  const [blockReason, setBlockReason] = useState('');
  const [blockDuration, setBlockDuration] = useState<1 | 24 | 168>(24);
  const [actionError, setActionError] = useState<unknown>(null);
  const [pauseConfirm, setPauseConfirm] = useState(false);
  const [flashing, setFlashing] = useState<Set<string>>(new Set());
  const seen = useRef<Set<string> | null>(null);

  const pendingIds = floor.data?.pending.map((order) => order.id).join(',') ?? '';
  useEffect(() => {
    if (!floor.data) return;
    const ids = new Set(floor.data.pending.map((order) => order.id));
    if (!seen.current) {
      seen.current = ids;
      return;
    }
    const fresh = [...ids].filter((id) => !seen.current!.has(id));
    seen.current = ids;
    if (fresh.length === 0) return;
    if (soundUnlocked()) playChime();
    setFlashing((current) => new Set([...current, ...fresh]));
    const timer = setTimeout(() => {
      setFlashing((current) => {
        const next = new Set(current);
        for (const id of fresh) next.delete(id);
        return next;
      });
    }, 3000);
    return () => clearTimeout(timer);
  }, [pendingIds, floor.data]);

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ['floor'] });

  const accept = useMutation({
    mutationFn: (id: string) => api.post<Order>(`/api/s/orders/${id}/accept`),
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['floor'] });
    },
    onError: (error) => setActionError(error),
  });

  const reject = useMutation({
    mutationFn: (input: { id: string; body: RejectOrderRequest }) =>
      api.post<Order>(`/api/s/orders/${input.id}/reject`, input.body),
    onSuccess: async () => {
      setRejecting(null);
      setNote('');
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['floor'] });
    },
    onError: (error) => setActionError(error),
  });

  const block = useMutation({
    mutationFn: (body: BlockDeviceRequest) => api.post<{ ok: true }>('/api/s/devices/block', body),
    onSuccess: async () => {
      setBlocking(null);
      setBlockReason('');
      setBlockDuration(24);
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['floor'] });
    },
    onError: (error) => setActionError(error),
  });

  const serving = useMutation({
    mutationFn: (id: string) =>
      api.post<Order>(`/api/s/tickets/${id}/status`, { to: 'served' }),
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['floor'] });
    },
    onError: (error) => setActionError(error),
  });

  const ordering = useMutation({
    mutationFn: (enabled: boolean) => api.post<{ ok: true }>('/api/s/ordering', { enabled }),
    onSuccess: invalidate,
    onError: (error) => setActionError(error),
  });

  const reopen = useMutation({
    mutationFn: (sessionId: string) =>
      api.post<{ sessionId: string }>(`/api/s/table-sessions/${sessionId}/reopen`),
    onSuccess: () => {
      setActionError(null);
      invalidate();
      void queryClient.invalidateQueries({ queryKey: ['recently-closed'] });
    },
    onError: (error) => setActionError(error),
  });

  if (me.isSuccess && me.data.user.role !== 'floor' && me.data.user.role !== 'manager' && me.data.user.role !== 'owner') {
    return <Alert tone="info">The floor screen is for floor, manager and owner. Open your station screen.</Alert>;
  }
  if (floor.isPending) return <Loading label="Loading the floor" />;
  if (floor.isError) {
    return <ErrorState error={floor.error} onRetry={() => void floor.refetch()} />;
  }

  const data = floor.data;
  const occupied = data.tables.filter(table => table.state !== 'empty');
  const busy = accept.isPending || reject.isPending || block.isPending || ordering.isPending || serving.isPending || reopen.isPending;

  return (
    <div className="space-y-4">
      {!online && <Alert tone="warning">You are offline. Actions are disabled.</Alert>}
      {toast && <Alert tone="info">{toast}</Alert>}
      {Boolean(actionError) && <Alert tone="error">{errorMessage(actionError)}</Alert>}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h1 className="page-title">Floor</h1>
          {data.orderingEnabled ? (
            <span className="rounded-full bg-green-100 px-2 py-2 text-xs font-medium text-green-800">
              Ordering open
            </span>
          ) : (
            <span className="rounded-full bg-red-100 px-2 py-2 text-xs font-medium text-red-800">
              Ordering paused
            </span>
          )}
        </div>
        <div className="flex gap-2">
          <Button
            variant={data.orderingEnabled ? 'secondary' : 'primary'}
            className="min-h-14"
            disabled={!online || busy}
            onClick={() => setPauseConfirm(true)}
          >
            {data.orderingEnabled ? 'Pause ordering' : 'Resume ordering'}
          </Button>
          <Link
            to="/staff/new-order"
            className="inline-flex min-h-14 items-center rounded-lg bg-brand-700 px-6 text-sm font-semibold text-white transition hover:bg-brand-800"
          >
            New order
          </Link>
        </div>
      </div>

      <nav aria-label="Floor overview" className="floor-jumps grid grid-cols-3 gap-2 sm:gap-4">
        <a className="ambient amb-fillet" href="#approvals"><strong>{data.pending.length}</strong>Pending</a>
        <a className="ambient amb-fillet" href="#tables"><strong>{occupied.length}/{data.tables.length}</strong>In use</a>
        <a className="ambient amb-fillet" href="#ready" data-ready={data.readyTickets.length > 0}>
          <strong>{data.readyTickets.length}</strong>Ready
        </a>
      </nav>

      <Section id="approvals" title={`Pending approvals (${data.pending.length})`}>
        {data.pending.length === 0 ? (
          <EmptyState>No orders waiting.</EmptyState>
        ) : (
          <ul className="space-y-4">
            {data.pending.map((order) => (
              <li
                key={order.id}
                className={`rounded-xl border p-4 transition ${
                  flashing.has(order.id)
                    ? 'border-amber-400 bg-amber-50'
                    : 'border-stone-200 bg-white'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-lg font-bold text-stone-900">
                      Table {order.tableLabel} · {order.shortCode}
                      {order.newDevice && (
                        <span className="ml-2 rounded bg-blue-100 px-2 py-2 text-xs font-medium text-blue-800">
                          New device
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-stone-600">
                      {order.minutesWaiting} min waiting · {order.deviceLabel} ·{' '}
                      {order.paymentPref === 'table' ? 'Pay at table' : 'Pay at counter'}
                    </p>
                    <ul className="mt-4 space-y-2 text-base text-stone-800">
                      {order.items.slice(0, 3).map((line) => (
                        <li key={line.id} className="flex items-center gap-2">
                          <ProductImage name={line.itemName} />
                          <span className="min-w-0 break-words">
                            <strong>{line.quantity}× {line.itemName}</strong>
                            <span className="block text-sm text-stone-600">{line.sizeName}</span>
                          </span>
                        </li>
                      ))}
                      {order.items.length > 3 && (
                        <li className="text-stone-600">and {order.items.length - 3} more</li>
                      )}
                    </ul>
                    {order.note && <p className="mt-2 text-xs text-stone-600">Note: {order.note}</p>}
                  </div>
                  <div className="text-right max-sm:w-full">
                    <p className="text-lg font-bold text-stone-900 tabular-nums">
                      {formatMoney(order.totalMinor, data.currency)}
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-2 max-sm:[&>button]:px-2 sm:flex sm:flex-wrap sm:justify-end">
                      <Button
                        variant="success" className="min-h-14"
                        disabled={!online || busy}
                        onClick={() => accept.mutate(order.id)}
                      >
                        Accept
                      </Button>
                      <Button
                        variant="secondary"
                        className="min-h-14"
                        disabled={!online || busy}
                        onClick={() => {
                          setRejecting(order);
                          setReason('table_empty');
                          setNote('');
                        }}
                      >
                        Reject
                      </Button>
                      {order.clientDeviceId && (
                        <Button
                          variant="ghost"
                          className="min-h-14 text-red-700! dark-action"
                          disabled={!online || busy}
                          onClick={() => {
                            setBlocking(order);
                            setBlockReason('');
                            setBlockDuration(24);
                          }}
                        >
                          Block device
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        className="min-h-14"
                        onClick={() => setViewing(order.id)}
                      >
                        View order
                      </Button>
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section id="tables" title="Tables" actions={
        <label className="flex min-h-12 cursor-pointer items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={occupiedOnly} className="size-5"
            onChange={event => setOccupiedOnly(event.target.checked)} />
          Hide empty
        </label>
      }>
        {data.tables.length === 0 ? (
          <EmptyState>No tables yet.</EmptyState>
        ) : occupiedOnly && !occupied.length ? (
          <EmptyState>All tables are empty.</EmptyState>
        ) : (
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {(occupiedOnly ? occupied : data.tables).map((table) => (
              <li
                key={table.id}
                className={`overflow-hidden rounded-xl border ${
                  table.stale
                    ? 'border-amber-500 bg-amber-50'
                    : table.state === 'ready'
                      ? 'border-amber-400 bg-amber-50'
                      : table.state === 'occupied'
                        ? 'border-brand-300 bg-brand-50 ambient'
                        : 'border-dashed border-stone-300 bg-stone-50'
                }`}
              >
                {table.state === 'empty' ? (
                  <div className="p-4">
                    <p className="text-xl font-bold text-stone-600">{table.label}</p>
                    <p className="text-sm text-stone-600">Empty</p>
                  </div>
                ) : (
                  <Link to={`/staff/tables/${table.id}`} className="block h-full p-4 transition hover:bg-brand-50">
                    <p className="text-xl font-bold text-stone-900">{table.label}</p>
                    <p className="text-sm font-medium text-stone-600 capitalize">{table.state}</p>
                    <p className="mt-2 text-base font-semibold text-stone-900 tabular-nums">
                      {formatMoney(table.runningTotalMinor, data.currency)}
                    </p>
                    <p className="text-xs text-stone-600">
                      {table.minutesOpen ?? 0} min open
                      {table.readyCount > 0 ? ` · ${table.readyCount} ready` : ''}
                    </p>
                    {table.stale && (
                      <p className="mt-2 text-xs font-medium text-amber-800">
                        Open a long time, check this table
                      </p>
                    )}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>

      {isManager && recentlyClosed.data && recentlyClosed.data.length > 0 && (
        <Section title="Recently closed" description="Last 30 minutes. Reopen inside the window.">
          <ul className="divide-y divide-stone-100">
            {recentlyClosed.data.map((session) => (
              <li key={session.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <p className="text-sm font-medium text-stone-900">Table {session.tableLabel}</p>
                  <p className="text-xs text-stone-600">
                    {formatMoney(session.totalMinor, data.currency)} · {session.closeReason.replace('_', ' ')}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  className="min-h-14"
                  disabled={!online || busy || !session.reopenable}
                  onClick={() => reopen.mutate(session.id)}
                >
                  {session.reopenable ? 'Reopen' : 'Reopen window passed'}
                </Button>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section id="ready" title={`Ready to serve (${data.readyTickets.length})`}>
        {data.readyTickets.length === 0 ? (
          <EmptyState>Nothing ready right now.</EmptyState>
        ) : (
          <ul className="space-y-2">
            {data.readyTickets.map((ticket) => (
              <li
                key={ticket.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-stone-200 p-2"
              >
                <span className="text-sm text-stone-800">
                  Table {ticket.tableLabel} · {ticket.shortCode} ·{' '}
                  <span className="capitalize">{ticket.station}</span>
                </span>
                <Button
                  variant="success" className="min-h-14"
                  disabled={!online || busy}
                  onClick={() => serving.mutate(ticket.id)}
                >
                  Mark served
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Dialog
        open={pauseConfirm}
        title={data.orderingEnabled ? 'Pause ordering?' : 'Resume ordering?'}
        onClose={() => setPauseConfirm(false)}
        footer={
          <>
            <Button variant="secondary" className="min-h-14" onClick={() => setPauseConfirm(false)}>
              Cancel
            </Button>
            <Button
              className="min-h-14"
              disabled={ordering.isPending}
              onClick={() => {
                ordering.mutate(!data.orderingEnabled, {
                  onSettled: () => setPauseConfirm(false),
                });
              }}
            >
              {data.orderingEnabled ? 'Pause ordering' : 'Resume ordering'}
            </Button>
          </>
        }
      >
        <p className="text-sm text-stone-600">
          {data.orderingEnabled
            ? 'New customer orders will be refused. Orders already pending or accepted are not affected.'
            : 'Customers can place orders again.'}
        </p>
      </Dialog>

      <Dialog
        open={Boolean(rejecting)}
        title={rejecting ? `Reject ${rejecting.shortCode}` : 'Reject order'}
        onClose={() => setRejecting(null)}
        footer={
          <>
            <Button variant="secondary" className="min-h-14" onClick={() => setRejecting(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              className="min-h-14"
              disabled={reject.isPending}
              onClick={() => {
                if (rejecting) reject.mutate({ id: rejecting.id, body: { reason, note: note.trim() || undefined } });
              }}
            >
              Reject order
            </Button>
          </>
        }
      >
        <p className="text-sm text-stone-600">Choose a reason. The customer sees it.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {REASON_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setReason(key)}
              className={`min-h-14 rounded-md border px-4 text-sm ${
                reason === key
                  ? 'border-brand-700 bg-brand-700 text-white'
                  : 'border-stone-300 bg-white text-stone-700'
              }`}
            >
              {REASON_LABEL[key]}
            </button>
          ))}
        </div>
        <label className="mt-4 block text-sm font-medium text-stone-700" htmlFor="reject-note">
          Note (optional)
        </label>
        <textarea
          id="reject-note"
          value={note}
          maxLength={200}
          onChange={(event) => setNote(event.target.value)}
          className="mt-2 w-full rounded-md border border-stone-300 px-4 py-2 text-sm"
        />
      </Dialog>

      <Dialog
        open={Boolean(blocking)}
        title={blocking ? `Block ${blocking.deviceLabel}` : 'Block device'}
        onClose={() => setBlocking(null)}
        footer={
          <>
            <Button variant="secondary" className="min-h-14" onClick={() => setBlocking(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              className="min-h-14"
              disabled={block.isPending}
              onClick={() => {
                if (!blocking?.clientDeviceId) return;
                block.mutate({
                  clientDeviceId: blocking.clientDeviceId,
                  reason: blockReason.trim() || undefined,
                  durationHours: blockDuration,
                });
              }}
            >
              Block device
            </Button>
          </>
        }
      >
        <p className="text-sm text-stone-600">
          Blocking signs this phone out and refuses new orders from it at this branch.
        </p>
        {blocking && (
          <dl className="mt-4 space-y-2 text-sm text-stone-700">
            <div>
              <dt className="inline font-medium">Device: </dt>
              <dd className="inline">{blocking.deviceLabel}</dd>
            </div>
            <div>
              <dt className="inline font-medium">First appeared: </dt>
              <dd className="inline">
                {blocking.deviceFirstSeenAt
                  ? new Date(blocking.deviceFirstSeenAt).toLocaleString()
                  : 'This order'}
              </dd>
            </div>
          </dl>
        )}
        <p className="mt-4 text-sm font-medium text-stone-700">Duration</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {([1, 24, 168] as const).map((hours) => (
            <button
              key={hours}
              type="button"
              onClick={() => setBlockDuration(hours)}
              className={`min-h-14 rounded-md border px-4 text-sm ${
                blockDuration === hours
                  ? 'border-brand-700 bg-brand-700 text-white'
                  : 'border-stone-300 bg-white text-stone-700'
              }`}
            >
              {hours === 1 ? '1 hour' : hours === 24 ? '24 hours' : '7 days'}
            </button>
          ))}
        </div>
        <label className="mt-4 block text-sm font-medium text-stone-700" htmlFor="block-reason">
          Reason (optional)
        </label>
        <textarea
          id="block-reason"
          value={blockReason}
          maxLength={200}
          onChange={(event) => setBlockReason(event.target.value)}
          className="mt-2 w-full rounded-md border border-stone-300 px-4 py-2 text-sm"
        />
      </Dialog>

      <ViewOrderDialog orderId={viewing} currency={data.currency} onClose={() => setViewing(null)} />
    </div>
  );
}

function ViewOrderDialog({
  orderId,
  currency,
  onClose,
}: {
  orderId: string | null;
  currency: string;
  onClose: () => void;
}) {
  const order = useQuery({
    queryKey: ['staff-order', orderId],
    queryFn: () => api.get<Order>(`/api/s/orders/${orderId}`),
    enabled: Boolean(orderId),
  });

  return (
    <Dialog open={Boolean(orderId)} title="Order" onClose={onClose}>
      {order.isPending && <Loading label="Loading the order" />}
      {order.isError && <ErrorState error={order.error} onRetry={() => void order.refetch()} />}
      {order.data && (
        <div className="space-y-4 text-sm">
          <p className="font-semibold text-stone-900">{order.data.shortCode}</p>
          <ul className="space-y-2">
            {order.data.items.map((line) => (
              <li key={line.id} className="flex items-start gap-2">
                <ProductImage name={line.itemName} />
                <span className="min-w-0 flex-1 break-words">
                  {line.quantity}× {line.itemName} ({line.sizeName}){line.options.length > 0 && ` · ${line.options.map((option) => option.name).join(', ')}`}
                  {line.note && <span className="block text-xs text-stone-600">{line.note}</span>}
                </span>
                <span>{formatMoney(line.lineTotalMinor, currency)}</span>
              </li>
            ))}
          </ul>
          {order.data.note && <p className="text-stone-600">Note: {order.data.note}</p>}
          <p className="text-stone-600">
            {order.data.paymentPref === 'table' ? 'Pay at table' : 'Pay at counter'}
          </p>
        </div>
      )}
    </Dialog>
  );
}
