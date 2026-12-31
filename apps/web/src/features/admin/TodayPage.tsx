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
  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900">Today</h1>
          <p className="text-xs text-stone-500">
            Business date {data.businessDate}. Refreshes every minute.
          </p>
        </div>
        <div className="flex items-end gap-2">
          <Input label="Date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          <Button variant="secondary" onClick={() => setDate('')} disabled={!date}>
            Today
          </Button>
        </div>
      </header>

      <section className="grid gap-3 sm:grid-cols-3">
        <Card label="Paid" value={formatMoney(data.paidMinor, data.currency)} hint="Includes tax" />
        <Card label="Orders" value={String(data.ordersCount)} hint="Accepted and completed" />
        <Card
          label="Average order"
          value={formatMoney(data.averageOrderMinor, data.currency)}
          hint="Billed divided by orders"
        />
      </section>

      <Section title="Reconciliation">
        <dl className="grid gap-x-10 gap-y-2 text-sm sm:grid-cols-2">
          <Row label="Billed" value={formatMoney(data.billedMinor, data.currency)} />
          <Row label="Paid" value={formatMoney(data.paidMinor, data.currency)} />
          <Row label="Unpaid closes" value={formatMoney(data.unpaidCloses.totalMinor, data.currency)} />
          <Row label="Voided" value={formatMoney(data.voidedMinor, data.currency)} />
          <Row label="Tax collected" value={formatMoney(data.taxCollectedMinor, data.currency)} />
          <Row label="Net paid" value={formatMoney(data.netPaidMinor, data.currency)} />
        </dl>
        <p className="mt-2 text-xs text-stone-500">
          Net paid plus unpaid closes of {data.unpaidCloses.count} should explain billed, once voids
          are allowed for.
        </p>
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Top items">
          {data.topItems.length === 0 ? (
            <p className="text-sm text-stone-500">Nothing sold yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-stone-500">
                  <th className="pb-2">Item</th>
                  <th className="pb-2 text-right">Qty</th>
                  <th className="pb-2 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {data.topItems.map((item) => (
                  <tr key={item.name}>
                    <td className="py-2">{item.name}</td>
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
            <p className="text-sm text-stone-500">No payments yet.</p>
          ) : (
            <ul className="divide-y divide-stone-100 text-sm">
              {data.byMethod.map((entry) => (
                <li key={entry.method} className="flex items-center justify-between py-2">
                  <span>
                    {METHOD_LABEL[entry.method]}{' '}
                    <span className="text-xs text-stone-500">({entry.count})</span>
                  </span>
                  <span>
                    {formatMoney(entry.amountMinor, data.currency)}
                    <span className="ml-2 text-xs text-stone-500">
                      tax {formatMoney(entry.taxMinor, data.currency)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}

function Card({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-card">
      <p className="text-sm font-medium text-stone-600">{label}</p>
      <p className="mt-2 text-3xl font-bold tracking-tight text-stone-900 tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-stone-500">{hint}</p>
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
