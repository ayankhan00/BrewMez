import type { CustomerItem, CustomerMenu, Order, PaymentPref } from '@brewmez/shared';
import { formatMoney } from '@brewmez/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Icon } from '../../components/icons';
import { Alert, Button, EmptyState, ErrorState, Loading, OfflineBanner } from '../../components/ui';
import { api, ApiError, errorMessage } from '../../lib/api';
import { fetchMenu } from '../../lib/customer-api';
import { useCustomerEvents } from '../../lib/events';
import { useOnline } from '../../lib/online';
import { loadSession } from '../../lib/table';
import { taxNote } from '../../lib/tax';
import { ItemSheet } from './ItemSheet';
import { MenuArt, productPhoto } from '../../components/MenuArt';
import { PrivacyFooter, ScanScreen } from './ScanScreen';
import type { CartLine } from './store';
import { cartTotal, useCart } from './store';

function findItem(menu: CustomerMenu, itemId: string): CustomerItem | undefined {
  for (const category of menu.categories) {
    const item = category.items.find((entry) => entry.id === itemId);
    if (item) return item;
  }
  return undefined;
}

function errorIds(error: unknown, key: 'itemIds' | 'optionIds'): Set<string> {
  return error instanceof ApiError ? new Set(error.fields?.[key] ?? []) : new Set();
}

/** C4: cart lines, order note, payment choice and the idempotent submit. */
export function CartPage() {
  const session = loadSession();
  const qrToken = session?.qrToken ?? '';
  const navigate = useNavigate();
  const online = useOnline();
  const lines = useCart((state) => state.lines);
  const setQuantity = useCart((state) => state.setQuantity);
  const removeLine = useCart((state) => state.remove);
  const clear = useCart((state) => state.clear);
  const priceChanged = useCart((state) => state.priceChanged);
  const [note, setNote] = useState('');
  const [paymentPref, setPaymentPref] = useState<PaymentPref | ''>('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [editLine, setEditLine] = useState<CartLine | null>(null);
  const { unstable } = useCustomerEvents(Boolean(qrToken));

  useEffect(() => {
    if (qrToken) useCart.getState().setTable(qrToken);
  }, [qrToken]);

  const menu = useQuery({
    queryKey: ['customer-menu', qrToken],
    queryFn: () => fetchMenu(qrToken),
    enabled: Boolean(qrToken),
    refetchInterval: unstable ? 10_000 : false,
  });

  useEffect(() => {
    if (menu.data) useCart.getState().syncWithMenu(menu.data);
  }, [menu.data]);

  if (!session) return <Navigate to="/" replace />;

  if (menu.isError && menu.error instanceof ApiError && menu.error.code === 'session_expired') {
    return (
      <ScanScreen
        title="Scan again"
        message="This table session ended, please scan the QR code on your table again."
      />
    );
  }

  if (error instanceof ApiError && error.code === 'session_expired') {
    return (
      <ScanScreen
        title="Scan again"
        message="This table session ended, please scan the QR code on your table again."
      />
    );
  }

  if (menu.isPending) {
    return (
      <main className="p-4">
        <Loading label="Loading your cart" />
      </main>
    );
  }

  if (menu.isError) {
    return (
      <main className="p-4">
        <ErrorState error={menu.error} onRetry={() => void menu.refetch()} />
      </main>
    );
  }

  const data = menu.data;
  const totalMinor = cartTotal(lines);
  const soldOutItems = errorIds(error, 'itemIds');
  const soldOutOptions = errorIds(error, 'optionIds');
  const hasSoldOut = soldOutItems.size > 0 || soldOutOptions.size > 0;
  const lineHasSoldOut = (line: CartLine) =>
    soldOutItems.has(line.itemId) || line.optionIds.some((id) => soldOutOptions.has(id));

  function removeSoldOut() {
    for (const line of lines) {
      if (lineHasSoldOut(line)) removeLine(line.key);
    }
    setError(null);
  }

  async function submit() {
    if (!paymentPref || lines.length === 0 || sending) return;
    setError(null);
    setSending(true);
    try {
      const order = await api.post<Order>(
        '/api/c/orders',
        {
          items: lines.map((line) => ({
            itemId: line.itemId,
            sizeId: line.sizeId,
            quantity: line.quantity,
            optionIds: line.optionIds,
            ...(line.note ? { note: line.note } : {}),
          })),
          ...(note.trim() ? { note: note.trim() } : {}),
          paymentPref,
        },
        { 'idempotency-key': useCart.getState().takeOrderKey() },
      );
      clear();
      navigate(`/orders/${order.id}`, { replace: true });
    } catch (caught) {
      // The first try did arrive: the next send is a new order, not a repeat of that one.
      if (caught instanceof ApiError && caught.code === 'idempotency_conflict') {
        useCart.getState().dropOrderKey();
      }
      setError(caught);
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="receipt mx-auto w-full max-w-2xl bg-white ambient pb-8">
      {!online && <OfflineBanner />}

      <header className="border-b border-stone-200 px-4 pt-2 pb-4 sm:px-8 sm:pt-4 sm:pb-6">
        <div className="flex items-center justify-between gap-2">
          <Link to="/menu" className="-ml-2 inline-flex min-h-12 items-center gap-2 rounded-lg px-2 text-sm font-medium text-brand-700 hover:bg-brand-50">
            <Icon name="back" />
            Back to menu
          </Link>
          <p className="rounded-full bg-stone-100 px-4 py-2 text-sm font-medium text-stone-700">Table {session.tableLabel}</p>
        </div>
        <h1 className="mt-2 page-title">Your cart</h1>
      </header>

      {!data.ordering.open && (
        <div className="bg-amber-50 px-4 py-2 text-sm text-amber-800">
          {data.ordering.message || 'Ordering is paused right now, please ask staff.'}
        </div>
      )}

      {lines.length === 0 ? (
        <div className="p-4">
          <EmptyState>Your cart is empty.</EmptyState>
          <Link
            to="/menu"
            className="mt-4 inline-flex min-h-12 items-center rounded-lg bg-brand-700 px-6 text-sm font-semibold text-white transition hover:bg-brand-800"
          >
            Browse the menu
          </Link>
        </div>
      ) : (
        <>
          {Boolean(error) && (
            <div className="px-4 pt-4 sm:px-8">
              <Alert tone="error">
                {error instanceof ApiError && error.code === 'order_cap_exceeded'
                  ? 'Orders this large need staff, please ask at the counter.'
                  : error instanceof ApiError && error.code === 'pending_limit'
                    ? 'You already have an order waiting for confirmation.'
                    : error instanceof ApiError && error.code === 'item_unavailable'
                      ? 'Some items sold out. Remove them to continue.'
                      : error instanceof ApiError && error.code === 'option_unavailable'
                        ? 'Some options sold out. Remove those items to continue.'
                        : errorMessage(error)}
              </Alert>
              {error instanceof ApiError &&
                (error.code === 'idempotency_conflict' || error.code === 'pending_limit') && (
                  <Link to="/orders" className="mt-2 inline-block text-sm underline">
                    See your orders
                  </Link>
                )}
              {hasSoldOut && (
                <Button variant="secondary" className="mt-2" onClick={removeSoldOut}>
                  Remove sold out items
                </Button>
              )}
            </div>
          )}

          <ul className="divide-y divide-stone-100 px-4 sm:px-8">
            {lines.map((line) => {
              const soldOut = lineHasSoldOut(line);
              const item = findItem(data, line.itemId);
              return (
                <li
                  key={line.key}
                  className={`py-4 ${soldOut ? 'rounded-md bg-red-50 px-2' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    {item && <MenuArt name={item.name} imageUrl={productPhoto(session.brand.name, item)} size="size-16 shrink-0 rounded-xl" />}
                    <div className="min-w-0 flex-1 break-words">
                      <p className="text-base font-semibold text-stone-900">{line.itemName}</p>
                      <p className="text-sm text-stone-600">
                        {line.sizeName}
                        {line.optionNames.length > 0 && ` · ${line.optionNames.join(', ')}`}
                      </p>
                      {line.note && <p className="mt-2 text-xs text-stone-600">{line.note}</p>}
                      {soldOut && <p className="mt-2 text-xs text-red-700">Sold out</p>}
                    </div>
                    <p className="shrink-0 text-base font-semibold text-stone-900 tabular-nums">
                      {formatMoney(line.unitPriceMinor * line.quantity, data.currency)}
                    </p>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label={`Fewer ${line.itemName}`}
                        className="flex h-12 w-12 items-center justify-center rounded-full border border-stone-300 text-stone-800 transition hover:bg-stone-100 disabled:opacity-40"
                        disabled={line.quantity <= 1}
                        onClick={() => setQuantity(line.key, Math.max(1, line.quantity - 1))}
                      >
                        <Icon name="minus" />
                      </button>
                      <span className="w-8 text-center text-base font-semibold tabular-nums">{line.quantity}</span>
                      <button
                        type="button"
                        aria-label={`More ${line.itemName}`}
                        className="flex h-12 w-12 items-center justify-center rounded-full border border-stone-300 text-stone-800 transition hover:bg-stone-100 disabled:opacity-40"
                        disabled={line.quantity >= 20}
                        onClick={() => setQuantity(line.key, Math.min(20, line.quantity + 1))}
                      >
                        <Icon name="plus" />
                      </button>
                    </div>
                    <button
                      type="button"
                      className="ml-auto min-h-12 rounded-lg px-2 text-sm font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-40"
                      disabled={!item}
                      onClick={() => item && setEditLine(line)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="min-h-12 rounded-lg px-2 text-sm font-medium text-red-700 hover:bg-red-50"
                      onClick={() => removeLine(line.key)}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="border-t border-stone-200 px-4 pt-4 sm:px-8">
            <label className="text-base font-semibold text-stone-900" htmlFor="order-note">
              Order note
            </label>
            <textarea
              id="order-note"
              className="ambient amb-surface light-well mt-2 block w-full rounded-xl px-4 py-2 text-base placeholder:text-stone-600"
              maxLength={300}
              rows={2}
              placeholder="Anything the staff should know?"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />

            <fieldset className="mt-6">
              <legend className="text-base font-semibold text-stone-900">Payment</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {[
                  { value: 'table' as const, label: 'Pay at table' },
                  { value: 'counter' as const, label: 'Pay at counter' },
                ].map((choice) => (
                  <label
                    key={choice.value}
                    className="flex min-h-14 cursor-pointer items-center gap-2 rounded-xl border border-stone-200 px-4 text-base font-medium transition has-checked:border-brand-600 has-checked:bg-brand-50"
                  >
                    <input
                      className="h-5 w-5 shrink-0"
                      type="radio"
                      name="payment-pref"
                      value={choice.value}
                      checked={paymentPref === choice.value}
                      onChange={() => setPaymentPref(choice.value)}
                    />
                    {choice.label}
                  </label>
                ))}
              </div>
            </fieldset>

            {priceChanged && (
              <p role="status" className="mt-4 rounded-md bg-amber-50 px-4 py-2 text-sm text-amber-800">
                Some prices changed. Please check the new total.
              </p>
            )}
            <div className="mt-6 flex items-center justify-between border-t border-stone-200 pt-4">
              <span className="text-base text-stone-600">Total</span>
              <span className="text-2xl font-bold text-stone-900 tabular-nums">
                {formatMoney(totalMinor, data.currency)}
              </span>
            </div>
            <p className="mt-2 text-xs text-stone-600">{taxNote(session.taxRules)}</p>

            <Button
              className="mt-4 min-h-14 w-full rounded-xl text-base!"
              disabled={
                sending || !online || !paymentPref || !data.ordering.open || hasSoldOut
              }
              onClick={() => void submit()}
            >
              {sending ? 'Sending order…' : 'Send order to staff'}
            </Button>
            {!paymentPref && (
              <p className="mt-2 text-center text-sm text-stone-600">Choose how you will pay.</p>
            )}
          </div>
        </>
      )}

      <PrivacyFooter showPoweredBy={session.brand.showPoweredBy} />

      {editLine &&
        (() => {
          const item = findItem(data, editLine.itemId);
          return item ? (
            <ItemSheet
              key={editLine.key}
              item={{ ...item, imageUrl: productPhoto(session.brand.name, item) }}
              editLine={editLine}
              orderingOpen={data.ordering.open}
              currency={data.currency}
              onClose={() => setEditLine(null)}
            />
          ) : null;
        })()}
    </main>
  );
}
