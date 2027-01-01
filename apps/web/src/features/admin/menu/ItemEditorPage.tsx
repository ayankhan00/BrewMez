import { ProductImage } from '../../../components/ProductImage';
import type { Category, MenuItem, OptionGroup } from '@brewmez/shared';
import { formatMoney } from '@brewmez/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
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
  Textarea,
  Toggle,
} from '../../../components/ui';
import { api, errorMessage, fieldErrors } from '../../../lib/api';
import { minorToRupees, rupeesToMinor } from '../../../lib/money';

export function ItemEditorPage() {
  const { id } = useParams<{ id: string }>();
  const item = useQuery({
    queryKey: ['item', id],
    queryFn: () => api.get<MenuItem>(`/api/a/items/${id}`),
    enabled: Boolean(id),
  });
  const categories = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get<Category[]>('/api/a/categories'),
  });
  const groups = useQuery({
    queryKey: ['option-groups'],
    queryFn: () => api.get<OptionGroup[]>('/api/a/option-groups'),
  });

  if (item.isPending || categories.isPending || groups.isPending) return <Loading />;
  if (item.isError) return <ErrorState error={item.error} onRetry={() => item.refetch()} />;
  if (categories.isError) return <ErrorState error={categories.error} />;
  if (groups.isError) return <ErrorState error={groups.error} />;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 rounded-3xl bg-brand-900 p-4 text-white sm:p-6">
        <ProductImage name={item.data.name} imageUrl={item.data.imageUrl} size="size-20 sm:size-32" />
        <div className="min-w-0">
          <Link to="/admin/menu" className="text-sm font-semibold text-apricot hover:underline">
            ← Menu
          </Link>
          <h1 className="mt-2 font-display text-2xl font-semibold break-words sm:text-4xl">{item.data.name}</h1>
        </div>
      </div>

      <DetailsSection item={item.data} categories={categories.data} />
      <SizesSection item={item.data} />
      <GroupsSection item={item.data} groups={groups.data} />
    </div>
  );
}

function DetailsSection({ item, categories }: { item: MenuItem; categories: Category[] }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    name: item.name,
    description: item.description ?? '',
    categoryId: item.categoryId,
    imageUrl: item.imageUrl ?? '',
    active: item.active,
  });
  const [saved, setSaved] = useState(false);

  const save = useMutation({
    mutationFn: () =>
      api.patch<MenuItem>(`/api/a/items/${item.id}`, {
        name: form.name.trim(),
        description: form.description.trim() === '' ? null : form.description.trim(),
        categoryId: form.categoryId,
        imageUrl: form.imageUrl.trim() === '' ? null : form.imageUrl.trim(),
        active: form.active,
      }),
    onSuccess: () => {
      setSaved(true);
      void queryClient.invalidateQueries({ queryKey: ['item', item.id] });
      void queryClient.invalidateQueries({ queryKey: ['items'] });
    },
  });

  const field = fieldErrors(save.error);

  return (
    <Section
      title="Details"
      actions={saved && !save.isPending ? <span className="text-xs text-green-700">Saved</span> : null}
    >
      <div className="grid gap-2 md:grid-cols-2">
        <Input
          label="Name"
          value={form.name}
          onChange={(event) => setForm({ ...form, name: event.target.value })}
          error={field.name?.[0]}
        />
        <Select
          label="Category"
          value={form.categoryId}
          onChange={(event) => setForm({ ...form, categoryId: event.target.value })}
        >
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </Select>
        <div className="md:col-span-2">
          <Textarea
            label="Description"
            rows={3}
            value={form.description}
            onChange={(event) => setForm({ ...form, description: event.target.value })}
            error={field.description?.[0]}
          />
        </div>
        <div className="md:col-span-2">
          <Input
            label="Image URL (optional)"
            value={form.imageUrl}
            onChange={(event) => setForm({ ...form, imageUrl: event.target.value })}
            error={field.imageUrl?.[0]}
            hint="Use an HTTPS link to override the default menu image."
          />
        </div>
      </div>

      {save.isError && <div className="mt-4"><Alert>{errorMessage(save.error)}</Alert></div>}

      <div className="mt-4 flex items-center justify-between">
        <Toggle
          label="Active"
          checked={form.active}
          onChange={(active) => setForm({ ...form, active })}
        />
        <Button
          disabled={save.isPending || !form.name.trim()}
          onClick={() => {
            setSaved(false);
            save.mutate();
          }}
        >
          Save details
        </Button>
      </div>
    </Section>
  );
}

interface SizeRow {
  key: string;
  id: string | null;
  name: string;
  price: string;
  isDefault: boolean;
  active: boolean;
}

function toRows(item: MenuItem): SizeRow[] {
  return item.sizes.map((size) => ({
    key: size.id,
    id: size.id,
    name: size.name,
    price: minorToRupees(size.priceMinor),
    isDefault: size.isDefault,
    active: size.active,
  }));
}

function SizesSection({ item }: { item: MenuItem }) {
  const queryClient = useQueryClient();
  const [rows, setRows] = useState<SizeRow[]>(() => toRows(item));
  const [confirm, setConfirm] = useState<{ label: string; from: number; to: number }[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setRows(toRows(item)), [item]);

  const priceChanges = rows
    .filter((row) => row.id !== null)
    .map((row) => {
      const original = item.sizes.find((size) => size.id === row.id)!;
      return { row, original, to: rupeesToMinor(row.price) };
    })
    .filter((entry) => entry.to !== null && entry.to !== entry.original.priceMinor);

  const save = useMutation({
    mutationFn: async () => {
      const defaulting = rows.filter(
        (row) =>
          row.id &&
          row.isDefault &&
          !item.sizes.find((size) => size.id === row.id)?.isDefault,
      );
      for (const row of defaulting) {
        const original = item.sizes.find((size) => size.id === row.id);
        // Only an active size can be the default, so a reactivated one is switched on with it.
        await api.patch(`/api/a/sizes/${row.id}`, {
          isDefault: true,
          ...(row.active && !original?.active ? { active: true } : {}),
        });
      }
      for (const [index, row] of rows.entries()) {
        if (!row.id) {
          await api.post(`/api/a/items/${item.id}/sizes`, {
            name: row.name.trim(),
            priceMinor: rupeesToMinor(row.price) ?? 0,
            isDefault: row.isDefault,
            sortOrder: index,
          });
          continue;
        }
        const original = item.sizes.find((size) => size.id === row.id);
        if (!original) continue;
        const patch: Record<string, unknown> = {};
        if (row.name.trim() !== original.name) patch.name = row.name.trim();
        if (rupeesToMinor(row.price) !== original.priceMinor) {
          patch.priceMinor = rupeesToMinor(row.price);
        }
        if (row.active !== original.active) patch.active = row.active;
        if (index !== original.sortOrder) patch.sortOrder = index;
        if (Object.keys(patch).length > 0) await api.patch(`/api/a/sizes/${row.id}`, patch);
      }
    },
    onSuccess: () => {
      setConfirm(null);
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['item', item.id] });
      void queryClient.invalidateQueries({ queryKey: ['items'] });
    },
  });

  const activeRows = rows.filter((row) => row.active);
  const invalid =
    activeRows.length === 0
      ? 'Keep at least one active size.'
      : activeRows.filter((row) => row.isDefault).length !== 1
        ? 'Choose exactly one default size.'
        : rows.some((row) => rupeesToMinor(row.price) === null)
          ? 'Every size needs a price.'
          : null;

  function attemptSave() {
    setError(null);
    if (invalid) {
      setError(invalid);
      return;
    }
    if (priceChanges.length > 0) {
      setConfirm(
        priceChanges.map(({ row, original, to }) => ({
          label: `${item.name} · ${row.name}`,
          from: original.priceMinor,
          to: to!,
        })),
      );
      return;
    }
    save.mutate();
  }

  return (
    <Section title="Sizes" description="Exactly one default size, at least one active.">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="max-sm:sr-only text-xs tracking-wide text-stone-600 uppercase">
            <tr>
              <th className="pb-2">Name</th>
              <th className="pb-2">Price (Rs.)</th>
              <th className="pb-2">Default</th>
              <th className="pb-2">Active</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.key} className="max-sm:grid max-sm:grid-cols-2 max-sm:gap-2 border-t border-stone-100">
                <td className="py-2 pr-2">
                  <span className="mb-2 block text-sm font-medium sm:hidden">Name</span>
                  <input
                    aria-label="Size name"
                    className="min-h-12 w-full rounded-md border border-stone-300 px-2 py-2 text-sm"
                    value={row.name}
                    onChange={(event) =>
                      setRows(
                        rows.map((entry, position) =>
                          position === index ? { ...entry, name: event.target.value } : entry,
                        ),
                      )
                    }
                  />
                </td>
                <td className="py-2 pr-2">
                  <span className="mb-2 block text-sm font-medium sm:hidden">Price (Rs.)</span>
                  <input
                    aria-label="Price in rupees"
                    inputMode="decimal"
                    className="min-h-12 w-full sm:w-24 rounded-md border border-stone-300 px-2 py-2 text-sm"
                    value={row.price}
                    onChange={(event) =>
                      setRows(
                        rows.map((entry, position) =>
                          position === index ? { ...entry, price: event.target.value } : entry,
                        ),
                      )
                    }
                  />
                </td>
                <td className="py-2 pr-2">
                  <span className="mb-2 block text-sm font-medium sm:hidden">Default</span>
                  <input
                    type="radio"
                    name="default-size"
                    aria-label={`Make ${row.name} the default size`}
                    checked={row.isDefault}
                    disabled={!row.active}
                    onChange={() =>
                      setRows(
                        rows.map((entry, position) => ({
                          ...entry,
                          isDefault: position === index,
                        })),
                      )
                    }
                  />
                </td>
                <td className="py-2">
                  <span className="mb-2 block text-sm font-medium sm:hidden">Active</span>
                  <input
                    type="checkbox"
                    aria-label={`${row.name} active`}
                    checked={row.active}
                    onChange={(event) =>
                      setRows(
                        rows.map((entry, position) =>
                          position === index ? { ...entry, active: event.target.checked } : entry,
                        ),
                      )
                    }
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {(error ?? (save.isError ? errorMessage(save.error) : null)) && (
        <div className="mt-4">
          <Alert>{error ?? (save.isError ? errorMessage(save.error) : '')}</Alert>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <Button
          variant="secondary"
          onClick={() =>
            setRows([
              ...rows,
              {
                key: `new-${Date.now()}`,
                id: null,
                name: 'Large',
                price: '',
                isDefault: rows.length === 0,
                active: true,
              },
            ])
          }
        >
          Add size
        </Button>
        <Button disabled={save.isPending} onClick={attemptSave}>
          Save sizes
        </Button>
      </div>

      <Dialog
        open={confirm !== null}
        title="Change prices?"
        onClose={() => setConfirm(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button disabled={save.isPending} onClick={() => save.mutate()}>
              Save all
            </Button>
          </>
        }
      >
        <ul className="space-y-2 text-sm text-stone-700">
          {(confirm ?? []).map((change) => (
            <li key={change.label}>
              {change.label}: {formatMoney(change.from)} → {formatMoney(change.to)}
            </li>
          ))}
        </ul>
      </Dialog>
    </Section>
  );
}

function GroupsSection({ item, groups }: { item: MenuItem; groups: OptionGroup[] }) {
  const queryClient = useQueryClient();
  const [ids, setIds] = useState<string[]>(() => item.optionGroups.map((group) => group.id));
  const [dragId, setDragId] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => setIds(item.optionGroups.map((group) => group.id)), [item]);

  const attached = ids
    .map((id) => groups.find((group) => group.id === id))
    .filter((group): group is OptionGroup => Boolean(group));
  const available = groups.filter((group) => !ids.includes(group.id));

  const save = useMutation({
    mutationFn: () => api.patch<MenuItem>(`/api/a/items/${item.id}`, { optionGroupIds: ids }),
    onSuccess: () => {
      setSaved(true);
      void queryClient.invalidateQueries({ queryKey: ['item', item.id] });
      void queryClient.invalidateQueries({ queryKey: ['items'] });
    },
  });

  function dropOn(targetId: string) {
    if (!dragId || dragId === targetId) return;
    const next = [...ids];
    const from = next.indexOf(dragId);
    const to = next.indexOf(targetId);
    if (from < 0 || to < 0) return;
    next.splice(to, 0, next.splice(from, 1)[0]!);
    setDragId(null);
    setIds(next);
  }

  return (
    <Section
      title="Option groups"
      description="Attaching a group makes it appear on this item."
      actions={saved && !save.isPending ? <span className="text-xs text-green-700">Saved</span> : null}
    >
      {attached.length === 0 ? (
        <EmptyState>No groups attached.</EmptyState>
      ) : (
        <ul className="space-y-2">
          {attached.map((group) => (
            <li
              key={group.id}
              draggable
              onDragStart={() => setDragId(group.id)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => dropOn(group.id)}
              className="flex items-center gap-2 rounded-md border border-stone-200 px-4 py-2 text-sm"
            >
              <span className="cursor-grab text-stone-400" aria-hidden>
                ⋮⋮
              </span>
              <span className="flex-1">
                {group.name}{' '}
                <span className="text-xs text-stone-600">
                  ({group.minSelect}–{group.maxSelect})
                </span>
              </span>
              <Button
                variant="ghost"
                className="px-2 py-2 text-xs"
                onClick={() => setIds(ids.filter((id) => id !== group.id))}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}

      {available.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {available.map((group) => (
            <Button
              key={group.id}
              variant="secondary"
              className="px-2 py-2 text-xs"
              onClick={() => setIds([...ids, group.id])}
            >
              + {group.name}
            </Button>
          ))}
        </div>
      )}

      {save.isError && <div className="mt-4"><Alert>{errorMessage(save.error)}</Alert></div>}

      <div className="mt-4 flex justify-end">
        <Button
          disabled={save.isPending}
          onClick={() => {
            setSaved(false);
            save.mutate();
          }}
        >
          Save option groups
        </Button>
      </div>
    </Section>
  );
}
