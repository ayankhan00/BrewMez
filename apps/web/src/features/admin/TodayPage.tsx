import { ProductImage } from '../../components/ProductImage';
import { Icon } from '../../components/icons';
import { Link } from 'react-router-dom';
import type { TodayReport } from '@brewmez/shared';
import { formatMoney } from '@brewmez/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, ErrorState, Input, Loading, Section } from '../../components/ui';
import { api } from '../../lib/api';

const METHOD_LABEL = { cash: 'Cash', card: 'Card', wallet: 'Wallet', other: 'Other' } as const;

/** A1: revenue, orders, average, top items and method split for one business date. */
export function TodayPage() {
  const [date, setDate] = useState('');
  const report = useQuery({
    queryKey: ['today', date],
    queryFn: () => api.get<TodayReport>(`/api/a/reports/today${date ? `?date=${date}` : ''}`),
    refetchInterval: 60_000,
  });

  if (report.isPending) return <Loading label="Loading today" />;
  if (report.isError) return <ErrorState error={report.error} onRetry={() => void report.refetch()} />;

  const data = report.data;
  const highestQuantity = Math.max(1, ...data.topItems.map(item => item.quantity));
  const totalPayments = data.byMethod.reduce((sum, entry) => sum + entry.amountMinor, 0);
  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="workspace-label text-brand-700">Sales overview</p>
          <h1 className="mt-2 page-title">{date ? 'Daily report' : 'Today'}</h1>
          <p className="mt-2 text-sm text-stone-600">
            {new Date(data.businessDate + 'T12:00:00').toLocaleDateString('en-GB', { dateStyle: 'full' })}
          </p>
        </div>
        <div className="flex items-end gap-2">
          <Input label="Date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          <Button variant="secondary" onClick={() => setDate('')} disabled={!date}>
            Today
          </Button>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-4 md:grid-cols-3">
        <Card label="Paid" value={formatMoney(data.paidMinor, data.currency)} hint="Includes tax" />
        <Card label="Orders" value={String(data.ordersCount)} hint="Accepted and completed" />
        <Card
          label="Average order"
          value={formatMoney(data.averageOrderMinor, data.currency)}
          hint="Billed divided by orders"
        />
      </section>

      <nav aria-label="Admin shortcuts" className="grid grid-cols-3 gap-2 sm:gap-4">
        {([
          ['/admin/menu', 'menu', 'Menu'],
          ['/admin/orders', 'receipt', 'Orders'],
          ['/admin/tables', 'table', 'Tables'],
        ] as const).map(([to, icon, title]) => (
          <Link key={to} to={to} className="flex min-h-14 flex-col items-center justify-center gap-2 rounded-xl border border-brand-200 bg-brand-50 py-2 text-sm font-semibold text-brand-800 transition hover:bg-brand-100 sm:flex-row">
            <Icon name={icon} /> {title}
            <Icon name="back" className="hidden size-4 rotate-180 sm:block" />
          </Link>
        ))}
      </nav>

      <div className="grid gap-4 xl:grid-cols-2">
        <Section title="Top items">
          {data.topItems.length === 0 ? (
            <p className="text-sm text-stone-600">Nothing sold yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-stone-600">
                  <th className="pb-2">Item</th>
                  <th className="pb-2 text-right">Qty</th>
                  <th className="pb-2 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {data.topItems.map((item) => (
                  <tr key={item.name}>
                    <td className="w-1/2 py-4 pr-4 font-semibold">
                      <div className="flex flex-wrap items-center gap-2">
                        <ProductImage name={item.name} size="size-12" />
                        <span className="min-w-0 flex-1 basis-20 break-words">{item.name}</span>
                      </div>
                      <div aria-hidden className="mt-2 h-2 overflow-hidden rounded-full bg-stone-100">
                        <div className="h-full rounded-full bg-brand-600" style={{ width: `${100 * item.quantity / highestQuantity}%` }} />
                      </div>
                    </td>
                    <td className="py-2 text-right tabular-nums">{item.quantity}</td>
                    <td className="py-2 text-right tabular-nums">
                      {formatMoney(item.revenueMinor, data.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Section>

        <Section title="By payment method">
          {data.byMethod.length === 0 ? (
            <p className="text-sm text-stone-600">No payments yet.</p>
          ) : (
            <>
            {totalPayments > 0 && (
              <div aria-hidden className="mb-4 flex h-4 overflow-hidden rounded-full">
                {data.byMethod.map(entry => (
                  <div key={entry.method} className={METHOD_COLOR[entry.method]}
                    style={{ width: `${100 * entry.amountMinor / totalPayments}%` }} />
                ))}
              </div>
            )}
            <ul className="divide-y divide-stone-100 text-sm">
              {data.byMethod.map((entry) => (
                <li key={entry.method} className="flex flex-wrap items-center justify-between gap-2 py-4">
                  <span>
                    <span aria-hidden className={`mr-2 inline-block size-3 rounded-full ${METHOD_COLOR[entry.method]}`} />
                    {METHOD_LABEL[entry.method]}{' '}
                    <span className="text-xs text-stone-600">({entry.count})</span>
                  </span>
                  <span>
                    {formatMoney(entry.amountMinor, data.currency)}
                    <span className="ml-2 text-xs text-stone-600">
                      tax {formatMoney(entry.taxMinor, data.currency)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            </>
          )}
        </Section>
      </div>

      <Section title="Reconciliation">
        <dl className="grid gap-x-10 gap-y-2 text-sm sm:grid-cols-2">
          <Row label="Billed" value={formatMoney(data.billedMinor, data.currency)} />
          <Row label="Paid" value={formatMoney(data.paidMinor, data.currency)} />
          <Row label="Unpaid closes" value={formatMoney(data.unpaidCloses.totalMinor, data.currency)} />
          <Row label="Voided" value={formatMoney(data.voidedMinor, data.currency)} />
          <Row label="Tax collected" value={formatMoney(data.taxCollectedMinor, data.currency)} />
          <Row label="Net paid" value={formatMoney(data.netPaidMinor, data.currency)} />
        </dl>
        <p className="mt-2 text-xs text-stone-600">
          Net paid plus unpaid closes of {data.unpaidCloses.count} should explain billed, once voids
          are allowed for.
        </p>
      </Section>
    </div>
  );
}

const METHOD_COLOR = { cash: 'bg-brand-700', card: 'bg-amber-500', wallet: 'bg-sky-600', other: 'bg-stone-600' };

function Card({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="metric rounded-2xl border p-4 ambient first:col-span-2 md:first:col-span-1 lg:p-6">
      <p className="text-sm font-medium">{label}</p>
      <p className="mt-2 text-xl font-bold break-words tracking-tight tabular-nums sm:text-3xl">{value}</p>
      <p className="mt-2 text-xs">{hint}</p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-stone-600">{label}</dt>
      <dd className="font-medium text-stone-900 tabular-nums">{value}</dd>
    </div>
  );
}
