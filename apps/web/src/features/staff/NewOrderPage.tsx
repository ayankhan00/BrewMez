import type { CustomerItem, CustomerMenu, Floor, Order, PaymentPref } from '@brewmez/shared';
import { formatMoney } from '@brewmez/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert, Button, EmptyState, ErrorState, Loading, Select } from '../../components/ui';
import { api, ApiError, errorMessage } from '../../lib/api';
import { useStaffEvents } from '../../lib/events';
import { useOnline } from '../../lib/online';
import { ItemSheet } from '../customer/ItemSheet';
import { cartTotal, STAFF_CART, useCart } from '../customer/store';

/** S7 (16.5): staff take an order at the table; it is accepted with tickets at once. */
export function NewOrderPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const online = useOnline();
  const events = useStaffEvents();
  const [paymentPref, setPaymentPref] = useState<PaymentPref>('table');
  const [note, setNote] = useState('');
  const [sheetItem, setSheetItem] = useState<CustomerItem | null>(null);
  const [error, setError] = useState<unknown>(null);

  const floor = useQuery({
    queryKey: ['floor'],
    queryFn: () => api.get<Floor>('/api/s/floor'),
    refetchInterval: events.unstable ? 10_000 : false,
  });
  const menu = useQuery({
    queryKey: ['staff-menu'],
    queryFn: () => api.get<CustomerMenu>('/api/s/menu'),
  });

  const lines = useCart((state) => state.lines);
  const cartToken = useCart((state) => state.tableToken);
  const setStaffTable = useCart((state) => state.setStaffTable);
  const setQuantity = useCart((state) => state.setQuantity);
  const removeLine = useCart((state) => state.remove);
  const clear = useCart((state) => state.clear);
  const priceChanged = useCart((state) => state.priceChanged);

  // The draft survives a reload with its table. A customer cart on this browser is not a draft.
  useEffect(() => {
    if (!useCart.getState().tableToken?.startsWith(STAFF_CART)) setStaffTable('');
  }, [setStaffTable]);
  useEffect(() => {
    if (menu.data) useCart.getState().syncWithMenu(menu.data);
  }, [menu.data]);

  const draftTableId = cartToken?.startsWith(STAFF_CART) ? cartToken.slice(STAFF_CART.length) : '';
  const tableId = floor.data?.tables.some((table) => table.id === draftTableId) ? draftTableId : '';

  const send = useMutation({
    mutationFn: () => {
      setError(null);
      return api.post<Order>(
        '/api/s/orders',
        {
          tableId,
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
    },
    onSuccess: async () => {
      clear();
      setStaffTable('');
      await queryClient.invalidateQueries({ queryKey: ['floor'] });
      navigate('/staff/floor', { replace: true });
    },
    onError: (caught) => {
      if (caught instanceof ApiError && caught.code === 'idempotency_conflict') {
        useCart.getState().dropOrderKey();
      }
      setError(caught);
    },
  });

  function chooseTable(id: string) {
    setStaffTable(id);
    setError(null);
  }

  if (floor.isPending || menu.isPending) return <Loading label="Loading the menu" />;
  if (floor.isError) {
    return <ErrorState error={floor.error} onRetry={() => void floor.refetch()} />;
  }
  if (menu.isError) return <ErrorState error={menu.error} onRetry={() => void menu.refetch()} />;

  const floorData = floor.data;
  const menuData = menu.data;
  const totalMinor = cartTotal(lines);

  return (
    <div className="space-y-4">
      {!online && <Alert tone="warning">You are offline. Sending is disabled.</Alert>}
      {Boolean(error) && <Alert tone="error">{errorMessage(error)}</Alert>}

      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-stone-900">New order</h1>
        <Link to="/staff/floor" className="text-sm text-stone-600 underline">
          Back to floor
        </Link>
      </div>

      <section className="rounded-xl border border-stone-200 bg-white p-4 shadow-card">
        <h2 className="text-sm font-semibold text-stone-900">Choose a table</h2>
        <ul className="mt-2 flex flex-wrap gap-2">
          {floorData.tables.map((table) => (
            <li key={table.id}>
              <button
                type="button"
                onClick={() => chooseTable(table.id)}
                className={`min-h-14 rounded-md border px-4 text-sm ${
                  tableId === table.id
                    ? 'border-brand-700 bg-brand-700 text-white'
                    : 'border-stone-300 bg-white text-stone-800'
                }`}
              >
                {table.label}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-xl border border-stone-200 bg-white p-4 shadow-card">
        <h2 className="text-sm font-semibold text-stone-900">Menu</h2>
        {menuData.categories.length === 0 ? (
          <div className="mt-2">
            <EmptyState>The menu is empty.</EmptyState>
          </div>
        ) : (
          menuData.categories.map((category) => (
            <div key={category.id} className="mt-3">
              <p className="text-xs font-semibold tracking-wide text-stone-500 uppercase">
                {category.name}
              </p>
              <ul>
                {category.items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => setSheetItem(item)}
                      className="flex w-full items-center justify-between gap-3 border-b border-stone-100 py-3 text-left"
                    >
                      <span>
                        <span className="font-medium text-stone-900">{item.name}</span>
                        {!item.available && (
                          <span className="ml-2 rounded bg-stone-200 px-2 py-0.5 text-xs text-stone-600">
                            Sold out
                          </span>
                        )}
                      </span>
                      <span className="text-sm text-stone-700">
                        {formatMoney(Math.min(...item.sizes.map((size) => size.priceMinor)), menuData.currency)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>

      <section className="rounded-xl border border-stone-200 bg-white p-4 shadow-card">
        <h2 className="text-sm font-semibold text-stone-900">This order</h2>
        {lines.length === 0 ? (
          <div className="mt-2">
            <EmptyState>Add items from the menu.</EmptyState>
          </div>
        ) : (
          <ul className="mt-2 divide-y divide-stone-100">
            {lines.map((line) => (
              <li key={line.key} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>
                  {line.quantity}× {line.itemName} ({line.sizeName})
                  {line.optionNames.length > 0 && ` · ${line.optionNames.join(', ')}`}
                </span>
                <span className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Remove one"
                    className="h-14 w-14 rounded-lg border text-lg border-stone-300 disabled:opacity-40"
                    disabled={line.quantity <= 1}
                    onClick={() => setQuantity(line.key, line.quantity - 1)}
                  >
                    −
                  </button>
                  <button
                    type="button"
                    aria-label="Add one"
                    className="h-14 w-14 rounded-lg border text-lg border-stone-300 disabled:opacity-40"
                    disabled={line.quantity >= 20}
                    onClick={() => setQuantity(line.key, line.quantity + 1)}
                  >
                    +
                  </button>
                  <button
                    type="button"
                    className="text-xs text-red-600 underline"
                    onClick={() => removeLine(line.key)}
                  >
                    Remove
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Select
            label="Payment"
            value={paymentPref}
            onChange={(event) => setPaymentPref(event.target.value as PaymentPref)}
          >
            <option value="table">Pay at table</option>
            <option value="counter">Pay at counter</option>
          </Select>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-stone-700">Order note</span>
            <textarea
              value={note}
              maxLength={300}
              onChange={(event) => setNote(event.target.value)}
              className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm"
            />
          </label>
        </div>

        {priceChanged && (
          <p role="status" className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Some prices changed. Please check the new total.
          </p>
        )}
        <div className="mt-3 flex items-center justify-between border-t border-stone-200 pt-3">
          <span className="text-lg font-semibold text-stone-900">
            {formatMoney(totalMinor, menuData.currency)}
          </span>
          <Button
            className="min-h-14"
            disabled={!online || !tableId || lines.length === 0 || send.isPending}
            onClick={() => send.mutate()}
          >
            {send.isPending ? 'Sending…' : 'Send order'}
          </Button>
        </div>
      </section>

      {sheetItem && (
        <ItemSheet
          item={sheetItem}
          orderingOpen
          currency={menuData.currency}
          onClose={() => setSheetItem(null)}
        />
      )}
    </div>
  );
}
