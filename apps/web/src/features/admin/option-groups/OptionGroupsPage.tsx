import { ProductImage } from '../../../components/ProductImage';
import type { MenuItem, MenuOption, OptionGroup } from '@brewmez/shared';
import { formatMoney } from '@brewmez/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Alert,
  Button,
  EmptyState,
  ErrorState,
  Input,
  Loading,
  Section,
  Toggle,
} from '../../../components/ui';
import { api, errorMessage, fieldErrors } from '../../../lib/api';
import { minorToRupees, rupeesToMinor } from '../../../lib/money';

/** A blank extra means free; anything else must be a valid price. */
function extraToMinor(value: string): number | null {
  return value.trim() === '' ? 0 : rupeesToMinor(value);
}

export function OptionGroupsPage() {
  const queryClient = useQueryClient();
  const groups = useQuery({
    queryKey: ['option-groups'],
    queryFn: () => api.get<OptionGroup[]>('/api/a/option-groups'),
  });
  const items = useQuery({
    queryKey: ['items'],
    queryFn: () => api.get<MenuItem[]>('/api/a/items'),
  });

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newGroup, setNewGroup] = useState({ name: '', minSelect: '0', maxSelect: '1' });

  const createGroup = useMutation({
    mutationFn: () =>
      api.post<OptionGroup>('/api/a/option-groups', {
        name: newGroup.name.trim(),
        minSelect: Number(newGroup.minSelect),
        maxSelect: Number(newGroup.maxSelect),
      }),
    onSuccess: (group) => {
      setNewGroup({ name: '', minSelect: '0', maxSelect: '1' });
      setSelectedId(group.id);
      void queryClient.invalidateQueries({ queryKey: ['option-groups'] });
    },
  });

  if (groups.isPending || items.isPending) return <Loading />;
  if (groups.isError) return <ErrorState error={groups.error} onRetry={() => groups.refetch()} />;
  if (items.isError) return <ErrorState error={items.error} onRetry={() => items.refetch()} />;

  const selected = groups.data.find((group) => group.id === selectedId) ?? groups.data[0] ?? null;
  const usedBy = (groupId: string) =>
    items.data.filter((item) => item.optionGroups.some((group) => group.id === groupId));

  return (
    <div className="space-y-4">
      <h1 className="page-title">Option groups</h1>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <Section title="Groups">
          <ul className="space-y-2">
            {groups.data.map((group) => (
              <li key={group.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(group.id)}
                  className={`w-full rounded-md px-2 py-2 text-left text-sm ${
                    group.id === selected?.id ? 'bg-brand-700 text-white' : 'hover:bg-stone-100'
                  }`}
                >
                  {group.name}
                  <span className={`ml-2 text-xs ${group.id === selected?.id ? 'text-stone-300' : 'text-stone-600'}`}>
                    {group.minSelect}–{group.maxSelect}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {groups.data.length === 0 && <EmptyState>No groups yet.</EmptyState>}

          <form
            className="mt-4 space-y-2 border-t border-stone-200 pt-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (newGroup.name.trim()) createGroup.mutate();
            }}
          >
            <Input
              label="New group"
              value={newGroup.name}
              onChange={(event) => setNewGroup({ ...newGroup, name: event.target.value })}
              error={fieldErrors(createGroup.error).name?.[0]}
            />
            <div className="grid grid-cols-2 gap-2">
              <Input
                label="Min select"
                type="number"
                min={0}
                value={newGroup.minSelect}
                onChange={(event) => setNewGroup({ ...newGroup, minSelect: event.target.value })}
              />
              <Input
                label="Max select"
                type="number"
                min={1}
                value={newGroup.maxSelect}
                onChange={(event) => setNewGroup({ ...newGroup, maxSelect: event.target.value })}
              />
            </div>
            {createGroup.isError && <Alert>{errorMessage(createGroup.error)}</Alert>}
            <Button type="submit" className="w-full" disabled={createGroup.isPending}>
              Add group
            </Button>
          </form>
        </Section>

        {selected ? (
          <GroupEditor key={selected.id} group={selected} usedBy={usedBy(selected.id)} />
        ) : (
          <Section title="Editor">
            <EmptyState>Pick or add a group.</EmptyState>
          </Section>
        )}
      </div>
    </div>
  );
}

function GroupEditor({ group, usedBy }: { group: OptionGroup; usedBy: MenuItem[] }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    name: group.name,
    minSelect: String(group.minSelect),
    maxSelect: String(group.maxSelect),
  });
  const [saved, setSaved] = useState(false);
  const [newOption, setNewOption] = useState({ name: '', delta: '' });

  const invalidate = () =>
    void queryClient.invalidateQueries({ queryKey: ['option-groups'] });

  const saveGroup = useMutation({
    mutationFn: () =>
      api.patch<OptionGroup>(`/api/a/option-groups/${group.id}`, {
        name: form.name.trim(),
        minSelect: Number(form.minSelect),
        maxSelect: Number(form.maxSelect),
      }),
    onSuccess: () => {
      setSaved(true);
      invalidate();
    },
  });

  const addOption = useMutation({
    mutationFn: () =>
      api.post<MenuOption>(`/api/a/option-groups/${group.id}/options`, {
        name: newOption.name.trim(),
        // Sending is blocked until this is a valid price.
        priceDeltaMinor: extraToMinor(newOption.delta)!,
      }),
    onSuccess: () => {
      setNewOption({ name: '', delta: '' });
      invalidate();
    },
  });

  const minMaxError =
    Number(form.minSelect) > Number(form.maxSelect) ? 'Min cannot exceed max.' : null;

  return (
    <Section
      title={group.name}
      description="Deactivating an option hides it everywhere."
      actions={saved && !saveGroup.isPending ? <span className="text-xs text-green-700">Saved</span> : null}
    >
      <div className="grid gap-2 md:grid-cols-3">
        <Input
          label="Name"
          value={form.name}
          onChange={(event) => setForm({ ...form, name: event.target.value })}
          error={fieldErrors(saveGroup.error).name?.[0]}
        />
        <Input
          label="Min select"
          type="number"
          min={0}
          value={form.minSelect}
          onChange={(event) => setForm({ ...form, minSelect: event.target.value })}
        />
        <Input
          label="Max select"
          type="number"
          min={1}
          value={form.maxSelect}
          onChange={(event) => setForm({ ...form, maxSelect: event.target.value })}
          error={minMaxError ?? undefined}
        />
      </div>

      <details className="mt-4 rounded-xl bg-stone-50 p-4">
        <summary className="text-sm font-semibold text-brand-800">Linked items ({usedBy.length})</summary>
        {usedBy.length === 0 ? <p className="mt-2 text-sm text-stone-600">No linked items yet.</p> : (
          <ul className="mt-4 grid max-h-72 gap-2 overflow-y-auto sm:grid-cols-2">
            {usedBy.map(item => (
              <li key={item.id}>
                <Link to={`/admin/menu/items/${item.id}`} className="flex items-center gap-2 rounded-xl p-2 text-sm font-medium hover:bg-brand-100">
                  <ProductImage name={item.name} imageUrl={item.imageUrl} />
                  {item.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </details>

      {saveGroup.isError && <div className="mt-4"><Alert>{errorMessage(saveGroup.error)}</Alert></div>}

      <div className="mt-4 flex justify-end">
        <Button
          disabled={saveGroup.isPending || Boolean(minMaxError) || !form.name.trim()}
          onClick={() => {
            setSaved(false);
            saveGroup.mutate();
          }}
        >
          Save group
        </Button>
      </div>

      <h3 className="mt-6 text-sm font-semibold text-stone-900">Options</h3>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs tracking-wide text-stone-600 uppercase">
            <tr>
              <th className="pb-2">Name</th>
              <th className="pb-2">Extra (Rs.)</th>
              <th className="pb-2">Active</th>
              <th className="pb-2" />
            </tr>
          </thead>
          <tbody>
            {group.options.map((option) => (
              <OptionRow key={option.id} option={option} />
            ))}
          </tbody>
        </table>
      </div>

      <form
        className="mt-4 grid gap-2 border-t border-stone-200 pt-4 md:grid-cols-[1fr_140px_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          if (newOption.name.trim() && extraToMinor(newOption.delta) !== null) addOption.mutate();
        }}
      >
        <Input
          label="New option"
          value={newOption.name}
          onChange={(event) => setNewOption({ ...newOption, name: event.target.value })}
        />
        <Input
          label="Extra (Rs.)"
          inputMode="decimal"
          value={newOption.delta}
          onChange={(event) => setNewOption({ ...newOption, delta: event.target.value })}
          error={extraToMinor(newOption.delta) === null ? 'Enter a price' : undefined}
        />
        <div className="flex items-end">
          <Button type="submit" className="w-full" disabled={addOption.isPending}>
            Add option
          </Button>
        </div>
      </form>
      {addOption.isError && <div className="mt-2"><Alert>{errorMessage(addOption.error)}</Alert></div>}
    </Section>
  );
}

function OptionRow({ option }: { option: MenuOption }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    name: option.name,
    delta: minorToRupees(option.priceDeltaMinor),
    active: option.active,
  });
  const [saved, setSaved] = useState(false);

  const save = useMutation({
    mutationFn: () =>
      api.patch<MenuOption>(`/api/a/options/${option.id}`, {
        name: form.name.trim(),
        priceDeltaMinor: extraToMinor(form.delta)!,
        active: form.active,
      }),
    onSuccess: () => {
      setSaved(true);
      void queryClient.invalidateQueries({ queryKey: ['option-groups'] });
    },
  });

  return (
    <tr className="border-t border-stone-100">
      <td className="py-2 pr-2">
        <input
          aria-label="Option name"
          className="w-full rounded-md border border-stone-300 px-2 py-2 text-sm"
          value={form.name}
          onChange={(event) => setForm({ ...form, name: event.target.value })}
        />
      </td>
      <td className="py-2 pr-2">
        <input
          aria-label="Extra price in rupees"
          inputMode="decimal"
          className="w-24 rounded-md border border-stone-300 px-2 py-2 text-sm"
          value={form.delta}
          onChange={(event) => setForm({ ...form, delta: event.target.value })}
        />
      </td>
      <td className="py-2 pr-2">
        <Toggle
          checked={form.active}
          label=""
          onChange={(active) => setForm({ ...form, active })}
        />
      </td>
      <td className="py-2 text-right">
        {saved && !save.isPending ? (
          <span className="mr-2 text-xs text-green-700">Saved</span>
        ) : (
          <span className="mr-2 text-xs text-stone-600">{formatMoney(option.priceDeltaMinor)}</span>
        )}
        <Button
          variant="secondary"
          className="px-2 py-2 text-xs"
          disabled={save.isPending || !form.name.trim() || extraToMinor(form.delta) === null}
          onClick={() => {
            setSaved(false);
            save.mutate();
          }}
        >
          Save
        </Button>
        {extraToMinor(form.delta) === null && (
          <p className="mt-2 text-xs text-red-600">Enter a price</p>
        )}
        {save.isError && <p className="mt-2 text-xs text-red-600">{errorMessage(save.error)}</p>}
      </td>
    </tr>
  );
}
