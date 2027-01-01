import { ProductImage } from '../../components/ProductImage';
import type { Order, OrderHistory, StaffOrderDetail } from '@brewmez/shared';
import { formatMoney, ORDER_STATUSES } from '@brewmez/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Button,
  EmptyState,
  ErrorState,
  Input,
  Loading,
  Section,
  Select,
} from '../../components/ui';
import { api } from '../../lib/api';
import { useStaffEvents } from '../../lib/events';

const STATUS_LABEL: Record<Order['status'], string> = {
  pending: 'Pending',
  accepted: 'Accepted',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  expired: 'Expired',
  completed: 'Completed',
};

const METHOD_LABEL = { cash: 'Cash', card: 'Card', wallet: 'Wallet', other: 'Other' } as const;

function when(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(iso),
  );
}

/** S8 and A9: order history with date, status, table or code search and a keyset cursor. */
export function OrderHistoryPage({ mode }: { mode: 'staff' | 'admin' }) {
  const events = useStaffEvents();
  const [date, setDate] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [cursor, setCursor] = useState('');

  const params = new URLSearchParams();
  if (mode === 'admin' && (from || to)) {
    params.set('from', from || to);
    params.set('to', to || from);
  } else if (date) {
    params.set('date', date);
  }
  if (status) params.set('status', status);
  if (q.trim()) params.set('q', q.trim());
  if (cursor) params.set('cursor', cursor);
  const search = params.toString();

  const history = useQuery({
    queryKey: ['order-history', search],
    queryFn: () => api.get<OrderHistory>(`/api/s/orders/history${search ? `?${search}` : ''}`),
    refetchInterval: events.unstable ? 10_000 : false,
  });

  const detailBase = mode === 'admin' ? '/admin/orders' : '/staff/orders';
  const reset = () => setCursor('');

  return (
    <div className="space-y-4">
      <Section
        pageHeading
        title="Order history"
        description="Search by order code or table. Showing today by default."
        actions={
          <Button variant="secondary" onClick={() => void history.refetch()}>
            Refresh
          </Button>
        }
      >
        <div className={mode === 'admin' ? 'grid gap-4 sm:grid-cols-2 xl:grid-cols-4' : 'grid gap-4 sm:grid-cols-3'}>
          {mode === 'admin' ? (
            <>
              <Input
                label="From"
                type="date"
                value={from}
                onChange={(event) => {
                  setFrom(event.target.value);
                  reset();
                }}
              />
              <Input
                label="To"
                type="date"
                value={to}
                onChange={(event) => {
                  setTo(event.target.value);
                  reset();
                }}
              />
            </>
          ) : (
            <Input
              label="Date"
              type="date"
              value={date}
              onChange={(event) => {
                setDate(event.target.value);
                reset();
              }}
            />
          )}
          <Select
            label="Status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              reset();
            }}
          >
            <option value="">Any status</option>
            {ORDER_STATUSES.map((entry) => (
              <option key={entry} value={entry}>
                {STATUS_LABEL[entry]}
              </option>
            ))}
          </Select>
          <Input
            label="Code or table"
            value={q}
            maxLength={50}
            onChange={(event) => {
              setQ(event.target.value);
              reset();
            }}
          />
        </div>
      </Section>

      {history.isPending ? (
        <Loading label="Loading orders" />
      ) : history.isError ? (
        <ErrorState error={history.error} onRetry={() => void history.refetch()} />
      ) : history.data.orders.length === 0 ? (
        <EmptyState>No orders match this filter.</EmptyState>
      ) : (
        <Section title={`${history.data.orders.length} ${history.data.orders.length === 1 ? 'order' : 'orders'}`}>
          <ul className="divide-y divide-stone-100">
            {history.data.orders.map((order) => (
              <li key={order.id}>
                <Link
                  to={`${detailBase}/${order.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-2 py-4 transition hover:bg-brand-50"
                >
                  <div>
                    <p className="text-sm font-medium text-stone-900">
                      {order.shortCode} · Table {order.tableLabel} · {order.deviceLabel}
                    </p>
                    <p className="text-xs text-stone-600">
                      {when(order.createdAt)}
                      {order.acceptedByName ? ` · ${order.acceptedByName}` : ''}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="order-state" data-status={order.status}>
                      {STATUS_LABEL[order.status]}
                    </span>
                    <p className="mt-2 text-sm font-medium text-stone-900">
                      {formatMoney(order.totalMinor)}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex gap-2">
            {cursor && (
              <Button variant="secondary" onClick={() => setCursor('')}>
                Newest
              </Button>
            )}
            {history.data.nextCursor && (
              <Button variant="secondary" onClick={() => setCursor(history.data.nextCursor!)}>
                Next page
              </Button>
            )}
          </div>
        </Section>
      )}
    </div>
  );
}

/** S8 and A9 detail: read only, with lines, who accepted or rejected, voids and payments. */
export function OrderDetailPage({ backTo }: { backTo: string }) {
  const { id = '' } = useParams<{ id: string }>();
  const events = useStaffEvents();
  const order = useQuery({
    queryKey: ['staff-order-detail', id],
    queryFn: () => api.get<StaffOrderDetail>(`/api/s/orders/${id}`),
    refetchInterval: events.unstable ? 10_000 : false,
  });

  if (order.isPending) return <Loading label="Loading the order" />;
  if (order.isError) return <ErrorState error={order.error} onRetry={() => void order.refetch()} />;

  const data = order.data;
  return (
    <div className="space-y-4">
      <header>
        <Link to={backTo} className="text-sm text-stone-600 underline">
          Back to orders
        </Link>
        <h1 className="page-title">{data.shortCode}</h1>
        <p className="text-xs text-stone-600">
          Table {data.tableLabel} · {data.deviceLabel} · {when(data.createdAt)}
        </p>
      </header>

      <Section title="Status">
        <dl className="grid gap-2 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-stone-600">Order</dt>
            <dd className="font-medium text-stone-900">{STATUS_LABEL[data.status]}</dd>
          </div>
          <div>
            <dt className="text-stone-600">Accepted by</dt>
            <dd className="text-stone-900">{data.acceptedByName ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-stone-600">Rejected by</dt>
            <dd className="text-stone-900">{data.rejectedByName ?? '—'}</dd>
          </div>
        </dl>
      </Section>

      <Section title="Lines">
        <ul className="divide-y divide-stone-100">
          {data.items.map((line) => (
            <li key={line.id} className="flex items-start gap-2 py-4">
              <ProductImage name={line.itemName} size="size-12 sm:size-16" />
              <div className="min-w-0 flex-1 break-words">
                <p
                  className={
                    line.voided
                      ? 'text-sm text-stone-400 line-through'
                      : 'text-sm font-medium text-stone-900'
                  }
                >
                  {line.quantity}× {line.itemName}
                </p>
                <p className="text-xs text-stone-600">
                  {line.sizeName}
                  {line.options.length > 0 &&
                    ` · ${line.options.map((entry) => entry.name).join(', ')}`}
                </p>
                {line.note && <p className="text-xs text-stone-600">{line.note}</p>}
              </div>
              <span className="text-sm text-stone-900">
                {formatMoney(line.lineTotalMinor)}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-4 flex justify-between border-t border-stone-200 pt-4 text-sm font-semibold">
          <span>Total</span>
          <span>{formatMoney(data.totalMinor)}</span>
        </p>
      </Section>

      <Section title="Payments">
        {data.payments.length === 0 ? (
          <EmptyState>No payments recorded.</EmptyState>
        ) : (
          <ul className="divide-y divide-stone-100 text-sm">
            {data.payments.map((payment, index) => (
              <li key={`${payment.createdAt}-${index}`} className="flex justify-between py-2">
                <span>{METHOD_LABEL[payment.method]}</span>
                <span>
                  {formatMoney(payment.subtotalMinor)} + {formatMoney(payment.taxMinor)} tax ={' '}
                  {formatMoney(payment.amountMinor)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
