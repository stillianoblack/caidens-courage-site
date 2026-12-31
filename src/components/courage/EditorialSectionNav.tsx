import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

export type EditorialSectionNavItem = {
  id: string;
  label: string;
};

type EditorialSectionNavProps = {
  items: EditorialSectionNavItem[];
  ariaLabel: string;
  aliases?: Record<string, string>;
};

function headerOffset() {
  const header = document.querySelector('.cc-brand-header');
  return header ? header.getBoundingClientRect().height : 64;
}

export default function EditorialSectionNav({ items, ariaLabel, aliases = {} }: EditorialSectionNavProps) {
  const navRef = useRef<HTMLElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const { hash } = useLocation();
  const [activeId, setActiveId] = useState(items[0]?.id ?? '');
  const [stuck, setStuck] = useState(false);
  const [navHeight, setNavHeight] = useState(0);

  const resolveId = (value: string) => aliases[value] ?? value;

  const scrollToId = (id: string) => {
    const target = document.getElementById(id);
    if (!target) return;
    const navHeight = navRef.current?.getBoundingClientRect().height ?? 0;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const top = target.getBoundingClientRect().top + window.scrollY - headerOffset() - navHeight;
    window.scrollTo({ top, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  };

  useEffect(() => {
    const updateActive = () => {
      const currentNavHeight = navRef.current?.getBoundingClientRect().height ?? 0;
      setNavHeight(currentNavHeight);
      setStuck((sentinelRef.current?.getBoundingClientRect().top ?? 1) <= headerOffset());
      const marker = headerOffset() + currentNavHeight + 12;
      let current = items[0]?.id ?? '';
      for (const item of items) {
        const section = document.getElementById(item.id);
        if (!section) continue;
        if (section.getBoundingClientRect().top <= marker) current = item.id;
      }
      setActiveId(current);
    };

    updateActive();
    window.addEventListener('scroll', updateActive, { passive: true });
    window.addEventListener('resize', updateActive);
    return () => {
      window.removeEventListener('scroll', updateActive);
      window.removeEventListener('resize', updateActive);
    };
  }, [items]);

  useEffect(() => {
    const incoming = hash.replace('#', '');
    if (!incoming) return undefined;
    const sectionId = resolveId(incoming);
    const timeoutId = window.setTimeout(() => {
      const scrollTarget = document.getElementById(incoming) ? incoming : sectionId;
      if (document.getElementById(scrollTarget)) {
        scrollToId(scrollTarget);
        if (items.some((item) => item.id === sectionId)) setActiveId(sectionId);
      }
    }, 150);
    return () => window.clearTimeout(timeoutId);
  }, [hash, items]);

  return (
    <>
    <div ref={sentinelRef} className="cc-editorial-nav__sentinel" aria-hidden="true" />
    <nav ref={navRef} className={`cc-editorial-nav${stuck ? ' is-stuck' : ''}`} aria-label={ariaLabel}>
      <div className="cc-editorial-nav__inner">
        {items.map((item) => (
          <a
            key={item.id}
            href={`#${item.id}`}
            className={activeId === item.id ? 'is-active' : undefined}
            aria-current={activeId === item.id ? 'location' : undefined}
            onClick={(event) => {
              event.preventDefault();
              setActiveId(item.id);
              window.history.replaceState(null, '', `#${item.id}`);
              scrollToId(item.id);
            }}
          >
            {item.label}
          </a>
        ))}
      </div>
    </nav>
    {stuck ? <div className="cc-editorial-nav__spacer" style={{ height: navHeight }} aria-hidden="true" /> : null}
    </>
  );
}
