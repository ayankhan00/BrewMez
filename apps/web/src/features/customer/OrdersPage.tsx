import { MenuArt, productPhoto } from '../../components/MenuArt';
import type { CustomerMenu, Order, OrderTicket } from '@brewmez/shared';
import { formatMoney, REJECT_REASONS } from '@brewmez/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { Icon } from '../../components/icons';
import {
  Alert,
  Button,
  EmptyState,
  ErrorState,
  Loading,
  OfflineBanner,
  UnstableBanner,
} from '../../components/ui';
import { api, ApiError, errorMessage } from '../../lib/api';
import { fetchMenu } from '../../lib/customer-api';
import { useCustomerEvents } from '../../lib/events';
import { useOnline } from '../../lib/online';
import { loadSession } from '../../lib/table';
import { PrivacyFooter, ScanScreen } from './ScanScreen';
import { useCart } from './store';

const STATUS_LABEL: Record<Order['status'], string> = {
  pending: 'Pending',
  accepted: 'Accepted',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  expired: 'Expired',
  completed: 'Completed',
};

const STATUS_TONE: Record<Order['status'], string> = {
  pending: 'bg-amber-100 text-amber-800',
  accepted: 'bg-blue-100 text-blue-800',
  rejected: 'bg-red-100 text-red-800',
  cancelled: 'bg-stone-200 text-stone-700',
  expired: 'bg-stone-200 text-stone-700',
  completed: 'bg-green-100 text-green-800',
};

const STATION_LABEL = { bar: 'Drinks', kitchen: 'Food' } as const;
const PROGRESS = [
  { status: 'new', label: 'Received' },
  { status: 'preparing', label: 'Preparing' },
  { status: 'ready', label: 'Ready' },
  { status: 'served', label: 'Served' },
] as const;

function when(iso: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));
}

function summary(order: Order): string {
  const names = order.items.map((line) => `${line.quantity}× ${line.itemName}`);
  if (names.length <= 2) return names.join(', ');
  return `${names.slice(0, 2).join(', ')} +${names.length - 2} more`;
}

function countdown(expiresAt: string, now: number): string {
  const seconds = Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function SessionExpired() {
  return (
    <ScanScreen
      title="Scan again"
      message="This table session ended, please scan the QR code on your table again."
    />
  );
}

function useOrders(session: ReturnType<typeof loadSession>, unstable: boolean) {
  return useQuery({
    queryKey: ['customer-orders'],
    queryFn: () => api.get<Order[]>('/api/c/orders'),
    enabled: Boolean(session),
    refetchInterval: unstable ? 10_000 : false,
  });
}

/** C5 list: this device's orders from the last 24 hours, newest first. */
export function OrdersPage() {
  const session = loadSession();
  const online = useOnline();
  const { unstable } = useCustomerEvents(Boolean(session));
  const orders = useOrders(session, unstable);
  const canSeeBill = orders.data?.some(
    (order) => order.status === 'accepted' || order.status === 'completed',
  );

  if (!session) return <Navigate to="/" replace />;
  if (orders.isError && orders.error instanceof ApiError && orders.error.code === 'session_expired') {
    return <SessionExpired />;
  }
  if (orders.isPending) {
    return (
      <main className="p-4">
        <Loading label="Loading your orders" />
      </main>
    );
  }
  if (orders.isError) {
    return (
      <main className="p-4">
        <ErrorState error={orders.error} onRetry={() => void orders.refetch()} />
      </main>
    );
  }

  return (
    <main className="receipt mx-auto w-full max-w-2xl bg-white ambient pb-8">
      {!online && <OfflineBanner />}
      {unstable && <UnstableBanner />}
      <header className="flex items-center justify-between gap-2 border-b border-stone-200 px-4 pt-2 pb-4 sm:px-8 sm:pt-4 sm:pb-6">
        <div>
          <Link to="/menu" className="-ml-2 inline-flex min-h-12 items-center gap-2 rounded-lg px-2 text-sm font-medium text-brand-700 hover:bg-brand-50">
            <Icon name="back" />
            Back to menu
          </Link>
          <h1 className="mt-2 page-title">Your orders</h1>
          <p className="text-xs text-stone-600">Table {session.tableLabel}</p>
        </div>
        <Button variant="secondary" onClick={() => void orders.refetch()}>
          Refresh
        </Button>
      </header>

      {canSeeBill && (
        <div className="px-4 pt-4 sm:px-8">
          <Link
            to="/bill"
            className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-800 transition hover:bg-stone-100"
          >
            <Icon name="receipt" />
            View table bill
          </Link>
        </div>
      )}

      {orders.data.length === 0 ? (
        <div className="p-4">
          <EmptyState>No orders yet.</EmptyState>
          <Link
            to="/menu"
            className="mt-4 inline-flex min-h-12 items-center rounded-lg bg-brand-700 px-6 text-sm font-semibold text-white transition hover:bg-brand-800"
          >
            Browse the menu
          </Link>
        </div>
      ) : (
        <ul className="space-y-4 p-4 sm:px-8">
          {orders.data.map((order) => (
            <li key={order.id}>
              <Link to={`/orders/${order.id}`} className="block rounded-xl border border-stone-200 p-4 ambient transition hover:border-brand-300">
                <div className="flex items-start justify-between gap-2">
                  {order.items[0] && (
                    <MenuArt name={order.items[0].itemName} imageUrl={productPhoto(session.brand.name, { name: order.items[0].itemName, imageUrl: null })} size="size-12 shrink-0 rounded-xl" />
                  )}
                  <div className="min-w-0 flex-1 break-words">
                    <p className="text-lg font-bold text-stone-900">{order.shortCode}</p>
                    <p className="text-sm text-stone-600">{summary(order)}</p>
                    <p className="mt-2 text-xs text-stone-600">{when(order.createdAt)}</p>
                  </div>
                  <div className="text-right">
                    <span
                      className={`inline-flex rounded-full px-4 py-2 text-sm font-medium ${STATUS_TONE[order.status]}`}
                    >
                      {STATUS_LABEL[order.status]}
                    </span>
                    <p className="mt-2 text-base font-semibold text-stone-900 tabular-nums">
                      {formatMoney(order.totalMinor, session.currency)}
                    </p>
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <PrivacyFooter showPoweredBy={session.brand.showPoweredBy} />
    </main>
  );
}

function ProgressStrip({ ticket }: { ticket: OrderTicket }) {
  const current = PROGRESS.findIndex((step) => step.status === ticket.status);
  return (
    <div className="mt-4 rounded-xl border border-stone-200 p-4 ambient">
      <p className="text-base font-semibold text-stone-900">{STATION_LABEL[ticket.station]}</p>
      <ol className="mt-4 grid grid-cols-4 text-center text-xs">
        {PROGRESS.map((step, index) => {
          const done = current >= index;
          return (
            <li
              key={step.status}
              aria-current={current === index ? 'step' : undefined}
              className={`relative ${done ? 'font-semibold text-stone-900' : 'text-stone-600'}`}
            >
              {index > 0 && (
                <span
                  aria-hidden
                  className={`absolute top-3.5 right-1/2 h-0.5 w-full ${done ? 'bg-brand-700' : 'bg-stone-200'}`}
                />
              )}
              <span
                aria-hidden
                className={`relative z-10 mx-auto mb-2 flex h-7 w-7 items-center justify-center rounded-full ${
                  done ? 'bg-brand-700 text-white' : 'border-2 border-stone-200 bg-white'
                }`}
              >
                {done && <Icon name="check" className="h-4 w-4" />}
              </span>
              {step.label}
            </li>
          );
        })}
      </ol>
      {ticket.status === 'cancelled' && (
        <p className="mt-2 text-xs text-stone-600">This station was cancelled.</p>
      )}
    </div>
  );
}

function findLiveItem(menu: CustomerMenu, itemId: string) {
  for (const category of menu.categories) {
    const item = category.items.find((entry) => entry.id === itemId);
    if (item) return item;
  }
  return undefined;
}

/** C5 detail: pending countdown, reject/expire messages, station progress and reorder. */
export function OrderDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const session = loadSession();
  const online = useOnline();
  const { unstable } = useCustomerEvents(Boolean(session && id));
  const queryClient = useQueryClient();
  const [now, setNow] = useState(Date.now());
  const [cancelling, setCancelling] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const [reorderNotice, setReorderNotice] = useState('');
  const [reordered, setReordered] = useState(false);

  const order = useQuery({
    queryKey: ['customer-order', id],
    queryFn: () => api.get<Order>(`/api/c/orders/${id}`),
    enabled: Boolean(session && id),
    refetchInterval: unstable ? 10_000 : false,
  });

  const status = order.data?.status;
  useEffect(() => {
    if (status !== 'pending') return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [status]);

  if (!session) return <Navigate to="/" replace />;
  if (
    (order.isError && order.error instanceof ApiError && order.error.code === 'session_expired') ||
    (actionError instanceof ApiError && actionError.code === 'session_expired')
  ) {
    return <SessionExpired />;
  }
  if (order.isPending) {
    return (
      <main className="p-4">
        <Loading label="Loading this order" />
      </main>
    );
  }
  if (order.isError) {
    return (
      <main className="p-4">
        <ErrorState error={order.error} onRetry={() => void order.refetch()} />
      </main>
    );
  }

  const data = order.data;
  const remaining = new Date(data.expiresAt).getTime() - now;
  const pendingExpired = data.status === 'pending' && remaining <= 0;
  const rejectReason =
    data.rejectReason &&
    (REJECT_REASONS[data.rejectReason as keyof typeof REJECT_REASONS] ?? data.rejectReason);

  async function cancelOrder() {
    setCancelling(true);
    setActionError(null);
    try {
      const updated = await api.post<Order>(`/api/c/orders/${data.id}/cancel`);
      queryClient.setQueryData(['customer-order', data.id], updated);
      await queryClient.invalidateQueries({ queryKey: ['customer-orders'] });
    } catch (caught) {
      setActionError(caught);
      if (caught instanceof ApiError && caught.code === 'invalid_transition') {
        void order.refetch();
      }
    } finally {
      setCancelling(false);
    }
  }

  async function reorder() {
    setReordering(true);
    setActionError(null);
    setReorderNotice('');
    try {
      const menu = await fetchMenu(session!.qrToken);
      useCart.getState().setTable(session!.qrToken);
      let added = 0;
      let skipped = 0;

      for (const line of data.items) {
        if (line.voided) continue;
        const item = findLiveItem(menu, line.itemId);
        const size = item?.sizes.find((entry) => entry.id === line.sizeId);
        if (!item || !item.available || !size) {
          skipped += 1;
          continue;
        }

        const chosen = item.optionGroups.flatMap((group) =>
          group.options.filter(
            (option) => line.optionIds.includes(option.id) && option.available,
          ),
        );
        const rulesHold = item.optionGroups.every((group) => {
          const count = chosen.filter((option) =>
            group.options.some((entry) => entry.id === option.id),
          ).length;
          return count >= group.minSelect && count <= group.maxSelect;
        });
        if (!rulesHold) {
          skipped += 1;
          continue;
        }

        const unitPriceMinor =
          size.priceMinor +
          chosen.reduce((sum, option) => sum + option.priceDeltaMinor, 0);
        useCart.getState().add({
          itemId: item.id,
          sizeId: size.id,
          quantity: line.quantity,
          optionIds: chosen.map((option) => option.id),
          note: line.note ?? '',
          itemName: item.name,
          sizeName: size.name,
          optionNames: chosen.map((option) => option.name),
          unitPriceMinor,
        });
        added += 1;
      }

      setReordered(added > 0);
      setReorderNotice(
        skipped > 0
          ? `${skipped} ${skipped === 1 ? 'item is' : 'items are'} no longer available and ${
              skipped === 1 ? 'was' : 'were'
            } skipped.`
          : added > 0
            ? 'Added to your cart.'
            : '',
      );
    } catch (caught) {
      setActionError(caught);
    } finally {
      setReordering(false);
    }
  }

  return (
    <main className="receipt mx-auto w-full max-w-2xl bg-white ambient pb-8">
      {!online && <OfflineBanner />}
      {unstable && <UnstableBanner />}
      <header className="flex items-start justify-between gap-2 border-b border-stone-200 px-4 pt-2 pb-4 sm:px-8 sm:pb-6">
        <div>
          <Link to="/orders" className="-ml-2 inline-flex min-h-12 items-center gap-2 rounded-lg px-2 text-sm font-medium text-brand-700 hover:bg-brand-50">
            <Icon name="back" />
            Back to orders
          </Link>
          <h1 className="mt-2 page-title">{data.shortCode}</h1>
          <p className="text-xs text-stone-600">{when(data.createdAt)}</p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <span
            className={`inline-flex rounded-full px-4 py-2 text-sm font-medium ${STATUS_TONE[data.status]}`}
          >
            {STATUS_LABEL[data.status]}
          </span>
          <Button variant="secondary" onClick={() => void order.refetch()}>
            Refresh
          </Button>
        </div>
      </header>

      {Boolean(actionError) && (
        <div className="px-4 pt-4 sm:px-8">
          <Alert tone="error">{errorMessage(actionError)}</Alert>
        </div>
      )}
      {reorderNotice && (
        <div className="px-4 pt-4 sm:px-8">
          <Alert tone={reordered ? 'info' : 'warning'}>{reorderNotice}</Alert>
          {reordered && (
            <Link to="/cart" className="mt-2 inline-block text-sm text-stone-700 underline">
              Go to cart
            </Link>
          )}
        </div>
      )}

      {data.status === 'pending' && !pendingExpired && (
        <div className="px-4 pt-4 sm:px-8">
          <Alert tone="info">
            Waiting for staff to confirm. Expires in {countdown(data.expiresAt, now)}.
          </Alert>
          <Button
            variant="secondary"
            className="mt-2"
            disabled={cancelling}
            onClick={() => void cancelOrder()}
          >
            {cancelling ? 'Cancelling…' : 'Cancel order'}
          </Button>
        </div>
      )}

      {(pendingExpired || data.status === 'expired') && (
        <div className="px-4 pt-4 sm:px-8">
          <Alert tone="warning">
            This order was not confirmed, please try again or ask staff.
          </Alert>
          <Button className="mt-2" disabled={reordering} onClick={() => void reorder()}>
            {reordering ? 'Adding to cart…' : 'Reorder'}
          </Button>
        </div>
      )}

      {data.status === 'rejected' && (
        <div className="px-4 pt-4 sm:px-8">
          <Alert tone="error">
            This order was rejected{rejectReason ? `: ${rejectReason}` : '.'}
          </Alert>
          <Button className="mt-2" disabled={reordering} onClick={() => void reorder()}>
            {reordering ? 'Adding to cart…' : 'Reorder'}
          </Button>
        </div>
      )}

      {data.status === 'cancelled' && (
        <div className="px-4 pt-4 sm:px-8">
          <Alert tone="info">This order was cancelled.</Alert>
          <Button className="mt-2" disabled={reordering} onClick={() => void reorder()}>
            {reordering ? 'Adding to cart…' : 'Reorder'}
          </Button>
        </div>
      )}

      {data.status === 'completed' && (
        <div className="px-4 pt-4 sm:px-8">
          <Alert tone="info">
            Served. Total {formatMoney(data.totalMinor, session.currency)}.
          </Alert>
        </div>
      )}

      {data.status === 'accepted' && data.tickets.length > 0 && (
        <section className="px-4 pt-4 sm:px-8">
          {data.tickets.map((ticket) => (
            <ProgressStrip key={ticket.id} ticket={ticket} />
          ))}
        </section>
      )}

      <section className="mt-4 px-4 sm:px-8">
        <h2 className="section-title">Order</h2>
        <ul className="mt-2 divide-y divide-stone-100">
          {data.items.map((line) => (
            <li key={line.id} className="py-2">
              <div className="flex items-start justify-between gap-2">
                <MenuArt name={line.itemName} imageUrl={productPhoto(session.brand.name, { name: line.itemName, imageUrl: null })} size="size-12 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1 break-words">
                  <p className={`font-medium ${line.voided ? 'text-stone-400 line-through' : 'text-stone-900'}`}>
                    {line.quantity}× {line.itemName}
                  </p>
                  <p className="text-sm text-stone-600">
                    {line.sizeName}
                    {line.options.length > 0 &&
                      ` · ${line.options.map((option) => option.name).join(', ')}`}
                  </p>
                  {line.note && <p className="mt-2 text-xs text-stone-600">{line.note}</p>}
                </div>
                <p className="shrink-0 text-sm font-medium text-stone-900">
                  {formatMoney(line.lineTotalMinor, session.currency)}
                </p>
              </div>
            </li>
          ))}
        </ul>
        {data.note && <p className="mt-2 text-sm text-stone-600">Note: {data.note}</p>}
        <div className="mt-4 flex items-center justify-between border-t border-stone-200 pt-4">
          <span className="text-sm text-stone-600">
            {data.paymentPref === 'table' ? 'Pay at table' : 'Pay at counter'}
          </span>
          <span className="text-2xl font-bold text-stone-900 tabular-nums">
            {formatMoney(data.totalMinor, session.currency)}
          </span>
        </div>
      </section>

      <PrivacyFooter showPoweredBy={session.brand.showPoweredBy} />
    </main>
  );
}
