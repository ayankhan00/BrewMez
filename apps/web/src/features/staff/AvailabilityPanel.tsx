import { ProductImage } from '../../components/ProductImage';
import type { ItemAvailability, OptionAvailability } from '@brewmez/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert, Dialog, Loading, Toggle } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useStaffEvents } from '../../lib/events';
import { useOnline } from '../../lib/online';

interface Availability {
  items: ItemAvailability[];
  options: OptionAvailability[];
}

/** S5 (10.2): the sold-out switches, as the station drawer and the /staff/availability screen. */
export function AvailabilityPanel() {
  const online = useOnline();
  const queryClient = useQueryClient();
  const { unstable } = useStaffEvents();
  const [q, setQ] = useState('');
  const [soldOutOnly, setSoldOutOnly] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);

  const availability = useQuery({
    queryKey: ['availability', q],
    queryFn: () => api.get<Availability>(`/api/s/availability?q=${encodeURIComponent(q)}`),
    refetchInterval: unstable ? 10_000 : false,
  });

  const toggle = useMutation({
    mutationFn: (input: { kind: 'items' | 'options'; id: string; available: boolean }) =>
      api.post(`/api/s/${input.kind}/${input.id}/availability`, { available: input.available }),
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['availability'] });
    },
    onError: (error) => setActionError(error),
  });

  const byCategory = new Map<string, ItemAvailability[]>();
  for (const item of availability.data?.items ?? []) {
    if (soldOutOnly && item.available) continue;
    const list = byCategory.get(item.categoryName);
    if (list) list.push(item);
    else byCategory.set(item.categoryName, [item]);
  }
  const byGroup = new Map<string, OptionAvailability[]>();
  for (const option of availability.data?.options ?? []) {
    if (soldOutOnly && option.available) continue;
    const list = byGroup.get(option.groupName);
    if (list) list.push(option);
    else byGroup.set(option.groupName, [option]);
  }

  return (
    <div className="space-y-4">
      {!online && <Alert tone="warning">You are offline. Switching is disabled.</Alert>}
      {Boolean(actionError) && <Alert tone="error">{errorMessage(actionError)}</Alert>}
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={q}
          onChange={(event) => setQ(event.target.value)}
          aria-label="Search items and options"
          placeholder="Search items and options"
          className="min-h-12 min-w-0 flex-1 basis-56 rounded-xl border border-stone-300 bg-white px-4"
        />
        <button type="button" aria-pressed={soldOutOnly} onClick={() => setSoldOutOnly(value => !value)}
          className="min-h-12 rounded-xl border border-stone-300 bg-white px-4 text-sm font-semibold aria-pressed:bg-brand-800 aria-pressed:text-white">
          Sold out only
        </button>
      </div>

      {availability.isPending && <Loading label="Loading the menu" />}
      {availability.isError && <Alert tone="error">{errorMessage(availability.error)}</Alert>}

      {[...byCategory].map(([category, items]) => (
        <section key={category} className="rounded-2xl border border-stone-200 bg-white p-4 ambient">
          <h3 className="font-display text-xl font-semibold text-stone-900">{category}</h3>
          <ul className="mt-2 divide-y divide-stone-100">
            {items.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                <ProductImage name={item.name} />
                <span className="min-w-0 flex-1 text-sm font-semibold break-words text-stone-800">
                  {item.name}
                  {!item.active && <span className="ml-2 text-xs text-stone-600">Retired</span>}
                </span>
                <Toggle
                  checked={item.available}
                  disabled={!online || toggle.isPending}
                  label={item.available ? 'Available' : 'Sold out'}
                  onChange={(available) => toggle.mutate({ kind: 'items', id: item.id, available })}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}

      {[...byGroup].map(([group, options]) => (
        <section key={group} className="rounded-2xl border border-stone-200 bg-white p-4 ambient">
          <h3 className="text-sm font-semibold text-stone-900">{group}</h3>
          <ul className="mt-2 divide-y divide-stone-100">
            {options.map((option) => (
              <li key={option.id} className="flex items-center justify-between gap-2 py-2">
                <span className="text-sm text-stone-800">
                  {option.name}
                  {!option.active && <span className="ml-2 text-xs text-stone-600">Retired</span>}
                </span>
                <Toggle
                  checked={option.available}
                  disabled={!online || toggle.isPending}
                  label={option.available ? 'Available' : 'Sold out'}
                  onChange={(available) =>
                    toggle.mutate({ kind: 'options', id: option.id, available })
                  }
                />
              </li>
            ))}
          </ul>
        </section>
      ))}

      {(byCategory.size === 0 && byGroup.size === 0 && availability.isSuccess) && (
        <p className="text-sm text-stone-600">{soldOutOnly && !q ? 'No items or options are sold out.' : 'Nothing matches that search.'}</p>
      )}
    </div>
  );
}

export function AvailabilityDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} title="Sold out" onClose={onClose}>
      <div className="max-h-[65vh] overflow-y-auto pr-2">
        <AvailabilityPanel />
      </div>
    </Dialog>
  );
}

export function AvailabilityPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="page-title">Sold out</h1>
      <p className="text-sm text-stone-600">
        Switch an item or option off and it shows as Sold out on customer menus right away.
      </p>
      <AvailabilityPanel />
    </div>
  );
}
