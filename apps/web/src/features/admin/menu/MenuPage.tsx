import { ProductImage } from '../../../components/ProductImage';
import type { Category, ItemSize, MenuItem } from '@brewmez/shared';
import { formatMoney, STATIONS } from '@brewmez/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Alert,
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Loading,
  Section,
  Select,
  Toggle,
} from '../../../components/ui';
import { api, errorMessage, fieldErrors } from '../../../lib/api';
import { minorToRupees, rupeesToMinor } from '../../../lib/money';

interface PriceEdit {
  sizeId: string;
  label: string;
  from: number;
  value: string;
}

interface PriceConfirm {
  sizeId: string;
  label: string;
  from: number;
  to: number;
}

export function MenuPage() {
  const queryClient = useQueryClient();
  const categories = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get<Category[]>('/api/a/categories'),
  });
  const items = useQuery({
    queryKey: ['items'],
    queryFn: () => api.get<MenuItem[]>('/api/a/items'),
  });

  const [selected, setSelected] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [dragId, setDragId] = useState<string | null>(null);
  const [newCategory, setNewCategory] = useState({ name: '', station: 'bar' });
  const [priceEdit, setPriceEdit] = useState<PriceEdit | null>(null);
  const [confirm, setConfirm] = useState<PriceConfirm | null>(null);
  const [addItemOpen, setAddItemOpen] = useState(false);
  const [newItem, setNewItem] = useState({ name: '', sizeName: 'Standard', price: '' });

  const invalidate = (...keys: string[]) => {
    for (const key of keys) void queryClient.invalidateQueries({ queryKey: [key] });
  };

  const saveCategory = useMutation({
    mutationFn: (value: { id: string; patch: { name?: string; active?: boolean } }) =>
      api.patch<Category>(`/api/a/categories/${value.id}`, value.patch),
    onSuccess: () => invalidate('categories'),
  });
  const createCategory = useMutation({
    mutationFn: () =>
      api.post<Category>('/api/a/categories', {
        name: newCategory.name.trim(),
        station: newCategory.station,
      }),
    onSuccess: () => {
      setNewCategory({ name: '', station: 'bar' });
      invalidate('categories');
    },
  });
  const reorder = useMutation({
    mutationFn: (ids: string[]) => api.post<Category[]>('/api/a/categories/reorder', { ids }),
    onSuccess: () => invalidate('categories'),
  });
  const savePrice = useMutation({
    mutationFn: (value: { sizeId: string; priceMinor: number }) =>
      api.patch<ItemSize>(`/api/a/sizes/${value.sizeId}`, { priceMinor: value.priceMinor }),
    onSuccess: () => {
      setConfirm(null);
      setPriceEdit(null);
      invalidate('items', 'item');
    },
  });
  const toggleItem = useMutation({
    mutationFn: (value: { id: string; active: boolean }) =>
      api.patch<MenuItem>(`/api/a/items/${value.id}`, { active: value.active }),
    onSuccess: () => invalidate('items'),
  });
  const createItem = useMutation({
    mutationFn: (categoryId: string) =>
      api.post<MenuItem>('/api/a/items', {
        name: newItem.name.trim(),
        categoryId,
        sizes: [
          {
            name: newItem.sizeName.trim() || 'Standard',
            // The button stays disabled until this is a valid price.
            priceMinor: rupeesToMinor(newItem.price)!,
          },
        ],
      }),
    onSuccess: () => {
      setAddItemOpen(false);
      setNewItem({ name: '', sizeName: 'Standard', price: '' });
      invalidate('items');
    },
  });

  if (categories.isPending || items.isPending) return <Loading />;
  if (categories.isError) return <ErrorState error={categories.error} onRetry={() => categories.refetch()} />;
  if (items.isError) return <ErrorState error={items.error} onRetry={() => items.refetch()} />;

  const categoryList = categories.data;
  const selectedId = selected ?? categoryList[0]?.id ?? null;
  const currentCategory = categoryList.find(category => category.id === selectedId);
  function selectCategory(id: string) {
    setSearch('');
    setSelected(id);
  }
  const term = search.trim().toLowerCase();
  const visibleItems = term
    ? items.data.filter((item) => item.name.toLowerCase().includes(term))
    : items.data.filter((item) => item.categoryId === selectedId);

  const mutationError = [
    saveCategory.error,
    createCategory.error,
    reorder.error,
    savePrice.error,
    toggleItem.error,
    createItem.error,
  ].find(Boolean);

  function dropOn(targetId: string) {
    if (!dragId || dragId === targetId) return;
    const ids = categoryList.map((category) => category.id);
    const from = ids.indexOf(dragId);
    const to = ids.indexOf(targetId);
    if (from < 0 || to < 0) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]!);
    setDragId(null);
    reorder.mutate(ids);
  }

  function startConfirm(edit: PriceEdit) {
    const to = rupeesToMinor(edit.value);
    if (to === null) return;
    if (to === edit.from) {
      setPriceEdit(null);
      return;
    }
    setConfirm({ sizeId: edit.sizeId, label: edit.label, from: edit.from, to });
  }

  return (
    <div className="space-y-4">
      <div className="work-cover">
        <div>
          <p className="workspace-label text-apricot">Catalog</p>
          <h1 className="mt-2 font-display text-4xl font-semibold">Menu</h1>
          <p className="mt-2 text-sm text-brand-50">{items.data.length} items across {categoryList.length} categories</p>
          <a href="#categories" className="inline-flex min-h-12 items-center text-sm font-semibold text-apricot underline underline-offset-4 lg:hidden">
            Manage categories
          </a>
        </div>
      </div>

      {mutationError && <Alert>{errorMessage(mutationError)}</Alert>}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[280px_minmax(0,1fr)] max-lg:[&>#categories]:order-last">
        <Section id="categories" title="Categories" description="Drag to reorder.">
          <a href="#items" className="mb-4 block text-sm font-semibold text-brand-700 underline lg:hidden">Back to items</a>
          <ul className="space-y-2">
            {categoryList.map((category) => (
              <li
                key={category.id}
                draggable
                onDragStart={() => setDragId(category.id)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => dropOn(category.id)}
                className={`flex min-h-12 items-center gap-2 rounded-xl px-2 ${
                  category.id === selectedId && !term ? 'bg-brand-100 font-bold' : 'hover:bg-stone-50'
                }`}
              >
                <span className="cursor-grab text-stone-400" aria-hidden>
                  ⋮⋮
                </span>
                <button
                  type="button"
                  className="min-h-12 flex-1 text-left text-sm text-stone-800"
                  onClick={() => {
                    selectCategory(category.id);
                    if (window.matchMedia('(width < 64rem)').matches) {
                      document.getElementById('items')?.scrollIntoView();
                    }
                  }}
                >
                  {category.name}
                </button>
                <Toggle
                  checked={category.active}
                  label=""
                  onChange={(active) => saveCategory.mutate({ id: category.id, patch: { active } })}
                />
              </li>
            ))}
          </ul>
          {categoryList.length === 0 && <EmptyState>No categories yet.</EmptyState>}

          <form
            className="mt-4 space-y-2 border-t border-stone-200 pt-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (newCategory.name.trim()) createCategory.mutate();
            }}
          >
            <Input
              label="New category"
              value={newCategory.name}
              onChange={(event) =>
                setNewCategory({ ...newCategory, name: event.target.value })
              }
              error={fieldErrors(createCategory.error).name?.[0]}
            />
            <Select
              label="Station"
              value={newCategory.station}
              onChange={(event) => setNewCategory({ ...newCategory, station: event.target.value })}
            >
              {STATIONS.map((station) => (
                <option key={station} value={station}>
                  {station}
                </option>
              ))}
            </Select>
            <Button type="submit" disabled={createCategory.isPending} className="w-full">
              Add category
            </Button>
          </form>
        </Section>

        <Section
          id="items"
          title={term ? 'Search results' : currentCategory?.name ?? 'Items'}
          description={term ? 'Searching every category.' : 'Prices before tax.'}
          actions={
            <div className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:w-auto">
              <Input
                type="search"
                aria-label="Search all items"
                placeholder="Search all items"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <Button onClick={() => setAddItemOpen(true)} disabled={!selectedId}>
                Add item
              </Button>
            </div>
          }
        >
          {categoryList.length > 0 && (
            <div className="mb-4 lg:hidden">
              <Select label="Browse category" value={term ? '' : selectedId ?? ''} onChange={event => selectCategory(event.target.value)}>
                {term && <option value="" disabled>All categories</option>}
                {categoryList.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
              </Select>
            </div>
          )}
          {visibleItems.length === 0 ? (
            <EmptyState>{term ? 'No matching items. Try a different name.' : 'No items here yet.'}</EmptyState>
          ) : (
            <ul className="divide-y divide-stone-200">
              {visibleItems.map((item) => (
                <li
                  key={item.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-4 first:pt-0 last:pb-0 xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,35%)]"
                >
                  <Link
                    to={`/admin/menu/items/${item.id}`}
                    className="group flex min-w-0 items-center gap-2 rounded-xl text-sm font-semibold text-stone-900 hover:text-brand-700 sm:gap-4 sm:text-base"
                  >
                    <ProductImage name={item.name} imageUrl={item.imageUrl} size="size-14 sm:size-20" />
                    <span className="min-w-0 break-words group-hover:underline">{item.name}</span>
                  </Link>
                  <Toggle
                    checked={item.active}
                    label="Active"
                    onChange={(active) => toggleItem.mutate({ id: item.id, active })}
                  />
                  <span className="col-span-2 flex flex-wrap items-center gap-2 xl:col-span-1 xl:justify-end">
                    {item.sizes.map((size) =>
                      priceEdit?.sizeId === size.id ? (
                        <span key={size.id} className="flex flex-wrap items-center gap-2">
                          <input
                            aria-label={`Price for ${item.name} ${size.name}`}
                            className="w-24 rounded-md border border-stone-300 px-2 py-2 text-sm"
                            inputMode="decimal"
                            value={priceEdit.value}
                            onChange={(event) =>
                              setPriceEdit({ ...priceEdit, value: event.target.value })
                            }
                          />
                          <Button
                            variant="secondary"
                            className="px-2 py-2 text-xs"
                            disabled={rupeesToMinor(priceEdit.value) === null}
                            onClick={() => startConfirm(priceEdit)}
                          >
                            Set
                          </Button>
                          <Button
                            variant="ghost"
                            className="px-2 py-2 text-xs"
                            onClick={() => setPriceEdit(null)}
                          >
                            Cancel
                          </Button>
                        </span>
                      ) : (
                        <button
                          key={size.id}
                          type="button"
                          onClick={() =>
                            setPriceEdit({
                              sizeId: size.id,
                              label: `${item.name} · ${size.name}`,
                              from: size.priceMinor,
                              value: minorToRupees(size.priceMinor),
                            })
                          }
                          className="min-h-12 rounded-xl bg-brand-50 px-4 py-2 text-sm font-semibold text-brand-800 tabular-nums transition hover:bg-brand-100"
                        >
                          <span className="mr-2 font-normal text-stone-600">{size.name}</span>{formatMoney(size.priceMinor)}
                        </button>
                      ),
                    )}
                    {!item.active && <span className="text-xs text-stone-600">Inactive</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <Dialog
        open={confirm !== null}
        title="Change price?"
        onClose={() => setConfirm(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button
              disabled={savePrice.isPending}
              onClick={() =>
                confirm && savePrice.mutate({ sizeId: confirm.sizeId, priceMinor: confirm.to })
              }
            >
              Save new price
            </Button>
          </>
        }
      >
        {confirm && (
          <p className="text-sm text-stone-700">
            {confirm.label}: {formatMoney(confirm.from)} → {formatMoney(confirm.to)}
          </p>
        )}
      </Dialog>

      <Dialog
        open={addItemOpen}
        title="Add item"
        onClose={() => setAddItemOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddItemOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={
                createItem.isPending ||
                !newItem.name.trim() ||
                !selectedId ||
                rupeesToMinor(newItem.price) === null
              }
              onClick={() => selectedId && createItem.mutate(selectedId)}
            >
              Create item
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Name"
            value={newItem.name}
            onChange={(event) => setNewItem({ ...newItem, name: event.target.value })}
            error={fieldErrors(createItem.error).name?.[0]}
          />
          <Input
            label="Size name"
            value={newItem.sizeName}
            onChange={(event) => setNewItem({ ...newItem, sizeName: event.target.value })}
            hint="Use Standard for single-size items."
          />
          <Input
            label="Price in rupees"
            inputMode="decimal"
            value={newItem.price}
            onChange={(event) => setNewItem({ ...newItem, price: event.target.value })}
            error={
              newItem.price.trim() !== '' && rupeesToMinor(newItem.price) === null
                ? 'Enter a price'
                : undefined
            }
          />
        </div>
      </Dialog>
    </div>
  );
}

