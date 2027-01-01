import { useEffect } from 'react';

/** Keep sticky editorial photography aligned to the live primary + secondary nav heights. */
export default function useEditorialStickyOffset() {
  useEffect(() => {
    const update = () => {
      const header = document.querySelector('.cc-brand-header');
      const nav = document.querySelector('.cc-editorial-nav');
      const top = (header?.getBoundingClientRect().height ?? 64) + (nav?.getBoundingClientRect().height ?? 0);
      document.documentElement.style.setProperty('--cc-editorial-sticky-top', `${Math.round(top)}px`);
    };

    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, { passive: true });
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update);
    };
  }, []);
}
