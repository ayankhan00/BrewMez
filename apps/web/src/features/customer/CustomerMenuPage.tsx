import type { CustomerItem, CustomerMenu } from '@brewmez/shared';
import { formatMoney } from '@brewmez/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { EmptyState, ErrorState, Loading, UnstableBanner } from '../../components/ui';
import { ApiError } from '../../lib/api';
import { fetchMenu } from '../../lib/customer-api';
import { useCustomerEvents } from '../../lib/events';
import { useOnline } from '../../lib/online';
import { loadSession } from '../../lib/table';
import { CartBar } from './CartBar';
import { ItemSheet } from './ItemSheet';
import { PrivacyFooter, ScanScreen } from './ScanScreen';
import { useCart } from './store';

function priceLabel(item: CustomerItem, currency: string): string {
  const cheapest = Math.min(...item.sizes.map((size) => size.priceMinor));
  return item.sizes.length > 1
    ? `From ${formatMoney(cheapest, currency)}`
    : formatMoney(cheapest, currency);
}

/** C2: header, search, category chips, sections and the item sheet. */
export function CustomerMenuPage() {
  const session = loadSession();
  const qrToken = session?.qrToken ?? '';
  const online = useOnline();
  const { unstable } = useCustomerEvents(Boolean(qrToken));
  const [search, setSearch] = useState('');
  const [sheetItem, setSheetItem] = useState<CustomerItem | null>(null);
  const lines = useCart((state) => state.lines);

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

  if (menu.isPending) {
    return (
      <main className="p-4">
        <Loading label="Loading the menu" />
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

  const data: CustomerMenu = menu.data;
  const term = search.trim().toLowerCase();
  const categories = data.categories
    .map((category) => ({
      ...category,
      items: term
        ? category.items.filter((item) => item.name.toLowerCase().includes(term))
        : category.items,
    }))
    .filter((category) => category.items.length > 0);

  return (
    <main className="mx-auto min-h-full w-full max-w-2xl bg-white pb-28">
      {!online && (
        <div className="bg-slate-900 px-4 py-2 text-center text-sm text-white">
          You are offline. Some things may not update.
        </div>
      )}
      {unstable && <UnstableBanner />}

      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {session.brand.logoUrl && (
              <img src={session.brand.logoUrl} alt="" className="h-9 w-9 rounded-lg object-cover" />
            )}
            <div className="min-w-0">
              <p
                className="truncate text-sm font-semibold"
                style={{ color: session.brand.primaryColor }}
              >
                {session.brand.name}
              </p>
              <p className="truncate text-xs text-slate-500">
                Table {session.tableLabel} · {session.branchName}
              </p>
            </div>
          </div>
          <Link to="/orders" className="shrink-0 text-xs text-slate-600 underline">
            Orders
          </Link>
        </div>
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search the menu"
          aria-label="Search the menu"
          className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </header>

      {!data.ordering.open && (
        <div className="bg-amber-50 px-4 py-2 text-sm text-amber-800">
          {data.ordering.message || 'Ordering is paused right now, please ask staff.'}
        </div>
      )}

      <nav className="flex gap-2 overflow-x-auto px-4 py-2" aria-label="Categories">
        {categories.map((category) => (
          <button
            key={category.id}
            type="button"
            className="shrink-0 rounded-full border border-slate-300 px-3 py-1 text-sm text-slate-700"
            onClick={() =>
              document
                .getElementById(`category-${category.id}`)
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
          >
            {category.name}
          </button>
        ))}
      </nav>

      <div className="px-4">
        {categories.length === 0 ? (
          <div className="py-6">
            <EmptyState>
              {term ? 'Nothing matched that search.' : 'The menu is empty right now.'}
            </EmptyState>
          </div>
        ) : (
          categories.map((category) => (
            <section
              key={category.id}
              id={`category-${category.id}`}
              className="scroll-mt-36 pt-4"
            >
              <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                {category.name}
              </h2>
              <ul>
                {category.items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => setSheetItem(item)}
                      className="flex w-full items-start justify-between gap-3 border-b border-slate-100 py-3 text-left"
                    >
                      <span className="min-w-0">
                        <span className="flex items-center gap-2">
                          <span className="font-medium text-slate-900">{item.name}</span>
                          {!item.available && (
                            <span className="rounded bg-slate-200 px-2 py-0.5 text-xs text-slate-600">
                              Sold out
                            </span>
                          )}
                        </span>
                        {item.description && (
                          <span className="mt-0.5 line-clamp-2 block text-sm text-slate-500">
                            {item.description}
                          </span>
                        )}
                        <span className="mt-1 block text-sm text-slate-700">
                          {priceLabel(item, data.currency)}
                        </span>
                      </span>
                      <span
                        aria-hidden
                        className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-lg text-white"
                        style={{ backgroundColor: session.brand.primaryColor }}
                      >
                        +
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>

      <PrivacyFooter showPoweredBy={session.brand.showPoweredBy} />

      <CartBar lines={lines} currency={data.currency} />

      {sheetItem && (
        <ItemSheet
          item={sheetItem}
          orderingOpen={data.ordering.open}
          currency={data.currency}
          onClose={() => setSheetItem(null)}
        />
      )}
    </main>
  );
}
