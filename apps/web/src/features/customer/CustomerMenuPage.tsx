import type { CustomerItem, CustomerMenu } from '@brewmez/shared';
import { formatMoney } from '@brewmez/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Icon } from '../../components/icons';
import { EmptyState, ErrorState, Loading, OfflineBanner, UnstableBanner } from '../../components/ui';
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
  const [activeCategory, setActiveCategory] = useState('');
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

  // The chip for the section under the header stays highlighted while the menu scrolls.
  useEffect(() => {
    if (!menu.data) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const top = entries.find((entry) => entry.isIntersecting);
        if (top) setActiveCategory(top.target.id.replace('category-', ''));
      },
      { rootMargin: '-190px 0px -70% 0px' },
    );
    document.querySelectorAll('[id^="category-"]').forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [menu.data, search]);

  useEffect(() => {
    const chip = document.getElementById(`chip-${activeCategory}`);
    const row = chip?.parentElement;
    if (chip && row) row.scrollTo({ left: chip.offsetLeft - 16, behavior: 'smooth' });
  }, [activeCategory]);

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
    <main className="mx-auto min-h-full w-full max-w-2xl bg-white pb-32">
      {!online && <OfflineBanner />}
      {unstable && <UnstableBanner />}

      <header className="sticky top-0 z-20 border-b border-stone-200 bg-white/95 pt-3 backdrop-blur">
        <div className="flex items-center justify-between gap-2 px-4">
          <div className="flex min-w-0 items-center gap-3">
            {session.brand.logoUrl && (
              <img src={session.brand.logoUrl} alt="" className="h-11 w-11 rounded-xl object-cover" />
            )}
            <div className="min-w-0">
              <p
                className="truncate text-lg leading-tight font-bold tracking-tight"
                style={{ color: session.brand.primaryColor }}
              >
                {session.brand.name}
              </p>
              <p className="truncate text-sm text-stone-600">
                Table {session.tableLabel} · {session.branchName}
              </p>
            </div>
          </div>
          <Link to="/orders" className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-stone-300 px-4 text-sm font-medium text-stone-800 transition hover:bg-stone-100"
          >
            <Icon name="receipt" className="h-4 w-4" />
            Orders
          </Link>
        </div>
        <div className="relative mt-3 px-4">
          <Icon
            name="search"
            className="pointer-events-none absolute top-1/2 left-7 h-5 w-5 -translate-y-1/2 text-stone-500"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search the menu"
            aria-label="Search the menu"
            className="min-h-12 w-full rounded-xl border border-stone-200 bg-stone-100 pr-3 pl-11 text-base placeholder:text-stone-500"
          />
        </div>
        <nav
          className="no-scrollbar relative flex gap-2 overflow-x-auto px-4 py-3"
          aria-label="Categories"
        >
          {categories.map((category) => {
            const active = category.id === (activeCategory || categories[0]?.id);
            return (
              <button
                key={category.id}
                id={`chip-${category.id}`}
                type="button"
                aria-current={active ? 'true' : undefined}
                className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-medium transition ${
                  active
                    ? 'bg-brand-700 text-white'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
                onClick={() =>
                  document
                    .getElementById(`category-${category.id}`)
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
              >
                {category.name}
              </button>
            );
          })}
        </nav>
      </header>

      {!data.ordering.open && (
        <div className="bg-amber-50 px-4 py-2 text-sm text-amber-800">
          {data.ordering.message || 'Ordering is paused right now, please ask staff.'}
        </div>
      )}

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
              className="scroll-mt-44 pt-6"
            >
              <h2 className="text-xl font-bold tracking-tight text-stone-900">
                {category.name}
              </h2>
              <ul>
                {category.items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => setSheetItem(item)}
                      className="flex w-full items-center justify-between gap-4 border-b border-stone-100 py-4 text-left transition active:bg-brand-50"
                    >
                      <span className="min-w-0">
                        <span className="flex items-center gap-2">
                          <span
                            className={`text-base font-semibold ${item.available ? 'text-stone-900' : 'text-stone-500'}`}
                          >
                            {item.name}
                          </span>
                          {!item.available && (
                            <span className="shrink-0 rounded-full bg-stone-200 px-2 py-0.5 text-xs font-medium text-stone-700">
                              Sold out
                            </span>
                          )}
                        </span>
                        {item.description && (
                          <span className="mt-0.5 line-clamp-2 block text-sm text-stone-600">
                            {item.description}
                          </span>
                        )}
                        <span className="mt-1 block text-sm font-medium text-stone-700 tabular-nums">
                          {priceLabel(item, data.currency)}
                        </span>
                      </span>
                      <span
                        aria-hidden
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white ${
                          item.available ? '' : 'opacity-30'
                        }`}
                        style={{ backgroundColor: session.brand.primaryColor }}
                      >
                        <Icon name="plus" />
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
