import type { CustomerItem, CustomerOptionGroup } from '@brewmez/shared';
import { formatMoney } from '@brewmez/shared';
import { useMemo, useState } from 'react';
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
      className="fixed inset-0 z-40 flex flex-col justify-end bg-slate-900/40"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={item.name}
        className="max-h-[92vh] overflow-y-auto rounded-t-2xl bg-white p-4 pb-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900">{item.name}</h2>
          <button
            type="button"
            aria-label="Close"
            className="rounded-full px-3 py-1 text-slate-500 hover:bg-slate-100"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        {item.description && <p className="mt-1 text-sm text-slate-600">{item.description}</p>}

        {!item.available && (
          <p className="mt-3 rounded-md bg-slate-100 px-3 py-2 text-sm text-slate-600">
            Sold out right now. Please choose something else.
          </p>
        )}
        {item.available && !orderingOpen && (
          <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Ordering is paused right now, please ask staff.
          </p>
        )}

        {item.sizes.length > 1 && (
          <section className="mt-4">
            <h3 className="text-sm font-semibold text-slate-900">Size</h3>
            <div className="mt-2 space-y-1">
              {item.sizes.map((entry) => (
                <label
                  key={entry.id}
                  className="flex cursor-pointer items-center justify-between rounded-md border border-slate-200 px-3 py-2 text-sm"
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="item-size"
                      checked={entry.id === size?.id}
                      onChange={() => setSizeId(entry.id)}
                    />
                    {entry.name}
                  </span>
                  <span className="text-slate-700">{formatMoney(entry.priceMinor, currency)}</span>
                </label>
              ))}
            </div>
          </section>
        )}

        {item.optionGroups.map((group) => (
          <section key={group.id} className="mt-4">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">{group.name}</h3>
              <span className="text-xs text-slate-500">{ruleLabel(group)}</span>
            </div>
            <div className="mt-2 space-y-1">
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
                    className={`flex items-center justify-between rounded-md border px-3 py-2 text-sm ${
                      disabled ? 'border-slate-100 text-slate-400' : 'border-slate-200 text-slate-800'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <input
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

        <section className="mt-4">
          <label className="text-sm font-semibold text-slate-900" htmlFor="line-note">
            Note
          </label>
          <input
            id="line-note"
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            maxLength={200}
            placeholder="Less sugar, extra hot…"
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </section>

        <div className="mt-4 flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-900">Quantity</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Fewer"
              className="h-9 w-9 rounded-full border border-slate-300 text-lg"
              disabled={quantity <= 1}
              onClick={() => setQuantity((value) => Math.max(1, value - 1))}
            >
              −
            </button>
            <span className="w-6 text-center text-sm">{quantity}</span>
            <button
              type="button"
              aria-label="More"
              className="h-9 w-9 rounded-full border border-slate-300 text-lg"
              disabled={quantity >= 20}
              onClick={() => setQuantity((value) => Math.min(20, value + 1))}
            >
              +
            </button>
          </div>
        </div>

        {brokenGroup && (
          <p className="mt-3 text-xs text-amber-700">
            {brokenGroup.name}: {ruleLabel(brokenGroup)}.
          </p>
        )}

        {soldOutOption && (
          <p className="mt-3 text-xs text-amber-700">
            {soldOutOption.name} just sold out. Please choose something else.
          </p>
        )}

        <Button
          className="mt-4 w-full py-3"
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
  );
}
