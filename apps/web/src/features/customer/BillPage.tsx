import { MenuArt, productPhoto } from '../../components/MenuArt';
import type { CustomerBill, PaymentPref } from '@brewmez/shared';
import { formatMoney } from '@brewmez/shared';
import { useQuery } from '@tanstack/react-query';
import { Link, Navigate } from 'react-router-dom';
import { Icon } from '../../components/icons';
import { Alert, EmptyState, ErrorState, Loading, OfflineBanner, UnstableBanner } from '../../components/ui';
import { api, ApiError } from '../../lib/api';
import { useCustomerEvents } from '../../lib/events';
import { useOnline } from '../../lib/online';
import { loadSession } from '../../lib/table';
import { NOT_A_TAX_INVOICE, taxNote } from '../../lib/tax';
import { PrivacyFooter, ScanScreen } from './ScanScreen';

const PAY_TEXT: Record<PaymentPref, string> = {
  table: 'Staff will bring the card machine.',
  counter: 'Please pay at the counter.',
};

/** C6: the running bill, only after staff accepted one of this device's orders. */
export function BillPage() {
  const session = loadSession();
  const online = useOnline();
  const { unstable } = useCustomerEvents(Boolean(session));
  const bill = useQuery({
    queryKey: ['customer-bill'],
    queryFn: () => api.get<CustomerBill>('/api/c/bill'),
    enabled: Boolean(session),
    refetchInterval: unstable ? 10_000 : false,
  });

  if (!session) return <Navigate to="/" replace />;
  if (bill.isError && bill.error instanceof ApiError && bill.error.code === 'session_expired') {
    return (
      <ScanScreen
        title="Scan again"
        message="This table session ended, please scan the QR code on your table again."
      />
    );
  }
  if (bill.isPending) {
    return (
      <main className="p-4">
        <Loading label="Loading your bill" />
      </main>
    );
  }
  if (bill.isError) {
    return (
      <main className="p-4">
        <ErrorState error={bill.error} onRetry={() => void bill.refetch()} />
      </main>
    );
  }

  const data = bill.data;
  const prefs = [...new Set(data.orders.map((order) => order.paymentPref))];

  return (
    <main className="receipt mx-auto w-full max-w-2xl bg-white ambient pb-8">
      {!online && <OfflineBanner />}
      {unstable && <UnstableBanner />}
      <header className="border-b border-stone-200 px-4 pt-2 pb-4 sm:px-8 sm:pt-4 sm:pb-6">
        <Link to="/orders" className="-ml-2 inline-flex min-h-12 items-center gap-2 rounded-lg px-2 text-sm font-medium text-brand-700 hover:bg-brand-50">
          <Icon name="back" />
          Back to orders
        </Link>
        <h1 className="mt-2 page-title">Your bill</h1>
        <p className="text-xs text-stone-600">Table {session.tableLabel}</p>
      </header>

      {data.orders.length === 0 ? (
        <div className="p-4">
          <EmptyState>The bill is only available after staff accept an order.</EmptyState>
        </div>
      ) : (
        <section className="px-4 py-4 sm:px-8">
          <ul className="space-y-4">
            {data.orders.map((order) => (
              <li key={order.id} className="rounded-xl border border-stone-200 p-4 ambient">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-stone-900">{order.shortCode}</span>
                  <span className="text-sm text-stone-900">
                    {formatMoney(order.totalMinor, data.currency)}
                  </span>
                </div>
                <ul className="mt-2 divide-y divide-stone-100">
                  {order.items.map((line) => (
                    <li key={line.id} className="py-2">
                      <div className="flex items-start justify-between gap-2">
                        <MenuArt name={line.itemName} imageUrl={productPhoto(session.brand.name, { name: line.itemName, imageUrl: null })} size="size-12 shrink-0 rounded-xl" />
                        <div className="min-w-0 flex-1 break-words">
                          <p
                            className={
                              line.voided
                                ? 'text-sm text-stone-400 line-through'
                                : 'text-sm text-stone-900'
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
                        <span className="shrink-0 text-sm text-stone-700">
                          {formatMoney(line.lineTotalMinor, data.currency)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>

          <div className="mt-4 flex items-center justify-between border-t border-stone-200 pt-4">
            <span className="text-sm text-stone-600">Subtotal</span>
            <span className="text-2xl font-bold text-stone-900 tabular-nums">
              {formatMoney(data.totalMinor, data.currency)}
            </span>
          </div>
          <p className="mt-2 text-xs text-stone-600">{taxNote(data.taxRules)}</p>
          <div className="mt-4 space-y-2">
            {prefs.map((pref) => (
              <Alert key={pref} tone="info">
                {PAY_TEXT[pref]}
              </Alert>
            ))}
          </div>
          <p className="mt-4 text-xs text-stone-600">{NOT_A_TAX_INVOICE}</p>
        </section>
      )}

      <PrivacyFooter showPoweredBy={session.brand.showPoweredBy} />
    </main>
  );
}
