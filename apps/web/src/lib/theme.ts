import type { BrandTheme } from '@brewmez/shared';
import { useLayoutEffect } from 'react';

export function useTheme(theme?: BrandTheme) {
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme ?? 'forest';
    const color = document.querySelector('meta[name="theme-color"]');
    color?.setAttribute('content', getComputedStyle(root).getPropertyValue('--color-brand-900').trim());
    return () => {
      delete root.dataset.theme;
      color?.setAttribute('content', '#0d342b');
    };
  }, [theme]);
}
