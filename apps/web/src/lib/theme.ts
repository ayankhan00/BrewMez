import { brandThemeSchema, type BrandTheme } from '@brewmez/shared';
import { useLayoutEffect } from 'react';

// Public login and scan screens have no brand ID yet. Use the last palette shown
// in this browser until the session supplies the authoritative brand setting.
const key = 'brewmez.lastPalette';

function applyTheme(theme: BrandTheme) {
  const root = document.documentElement;
  if (root.dataset.theme !== theme) {
    root.dataset.changingTheme = '';
    root.dataset.theme = theme;
    const color = getComputedStyle(root).getPropertyValue('--color-brand-900').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
    requestAnimationFrame(() => delete root.dataset.changingTheme);
  }
}

export function restorePalette() {
  try {
    const saved = brandThemeSchema.safeParse(localStorage.getItem(key));
    applyTheme(saved.success ? saved.data : 'forest');
  } catch {
    applyTheme('forest');
  }
}

export function useTheme(theme?: BrandTheme) {
  useLayoutEffect(() => {
    if (!theme) return;
    applyTheme(theme);
    try {
      localStorage.setItem(key, theme);
    } catch {
      // The active screen still uses the server theme when storage is blocked.
    }
  }, [theme]);
}
