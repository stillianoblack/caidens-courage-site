import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

export type EditorialSectionNavItem = {
  id: string;
  label: string;
  to?: string;
  href?: string;
};

type EditorialSectionNavProps = {
  items: EditorialSectionNavItem[];
  ariaLabel: string;
  activeId?: string;
  aliases?: Record<string, string>;
  trailing?: React.ReactNode;
  onSelect?: (id: string) => void;
};

function headerOffset() {
  const header = document.querySelector('.cc-brand-header');
  return header ? header.getBoundingClientRect().height : 64;
}

export default function EditorialSectionNav({
  items,
  ariaLabel,
  activeId,
  aliases = {},
  trailing,
  onSelect,
}: EditorialSectionNavProps) {
  const navRef = useRef<HTMLElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const { hash, pathname } = useLocation();
  const [internalActiveId, setInternalActiveId] = useState(activeId ?? items[0]?.id ?? '');
  const [stuck, setStuck] = useState(false);
  const [navHeight, setNavHeight] = useState(0);
  const routeDriven = items.some((item) => Boolean(item.to));

  const resolveId = React.useCallback((value: string) => aliases[value] ?? value, [aliases]);
  const currentId = activeId ?? internalActiveId;

  const scrollToId = (id: string) => {
    const target = document.getElementById(id);
    if (!target) return;
    const currentNavHeight = navRef.current?.getBoundingClientRect().height ?? 0;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const top = target.getBoundingClientRect().top + window.scrollY - headerOffset() - currentNavHeight;
    window.scrollTo({ top, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  };

  useEffect(() => {
    if (activeId) setInternalActiveId(activeId);
  }, [activeId]);

  useEffect(() => {
    const updateActive = () => {
      const currentNavHeight = navRef.current?.getBoundingClientRect().height ?? 0;
      setNavHeight(currentNavHeight);
      setStuck((sentinelRef.current?.getBoundingClientRect().top ?? 1) <= headerOffset());
      if (routeDriven || activeId) return;
      const marker = headerOffset() + currentNavHeight + 12;
      let current = items[0]?.id ?? '';
      for (const item of items) {
        const section = document.getElementById(item.id);
        if (!section) continue;
        if (section.getBoundingClientRect().top <= marker) current = item.id;
      }
      setInternalActiveId(current);
    };

    updateActive();
    window.addEventListener('scroll', updateActive, { passive: true });
    window.addEventListener('resize', updateActive);
    return () => {
      window.removeEventListener('scroll', updateActive);
      window.removeEventListener('resize', updateActive);
    };
  }, [activeId, items, routeDriven]);

  useEffect(() => {
    if (routeDriven) return undefined;
    const incoming = hash.replace('#', '');
    if (!incoming) return undefined;
    const sectionId = resolveId(incoming);
    const timeoutId = window.setTimeout(() => {
      const scrollTarget = document.getElementById(incoming) ? incoming : sectionId;
      if (document.getElementById(scrollTarget)) {
        scrollToId(scrollTarget);
        if (items.some((item) => item.id === sectionId)) setInternalActiveId(sectionId);
      }
    }, 150);
    return () => window.clearTimeout(timeoutId);
  }, [hash, items, resolveId, routeDriven]);

  const moveFocus = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft' && event.key !== 'Home' && event.key !== 'End') {
      return;
    }
    const links = Array.from(
      navRef.current?.querySelectorAll<HTMLElement>('.cc-editorial-nav__link, .cc-editorial-nav__action') ?? [],
    );
    if (!links.length) return;
    const index = links.indexOf(document.activeElement as HTMLElement);
    if (index < 0) return;
    event.preventDefault();
    const nextIndex =
      event.key === 'Home' ? 0
        : event.key === 'End' ? links.length - 1
          : event.key === 'ArrowRight' ? (index + 1) % links.length
            : (index - 1 + links.length) % links.length;
    links[nextIndex]?.focus();
  };

  return (
    <>
      <div ref={sentinelRef} className="cc-editorial-nav__sentinel" aria-hidden="true" />
      <nav
        ref={navRef}
        className={`cc-editorial-nav${stuck ? ' is-stuck' : ''}`}
        aria-label={ariaLabel}
        onKeyDown={moveFocus}
      >
        <div className="cc-editorial-nav__inner">
          <div className="cc-editorial-nav__links">
            {items.map((item) => {
              const isActive = currentId === item.id;
              const className = `cc-editorial-nav__link${isActive ? ' is-active' : ''}`;
              if (item.to) {
                return (
                  <Link
                    key={item.id}
                    to={item.to}
                    className={className}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    {item.label}
                  </Link>
                );
              }
              const href = item.href ?? `#${item.id}`;
              return (
                <a
                  key={item.id}
                  href={href}
                  className={className}
                  aria-current={isActive ? 'location' : undefined}
                  onClick={(event) => {
                    event.preventDefault();
                    setInternalActiveId(item.id);
                    onSelect?.(item.id);
                    const nextHash = href.includes('#') ? href.slice(href.indexOf('#')) : `#${item.id}`;
                    window.history.replaceState(null, '', `${pathname}${window.location.search}${nextHash}`);
                    scrollToId(item.id);
                  }}
                >
                  {item.label}
                </a>
              );
            })}
          </div>
          {trailing ? <div className="cc-editorial-nav__trailing">{trailing}</div> : null}
        </div>
      </nav>
      {stuck ? <div className="cc-editorial-nav__spacer" style={{ height: navHeight }} aria-hidden="true" /> : null}
    </>
  );
}
