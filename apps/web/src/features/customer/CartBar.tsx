import { formatMoney } from '@brewmez/shared';
import { Link } from 'react-router-dom';
import type { CartLine } from './store';
import { Icon } from '../../components/icons';
import { cartCount, cartTotal } from './store';

/** Section 10.1: sticky bottom bar with the cart total and the C4 entry point. */
export function CartBar({ lines, currency }: { lines: CartLine[]; currency: string }) {
  if (lines.length === 0) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <Link
        to="/cart"
        className="pointer-events-auto mx-auto flex min-h-14 max-w-2xl animate-sheet items-center gap-2 rounded-2xl ambient glass-surface glass-forest px-4 text-white transition hover:bg-brand-800"
      >
        <Icon name="cup" className="h-6 w-6" />
        <span className="text-sm text-brand-100">
          {cartCount(lines)} {cartCount(lines) === 1 ? 'item' : 'items'}
        </span>
        <span className="font-semibold">View cart</span>
        <span className="ml-auto text-base font-semibold tabular-nums">
          {formatMoney(cartTotal(lines), currency)}
        </span>
      </Link>
    </div>
  );
}
