import { useEffect } from 'react';

/** overflow-x:hidden on body/#root prevents position:sticky from tracking the document scroller. */
export default function useEditorialStickyRoot() {
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const root = document.getElementById('root');
    html.classList.add('cc-editorial-sticky-root');
    body.classList.add('cc-editorial-sticky-root');
    root?.classList.add('cc-editorial-sticky-root');
    return () => {
      html.classList.remove('cc-editorial-sticky-root');
      body.classList.remove('cc-editorial-sticky-root');
      root?.classList.remove('cc-editorial-sticky-root');
    };
  }, []);
}
