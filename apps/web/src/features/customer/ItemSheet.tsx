import { MenuArt } from '../../components/MenuArt';
import type { CustomerItem, CustomerOptionGroup } from '@brewmez/shared';
import { formatMoney } from '@brewmez/shared';
import { useMemo, useState } from 'react';
import { Icon } from '../../components/icons';
import { Button } from '../../components/ui';
import type { CartLine } from './store';
import { useCart } from './store';

function ruleLabel(group: CustomerOptionGroup): string {
  const range =
    group.minSelect === group.maxSelect
      ? `Choose ${group.minSelect}`
      : `Choose ${group.minSelect}–${group.maxSelect}`;
  return group.minSelect > 0 ? `Required · ${range}` : `Choose up to ${group.maxSelect}`;
}

/**
 * C3 item sheet. The add button stays blocked until every attached group meets its minimum and
 * no group goes over its maximum (10.1).
 */
export function ItemSheet({
  item,
  orderingOpen,
  currency,
  editLine,
  onClose,
}: {
  item: CustomerItem;
  orderingOpen: boolean;
  currency: string;
  editLine?: CartLine;
  onClose: () => void;
}) {
  const addLine = useCart((state) => state.add);
  const updateLine = useCart((state) => state.update);
  const [sizeId, setSizeId] = useState(() => {
    if (editLine && item.sizes.some((size) => size.id === editLine.sizeId)) {
      return editLine.sizeId;
    }
    return item.sizes.find((size) => size.isDefault)?.id ?? item.sizes[0]?.id ?? '';
  });
  const [chosen, setChosen] = useState<Record<string, string[]>>(() => {
    const selected = new Set(editLine?.optionIds ?? []);
    const initial: Record<string, string[]> = {};
    for (const group of item.optionGroups) {
      const ids = group.options.filter((option) => selected.has(option.id)).map((o) => o.id);
      if (ids.length > 0) initial[group.id] = ids;
    }
    return initial;
  });
  const [note, setNote] = useState(editLine?.note ?? '');
  const [quantity, setQuantity] = useState(editLine?.quantity ?? 1);

  const size = item.sizes.find((entry) => entry.id === sizeId) ?? item.sizes[0];
  const chosenOptions = useMemo(
    () =>
      item.optionGroups.flatMap((group) =>
        (chosen[group.id] ?? []).flatMap((id) => {
          const option = group.options.find((entry) => entry.id === id);
          return option ? [{ group, option }] : [];
        }),
      ),
    [item.optionGroups, chosen],
  );

  const unitPriceMinor =
    (size?.priceMinor ?? 0) +
    chosenOptions.reduce((sum, entry) => sum + entry.option.priceDeltaMinor, 0);
  const totalMinor = unitPriceMinor * quantity;

  const brokenGroup = item.optionGroups.find((group) => {
    const count = (chosen[group.id] ?? []).length;
    return count < group.minSelect || count > group.maxSelect;
  });
  const soldOutOption = chosenOptions.find((entry) => !entry.option.available)?.option;
  const canAdd =
    item.available && orderingOpen && Boolean(size) && !brokenGroup && !soldOutOption;

  function toggle(group: CustomerOptionGroup, optionId: string) {
    setChosen((current) => {
      const picked = current[group.id] ?? [];
      if (group.maxSelect === 1) {
        return { ...current, [group.id]: picked[0] === optionId ? [] : [optionId] };
      }
      if (picked.includes(optionId)) {
        return { ...current, [group.id]: picked.filter((id) => id !== optionId) };
      }
      if (picked.length >= group.maxSelect) return current;
      return { ...current, [group.id]: [...picked, optionId] };
    });
  }

  return (
    <div
      className="fixed inset-0 z-40 flex animate-fade flex-col justify-end bg-stone-900/50"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={item.name}
        className="mx-auto max-h-[92dvh] w-full max-w-2xl animate-sheet overflow-y-auto rounded-t-3xl ambient amb-surface light-overlay px-4 pt-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <MenuArt name={item.name} imageUrl={item.imageUrl} size="size-24 shrink-0 rounded-2xl sm:size-32" />
          <h2 className="min-w-0 flex-1 self-center break-words font-display text-2xl font-semibold text-brand-900">{item.name}</h2>
          <button
            type="button"
            aria-label="Close"
            className="-mt-2 flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-stone-100 text-stone-700 hover:bg-stone-200"
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </div>

        {item.description && <p className="mt-2 text-base text-stone-600">{item.description}</p>}

        {!item.available && (
          <p className="mt-4 rounded-md bg-stone-100 px-4 py-2 text-sm text-stone-600">
            Sold out right now. Please choose something else.
          </p>
        )}
        {item.available && !orderingOpen && (
          <p className="mt-4 rounded-md bg-amber-50 px-4 py-2 text-sm text-amber-800">
            Ordering is paused right now, please ask staff.
          </p>
        )}

        {item.sizes.length > 1 && (
          <section className="mt-6">
            <h3 className="text-base font-semibold text-stone-900">Size</h3>
            <div className="mt-2 space-y-2">
              {item.sizes.map((entry) => (
                <label
                  key={entry.id}
                  className="flex min-h-12 cursor-pointer items-center justify-between rounded-xl border border-stone-200 px-4 py-2 text-base transition has-checked:border-brand-600 has-checked:bg-brand-50"
                >
                  <span className="flex items-center gap-2">
                    <input
                      className="h-5 w-5 shrink-0"
                      type="radio"
                      name="item-size"
                      checked={entry.id === size?.id}
                      onChange={() => setSizeId(entry.id)}
                    />
                    {entry.name}
                  </span>
                  <span className="text-stone-700 tabular-nums">{formatMoney(entry.priceMinor, currency)}</span>
                </label>
              ))}
            </div>
          </section>
        )}

        {item.optionGroups.map((group) => (
          <section key={group.id} className="mt-6">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-base font-semibold text-stone-900">{group.name}</h3>
              <span className="rounded-full bg-stone-100 px-2 py-2 text-xs font-medium text-stone-600">{ruleLabel(group)}</span>
            </div>
            <div className="mt-2 space-y-2">
              {group.options.map((option) => {
                const picked = (chosen[group.id] ?? []).includes(option.id);
                // A single choice switches to the new option, so only longer lists fill up.
                const atMax =
                  group.maxSelect > 1 && (chosen[group.id] ?? []).length >= group.maxSelect;
                // A picked option stays clickable, or one that just sold out could not be removed.
                const disabled = !picked && (!option.available || atMax);
                return (
                  <label
                    key={option.id}
                    className={`flex min-h-12 items-center justify-between rounded-xl border px-4 py-2 text-base transition has-checked:border-brand-600 has-checked:bg-brand-50 ${
                      disabled ? 'border-stone-100 text-stone-400' : 'cursor-pointer border-stone-200 text-stone-800'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <input
                        className="h-5 w-5 shrink-0"
                        // A radio cannot be cleared, so it is only used when one choice is required.
                        type={group.maxSelect === 1 && group.minSelect === 1 ? 'radio' : 'checkbox'}
                        name={`option-${group.id}`}
                        checked={picked}
                        disabled={disabled}
                        onChange={() => toggle(group, option.id)}
                      />
                      {option.name}
                      {!option.available && <span className="text-xs">Sold out</span>}
                    </span>
                    {option.priceDeltaMinor > 0 && (
                      <span>+{formatMoney(option.priceDeltaMinor, currency)}</span>
                    )}
                  </label>
                );
              })}
            </div>
          </section>
        ))}

        <section className="mt-6">
          <label className="text-base font-semibold text-stone-900" htmlFor="line-note">
            Note
          </label>
          <input
            id="line-note"
            className="ambient amb-surface light-well mt-2 min-h-12 w-full rounded-xl px-4 text-base"
            maxLength={200}
            placeholder="Less sugar, extra hot…"
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </section>

        {brokenGroup && (
          <p className="mt-4 text-sm font-medium text-amber-800">
            {brokenGroup.name}: {ruleLabel(brokenGroup)}.
          </p>
        )}

        {soldOutOption && (
          <p className="mt-4 text-sm font-medium text-amber-800">
            {soldOutOption.name} just sold out. Please choose something else.
          </p>
        )}

        <div className="sticky bottom-0 -mx-4 mt-6 grid items-center gap-2 border-t border-stone-200 ambient glass-surface px-4 pt-2 sm:grid-cols-[auto_1fr] sm:gap-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between">
            <span className="text-base font-semibold text-stone-900 sm:sr-only">Quantity</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Fewer"
                className="flex h-12 w-12 items-center justify-center rounded-full border border-stone-300 text-stone-800 transition hover:bg-stone-100 disabled:opacity-40"
                disabled={quantity <= 1}
                onClick={() => setQuantity((value) => Math.max(1, value - 1))}
              >
                <Icon name="minus" />
              </button>
              <span aria-live="polite" className="w-6 text-center text-lg font-semibold tabular-nums">{quantity}</span>
              <button
                type="button"
                aria-label="More"
                className="flex h-12 w-12 items-center justify-center rounded-full border border-stone-300 text-stone-800 transition hover:bg-stone-100 disabled:opacity-40"
                disabled={quantity >= 20}
                onClick={() => setQuantity((value) => Math.min(20, value + 1))}
              >
                <Icon name="plus" />
              </button>
            </div>
          </div>
          <Button
            className="min-h-14 w-full rounded-xl text-base!"
            disabled={!canAdd}
            onClick={() => {
              if (!size) return;
              const line = {
                itemId: item.id,
                sizeId: size.id,
                quantity,
                optionIds: chosenOptions.map((entry) => entry.option.id),
                note: note.trim(),
                itemName: item.name,
                sizeName: size.name,
                optionNames: chosenOptions.map((entry) => entry.option.name),
                unitPriceMinor,
              };
              if (editLine) updateLine(editLine.key, line);
              else addLine(line);
              onClose();
            }}
          >
            {item.available
              ? `${editLine ? 'Update cart' : 'Add to cart'}, ${formatMoney(totalMinor, currency)}`
              : 'Sold out'}
          </Button>
        </div>
      </div>
    </div>
  );
}
