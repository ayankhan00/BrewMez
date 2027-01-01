import { ProductImage } from '../../components/ProductImage';
import type { PaymentMethod, StaffBill, StaffBillOrder, VoidLineRequest } from '@brewmez/shared';
import { formatMoney, PAYMENT_METHODS } from '@brewmez/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  Loading,
  Section,
  Select,
  Textarea,
} from '../../components/ui';
import { api, errorMessage, fieldErrors } from '../../lib/api';
import { useStaffEvents } from '../../lib/events';
import { NOT_A_TAX_INVOICE, taxNote } from '../../lib/tax';

const METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: 'Cash',
  card: 'Card',
  wallet: 'Wallet',
  other: 'Other',
};

function when(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(new Date(iso));
}

function lines(order: StaffBillOrder): string {
  return order.items.map((line) => `${line.quantity}× ${line.itemName}`).join(', ');
}

/** S4: the open session with void, paid close, close without payment and the till receipt. */
export function TableBillPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const events = useStaffEvents();
  const [voiding, setVoiding] = useState<{ lineId: string; itemName: string } | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [closing, setClosing] = useState<'paid' | 'free' | null>(null);
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [receiptRef, setReceiptRef] = useState('');
  const [reason, setReason] = useState<'no_payment' | 'abandoned'>('no_payment');
  const [note, setNote] = useState('');
  const [actionError, setActionError] = useState<unknown>(null);

  const bill = useQuery({
    queryKey: ['staff-bill', id],
    queryFn: () => api.get<StaffBill>(`/api/s/tables/${id}/bill`),
    refetchInterval: events.unstable ? 10_000 : false,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['staff-bill', id] });
    void queryClient.invalidateQueries({ queryKey: ['floor'] });
    void queryClient.invalidateQueries({ queryKey: ['recently-closed'] });
  };

  const voidLine = useMutation({
    mutationFn: (input: { lineId: string; body: VoidLineRequest }) =>
      api.post(`/api/s/order-items/${input.lineId}/void`, input.body),
    onSuccess: () => {
      setVoiding(null);
      setVoidReason('');
      invalidate();
    },
    onError: (error) => {
      setActionError(error);
      invalidate();
    },
  });

  const close = useMutation({
    mutationFn: (body: unknown) =>
      api.post<{ sessionId: string; totalMinor: number }>(
        `/api/s/table-sessions/${bill.data?.sessionId}/close`,
        body,
      ),
    onSuccess: () => {
      invalidate();
      navigate('/staff/floor', { state: { toast: 'Table closed.' } });
    },
    onError: (error) => {
      setActionError(error);
      invalidate();
    },
  });

  if (bill.isPending) return <Loading label="Loading the bill" />;
  if (bill.isError) return <ErrorState error={bill.error} onRetry={() => void bill.refetch()} />;

  const data = bill.data;
  const paidSubtotal = data.payments.reduce((sum, payment) => sum + payment.subtotalMinor, 0);
  const option = data.payOptions.find((entry) => entry.method === method) ?? data.payOptions[0];
  const canClose = data.pendingOrders === 0 && !close.isPending;

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link to="/staff/floor" className="text-sm text-stone-600 underline">
            Back to floor
          </Link>
          <h1 className="page-title">Table {data.tableLabel}</h1>
          <p className="text-xs text-stone-600">Open since {when(data.openedAt)}</p>
        </div>
        <Button variant="secondary" className="min-h-14" onClick={() => void bill.refetch()}>
          Refresh
        </Button>
      </header>

      {Boolean(actionError) && <Alert tone="error">{errorMessage(actionError)}</Alert>}
      {data.pendingOrders > 0 && (
        <Alert tone="warning">
          Accept or reject pending orders first.{' '}
          <Link to="/staff/floor" className="underline">
            Go to the floor
          </Link>
        </Alert>
      )}

      <Section title="Orders" description={`${data.orders.length} accepted`}>
        {data.orders.length === 0 ? (
          <EmptyState>No accepted orders yet.</EmptyState>
        ) : (
          <ul className="space-y-4">
            {data.orders.map((order) => (
              <li key={order.id} className="rounded-md border border-stone-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium text-stone-900">
                    {order.shortCode} · {order.deviceLabel}
                  </span>
                  <span className="text-xs text-stone-600">{when(order.createdAt)}</span>
                </div>
                <p className="sr-only">{lines(order)}</p>
                <ul className="mt-2 divide-y divide-stone-100">
                  {order.items.map((line) => (
                    <li key={line.id} className="flex flex-wrap items-start gap-2 py-4">
                      <ProductImage name={line.itemName} />
                      <div className="min-w-0 flex-1 basis-28 break-words">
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
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-sm text-stone-900">
                          {formatMoney(line.lineTotalMinor, data.currency)}
                        </span>
                        {!line.voided && (
                          <Button
                            variant="secondary"
                            disabled={voidLine.isPending}
                            onClick={() => {
                              setActionError(null);
                              setVoidReason('');
                              setVoiding({ lineId: line.id, itemName: line.itemName });
                            }}
                          >
                            Void
                          </Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}

        <dl className="mt-4 space-y-2 border-t border-stone-200 pt-4 text-sm">
          <div className="flex justify-between">
            <dt className="text-stone-600">Subtotal</dt>
            <dd className="font-medium text-stone-900">
              {formatMoney(data.subtotalMinor, data.currency)}
            </dd>
          </div>
          {paidSubtotal > 0 && (
            <div className="flex justify-between">
              <dt className="text-stone-600">Already paid</dt>
              <dd>{formatMoney(paidSubtotal, data.currency)}</dd>
            </div>
          )}
          <div className="flex justify-between text-base">
            <dt className="font-medium text-stone-700">Remaining</dt>
            <dd className="font-semibold text-stone-900">
              {formatMoney(data.remainingSubtotalMinor, data.currency)}
            </dd>
          </div>
        </dl>
        <p className="mt-2 text-xs text-stone-600">{taxNote(data.taxRules)}</p>
      </Section>

      {data.payments.length > 0 && (
        <Section title="Payments">
          <ul className="divide-y divide-stone-100 text-sm">
            {data.payments.map((payment, index) => (
              <li key={`${payment.createdAt}-${index}`} className="flex justify-between py-2">
                <span className="capitalize text-stone-700">{METHOD_LABEL[payment.method]}</span>
                <span className="text-stone-900">
                  {formatMoney(payment.subtotalMinor, data.currency)} +{' '}
                  {formatMoney(payment.taxMinor, data.currency)} tax ={' '}
                  {formatMoney(payment.amountMinor, data.currency)}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section
        title="Close table"
        actions={
          <Button
            className="min-h-14"
            disabled={!canClose}
            onClick={() => {
              setActionError(null);
              setClosing('paid');
            }}
          >
            Mark paid
          </Button>
        }
      >
        <p className="text-sm text-stone-600">
          Method, amount and the optional till receipt number. The total includes tax by method.
        </p>
        <ul className="mt-4 space-y-2 text-sm text-stone-700">
          {data.payOptions.map((entry) => (
            <li key={entry.method} className="flex justify-between">
              <span>{METHOD_LABEL[entry.method]}</span>
              <span>
                {formatMoney(entry.totalMinor, data.currency)} (tax{' '}
                {formatMoney(entry.taxMinor, data.currency)})
              </span>
            </li>
          ))}
        </ul>
        <Button
          variant="secondary"
          className="mt-4 min-h-14"
          disabled={!canClose}
          onClick={() => {
            setActionError(null);
            setClosing('free');
          }}
        >
          Close without payment
        </Button>
        <p className="mt-4 text-xs text-stone-600">{NOT_A_TAX_INVOICE}</p>
      </Section>

      <Dialog
        open={voiding !== null}
        title={`Void ${voiding?.itemName ?? 'line'}`}
        onClose={() => setVoiding(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setVoiding(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={voidLine.isPending || voidReason.trim() === ''}
              onClick={() =>
                voiding &&
                voidLine.mutate({ lineId: voiding.lineId, body: { reason: voidReason.trim() } })
              }
            >
              {voidLine.isPending ? 'Voiding…' : 'Void line'}
            </Button>
          </>
        }
      >
        <Textarea
          label="Reason"
          value={voidReason}
          onChange={(event) => setVoidReason(event.target.value)}
          error={fieldErrors(actionError).reason?.[0]}
        />
      </Dialog>

      <Dialog
        open={closing === 'paid'}
        title="Mark paid and close table"
        onClose={() => setClosing(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setClosing(null)}>
              Cancel
            </Button>
            <Button
              disabled={close.isPending || !option}
              onClick={() =>
                close.mutate({
                  method,
                  amountMinor: option?.totalMinor ?? 0,
                  ...(receiptRef.trim() ? { externalReceiptRef: receiptRef.trim() } : {}),
                })
              }
            >
              {close.isPending ? 'Closing…' : 'Close table'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Select
            label="Method"
            value={method}
            onChange={(event) => setMethod(event.target.value as PaymentMethod)}
          >
            {PAYMENT_METHODS.map((entry) => (
              <option key={entry} value={entry}>
                {METHOD_LABEL[entry]}
              </option>
            ))}
          </Select>
          <p className="text-sm text-stone-700">
            Amount {formatMoney(option?.totalMinor ?? 0, data.currency)} (tax{' '}
            {formatMoney(option?.taxMinor ?? 0, data.currency)})
          </p>
          <label className="block text-sm">
            <span className="mb-2 block font-medium text-stone-700">Till receipt number</span>
            <input
              className="w-full rounded-md border border-stone-300 px-4 py-2 text-sm"
              value={receiptRef}
              maxLength={40}
              onChange={(event) => setReceiptRef(event.target.value)}
            />
          </label>
          <p className="text-xs text-stone-600">{NOT_A_TAX_INVOICE}</p>
        </div>
      </Dialog>

      <Dialog
        open={closing === 'free'}
        title="Close without payment"
        onClose={() => setClosing(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setClosing(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={close.isPending || note.trim() === ''}
              onClick={() => close.mutate({ reason, note: note.trim() })}
            >
              {close.isPending ? 'Closing…' : 'Close table'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Select
            label="Reason"
            value={reason}
            onChange={(event) => setReason(event.target.value as 'no_payment' | 'abandoned')}
          >
            <option value="no_payment">No payment</option>
            <option value="abandoned">Guests left</option>
          </Select>
          <Textarea
            label="Note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            hint="Required. Record how the bill was settled."
          />
        </div>
      </Dialog>
    </div>
  );
}
