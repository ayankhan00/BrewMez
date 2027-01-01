import type { ReactNode } from 'react';

const PATHS = {
  kitchen: <path d="M3 17a9 9 0 0 1 18 0H3zm-1 3h20M12 8V5m-2 0h4" />,
  grid: <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" />,
  list: <path d="M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13" />,
  cup: (
    <>
      <path d="M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" />
      <path d="M16 10h1.5a2.75 2.75 0 0 1 0 5.5H16M8 3v2.5M12 3v2.5" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6 6 18" />,
  back: <path d="m14.5 5-7 7 7 7" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  receipt: <path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9.5 8h5M9.5 12h5" />,
  sound: <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />,
  mute: <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5" />,
  logout: <path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9" />,
  chart: <path d="M4 20h16M7 16v-5M12 16V6M17 16v-8" />,
  menu: <path d="M4 5.5c3-1 5.500-.5 8 1 2.500-1.500 5-2 8-1V19c-3-1-5.500-.5-8 1-2.500-1.500-5-2-8-1zM12 6.500V20" />,
  options: <path d="M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4" />,
  table: <path d="M3 8h18M5 8v11M19 8v11M8 8v5h8V8" />,
  staff: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.500 20a6.500 6.500 0 0 1 13 0M16 4.800a3.500 3.500 0 0 1 0 6.400M18 14.500a6.500 6.500 0 0 1 3.500 5.500" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M5.600 18.400l2.100-2.100M16.300 7.700l2.100-2.100" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

/** Decorative line icons; the button or link around one carries the accessible name. */
export function Icon({ name, className = 'h-5 w-5' }: { name: IconName; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
    >
      {PATHS[name]}
    </svg>
  );
}

export function BrandMark({ className = '' }: { className?: string }) {
  return (
    <span
      className={`flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-700 text-brand-50 ${className}`}
    >
      <Icon name="cup" className="h-8 w-8" />
    </span>
  );
}
