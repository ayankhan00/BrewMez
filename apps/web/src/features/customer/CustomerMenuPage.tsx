import { MenuArt, productPhoto } from '../../components/MenuArt';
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
  const [compact, setCompact] = useState(false);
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
    const sections = Array.from(document.querySelectorAll<HTMLElement>('[id^="category-"]'));
    let frame = 0;
    function update() {
      frame = 0;
      // Read the current layout, not queued intersections from before a category jump.
      let current = sections[0];
      for (const section of sections) {
        if (section.getBoundingClientRect().top > 160) break;
        current = section;
      }
      if (window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1) {
        current = sections.at(-1);
      }
      setActiveCategory(current?.id.slice('category-'.length) ?? '');
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    const observer = new ResizeObserver(schedule);
    sections.forEach(section => observer.observe(section));
    window.addEventListener('scroll', schedule, { passive: true });
    schedule();
    return () => {
      window.removeEventListener('scroll', schedule);
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [menu.data, search]);

  useEffect(() => {
    const chip = document.getElementById(`chip-${activeCategory}`);
    const row = chip?.parentElement;
    if (chip && row && (chip.offsetLeft < row.scrollLeft || chip.offsetLeft + chip.offsetWidth > row.scrollLeft + row.clientWidth)) {
      row.scrollTo({ left: chip.offsetLeft - 16 });
    }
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
  const quantities = new Map<string, number>();
  for (const line of lines) {
    quantities.set(line.itemId, (quantities.get(line.itemId) ?? 0) + line.quantity);
  }
  function jumpTo(id: string) {
    document.getElementById('category-' + id)?.scrollIntoView({ block: 'start' });
    setActiveCategory(id);
  }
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
    <main className="mx-auto min-h-full w-full max-w-5xl bg-canvas pb-32">
      {!online && <OfflineBanner />}
      {unstable && <UnstableBanner />}

      <header className="ambient menu-cover mx-4 mt-4 flex min-h-40 items-center rounded-3xl p-6 sm:min-h-56 sm:p-10">
          <div className="min-w-0 max-w-[54%] space-y-2">
            {session.brand.logoUrl && (
              <img src={session.brand.logoUrl} alt="" className="h-12 w-12 rounded-xl object-cover" />
            )}
            <p className="text-xs font-bold tracking-[.16em] text-apricot uppercase">Table {session.tableLabel}</p>
            <h1 className="font-display text-4xl leading-none font-semibold tracking-tight text-balance break-words text-white sm:text-6xl">
              {session.brand.name}
            </h1>
            {session.branchName !== session.brand.name && <p className="text-sm text-white">{session.branchName}</p>}
          </div>
      </header>
      <div className="sticky top-0 z-20 border-b border-stone-200 ambient glass-surface pt-4">
        <div className="flex items-center gap-2 px-4">
          <div className="relative min-w-0 flex-1">
            <Icon
              name="search"
              className="pointer-events-none absolute top-1/2 left-4 hidden h-4 w-4 -translate-y-1/2 text-stone-600 min-[360px]:block"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setActiveCategory('');
                window.scrollTo(0, 0);
              }}
              placeholder="Search"
              aria-label="Search the menu"
              className="min-h-12 w-full rounded-xl ambient amb-surface light-well px-4 text-base placeholder:text-stone-600 min-[360px]:pl-12"
            />
          </div>
          <button type="button" className="ambient amb-fillet grid size-12 shrink-0 place-items-center rounded-xl border border-stone-200 bg-white text-brand-800 hover:bg-brand-50"
            aria-label={compact ? 'Show photo grid' : 'Show compact list'}
            onClick={() => {
              setCompact(!compact);
              if (window.scrollY > 160 && activeCategory) requestAnimationFrame(() => jumpTo(activeCategory));
            }}>
            <Icon name={compact ? 'grid' : 'list'} />
          </button>
          <Link to="/orders" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-brand-900 px-4 text-sm font-semibold text-white hover:bg-brand-700">
            <Icon name="receipt" className="size-4" /> Orders
          </Link>
        </div>
        <div className="flex items-center gap-2 pl-4">
          <label className="relative grid size-12 shrink-0 place-items-center rounded-full text-brand-800 hover:bg-brand-100 focus-within:ring-2">
            <Icon name="menu" />
            <select className="absolute inset-0 w-full opacity-0" aria-label="Jump to category"
              value="" onChange={event => jumpTo(event.target.value)}>
              <option disabled value="">All categories</option>
              {categories.map(category => <option key={category.id} value={category.id}>{category.name} ({category.items.length})</option>)}
            </select>
          </label>
          <nav
            className="no-scrollbar relative flex gap-2 overflow-x-auto py-2 pr-4"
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
                  style={active ? { backgroundColor: `color-mix(in srgb, ${session.brand.primaryColor} 20%, var(--color-brand-900))` } : undefined}
                  className={`min-h-12 shrink-0 rounded-full px-4 text-sm font-medium transition ${
                    active
                      ? 'bg-brand-700 text-white'
                      : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                  }`}
                  onClick={() => jumpTo(category.id)}
                >
                  {category.name}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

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
              className="scroll-mt-32 pt-6"
            >
              <h2 className="flex items-baseline gap-2 font-display text-2xl font-semibold tracking-tight text-brand-900 sm:text-3xl">
                {category.name}
                <span className="font-sans text-sm font-medium tracking-normal text-stone-600">{category.items.length}</span>
              </h2>
              <ul className={compact ? 'ambient product-list' : 'product-grid'}>
                {category.items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => setSheetItem({ ...item, imageUrl: productPhoto(session.brand.name, item) })}
                      className={compact ? 'product' : 'ambient product'}
                    >
                      <span className="product-frame">
                        <MenuArt name={item.name} imageUrl={productPhoto(session.brand.name, item)} size="product-photo" />
                      </span>
                      <span className="product-copy">
                        <span className="flex flex-wrap items-center gap-2">
                          <span
                            className={`product-name ${item.available ? 'text-stone-900' : 'text-stone-600'}`}
                          >
                            {item.name}
                          </span>
                          {!item.available && (
                            <span className="shrink-0 rounded-full bg-stone-200 px-2 py-2 text-xs font-medium text-stone-700">
                              Sold out
                            </span>
                          )}
                        </span>
                        {item.description && (
                          <span className="mt-2 line-clamp-2 block text-sm text-stone-600">
                            {item.description}
                          </span>
                        )}
                        <span className="product-price">
                          {priceLabel(item, data.currency)}
                          {quantities.has(item.id) && <span className="ml-2 inline-block rounded-full bg-brand-100 px-2 text-xs font-semibold">{quantities.get(item.id)} in cart</span>}
                        </span>
                      </span>
                      <span
                        aria-hidden
                        className={`ambient amb-fillet product-add ${
                          item.available ? '' : 'opacity-30'
                        }`}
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
