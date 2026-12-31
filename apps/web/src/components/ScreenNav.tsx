import { useLayoutEffect, useRef, type ComponentPropsWithoutRef } from 'react';
import { useLocation } from 'react-router-dom';

export function ScreenNav(props: ComponentPropsWithoutRef<'nav'>) {
  const ref = useRef<HTMLElement>(null);
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    const nav = ref.current;
    const active = nav?.querySelector('[aria-current="page"]');
    if (!nav || !active) return;
    const observer = new ResizeObserver(() => {
      const tab = active.getBoundingClientRect();
      const row = nav.getBoundingClientRect();
      if (tab.left < row.left || tab.right > row.right) {
        nav.scrollLeft += tab.left - row.left - (row.width - tab.width) / 2;
      }
    });
    observer.observe(nav);
    return () => observer.disconnect();
  }, [pathname]);

  return <nav ref={ref} {...props} />;
}
