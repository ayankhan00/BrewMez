import type { CustomerMenu } from '@brewmez/shared';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface CartLine {
  key: string;
  itemId: string;
  sizeId: string;
  quantity: number;
  optionIds: string[];
  note: string;
  itemName: string;
  sizeName: string;
  optionNames: string[];
  unitPriceMinor: number;
}

interface CartState {
  tableToken: string | null;
  lines: CartLine[];
  /** Idempotency key of the send in progress; it survives a reload, so a lost reply is safe. */
  orderKey: string | null;
  /** The menu changed a price after the line was added; the cart says so until it is sent. */
  priceChanged: boolean;
  setTable: (token: string) => void;
  /** Staff orders: moves the draft to another table and keeps its lines. */
  setStaffTable: (tableId: string) => void;
  takeOrderKey: () => string;
  dropOrderKey: () => void;
  syncWithMenu: (menu: CustomerMenu) => void;
  add: (line: Omit<CartLine, 'key'>) => void;
  setQuantity: (key: string, quantity: number) => void;
  update: (key: string, line: Omit<CartLine, 'key'>) => void;
  remove: (key: string) => void;
  clear: () => void;
}

/** Marks a cart that belongs to the staff New order screen, followed by the table id. */
export const STAFF_CART = 'staff:';

/** The server charges today's price, so a cart line must show it too. */
function withLivePrice(line: CartLine, menu: CustomerMenu): CartLine {
  const item = menu.categories
    .flatMap((category) => category.items)
    .find((entry) => entry.id === line.itemId);
  const size = item?.sizes.find((entry) => entry.id === line.sizeId);
  if (!item || !size) return line;

  const options = item.optionGroups.flatMap((group) => group.options);
  const chosen = line.optionIds.map((id) => options.find((option) => option.id === id));
  if (chosen.some((option) => !option)) return line;

  const unitPriceMinor =
    size.priceMinor + chosen.reduce((sum, option) => sum + option!.priceDeltaMinor, 0);
  return unitPriceMinor === line.unitPriceMinor ? line : { ...line, unitPriceMinor };
}

/** Section 10.1: the cart persists per table QR token; scanning another table starts empty. */
export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      tableToken: null,
      lines: [],
      orderKey: null,
      priceChanged: false,
      setTable: (token) =>
        set((state) =>
          state.tableToken === token ? state : { tableToken: token, lines: [], orderKey: null, priceChanged: false },
        ),
      setStaffTable: (tableId) =>
        set((state) => ({
          tableToken: `${STAFF_CART}${tableId}`,
          lines: state.tableToken?.startsWith(STAFF_CART) ? state.lines : [],
          orderKey: state.tableToken?.startsWith(STAFF_CART) ? state.orderKey : null,
        })),
      takeOrderKey: () => {
        const key = get().orderKey ?? crypto.randomUUID();
        set({ orderKey: key });
        return key;
      },
      dropOrderKey: () => set({ orderKey: null }),
      syncWithMenu: (menu) =>
        set((state) => {
          const lines = state.lines.map((line) => withLivePrice(line, menu));
          return lines.some((line, index) => line !== state.lines[index])
            ? { lines, priceChanged: true }
            : state;
        }),
      add: (line) =>
        set((state) => ({
          lines: [...state.lines, { ...line, key: crypto.randomUUID() }],
        })),
      setQuantity: (key, quantity) =>
        set((state) => ({
          lines: state.lines.map((line) =>
            line.key === key ? { ...line, quantity } : line,
          ),
        })),
      update: (key, line) =>
        set((state) => ({
          lines: state.lines.map((entry) => (entry.key === key ? { ...line, key } : entry)),
        })),
      remove: (key) =>
        set((state) => ({ lines: state.lines.filter((line) => line.key !== key) })),
      clear: () => set({ lines: [], orderKey: null, priceChanged: false }),
    }),
    { name: 'brewmez.cart' },
  ),
);

export function cartTotal(lines: CartLine[]): number {
  return lines.reduce((sum, line) => sum + line.unitPriceMinor * line.quantity, 0);
}

export function cartCount(lines: CartLine[]): number {
  return lines.reduce((sum, line) => sum + line.quantity, 0);
}
