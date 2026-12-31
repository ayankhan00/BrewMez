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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-stone-900">Menu</h1>
      </div>

      {mutationError && <Alert>{errorMessage(mutationError)}</Alert>}

      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <Section title="Categories" description="Drag to reorder.">
          <ul className="space-y-1">
            {categoryList.map((category) => (
              <li
                key={category.id}
                draggable
                onDragStart={() => setDragId(category.id)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => dropOn(category.id)}
                className={`flex items-center gap-2 rounded-md px-2 py-1 ${
                  category.id === selectedId ? 'bg-stone-100' : ''
                }`}
              >
                <span className="cursor-grab text-stone-400" aria-hidden>
                  ⋮⋮
                </span>
                <button
                  type="button"
                  className="flex-1 text-left text-sm text-stone-800"
                  onClick={() => setSelected(category.id)}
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
          title="Items"
          description={term ? 'Searching every category.' : 'Prices are what the customer pays before tax.'}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Input
                placeholder="Search all items"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="w-44"
              />
              <Button onClick={() => setAddItemOpen(true)} disabled={!selectedId}>
                Add item
              </Button>
            </div>
          }
        >
          {visibleItems.length === 0 ? (
            <EmptyState>No items here yet.</EmptyState>
          ) : (
            <ul className="space-y-2">
              {visibleItems.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center gap-3 rounded-md border border-stone-200 px-3 py-2"
                >
                  <Link
                    to={`/admin/menu/items/${item.id}`}
                    className="flex-1 text-sm font-medium text-stone-900 hover:underline"
                  >
                    {item.name}
                  </Link>
                  <Toggle
                    checked={item.active}
                    label="Active"
                    onChange={(active) => toggleItem.mutate({ id: item.id, active })}
                  />
                  <span className="flex flex-wrap items-center gap-1">
                    {item.sizes.map((size) =>
                      priceEdit?.sizeId === size.id ? (
                        <span key={size.id} className="flex items-center gap-1">
                          <input
                            aria-label={`Price for ${item.name} ${size.name}`}
                            className="w-24 rounded-md border border-stone-300 px-2 py-1 text-sm"
                            inputMode="decimal"
                            value={priceEdit.value}
                            onChange={(event) =>
                              setPriceEdit({ ...priceEdit, value: event.target.value })
                            }
                          />
                          <Button
                            variant="secondary"
                            className="px-2 py-1 text-xs"
                            disabled={rupeesToMinor(priceEdit.value) === null}
                            onClick={() => startConfirm(priceEdit)}
                          >
                            Set
                          </Button>
                          <Button
                            variant="ghost"
                            className="px-2 py-1 text-xs"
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
                          className="rounded-full border border-stone-300 px-3 py-1 text-xs text-stone-700 hover:bg-stone-100"
                        >
                          {size.name} {formatMoney(size.priceMinor)}
                        </button>
                      ),
                    )}
                    {!item.active && <span className="text-xs text-stone-500">Inactive</span>}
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
        <div className="space-y-3">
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

