import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  ACADEMY_PATH,
  PORTAL_PATH,
  SCHOOLS_PATH,
  STORY_BOOKS_PATH,
  STORY_PATH,
} from '../../config/courageRoutes';
import { ENABLE_PUBLIC_ARCHITECTURE_PREVIEW } from '../../config/publicArchitecturePreview';
import {
  COURAGE_CC_ICON_SRC,
  COURAGE_WORDMARK_WHITE_SRC,
} from '../../design-system/brand/brandLogos';

const PRIMARY_NAV = [
  { label: 'Home', to: '/', end: true },
  { label: 'Store', to: STORY_BOOKS_PATH },
  { label: 'Academy', to: ENABLE_PUBLIC_ARCHITECTURE_PREVIEW ? ACADEMY_PATH : SCHOOLS_PATH },
  { label: 'Story', to: STORY_PATH },
] as const;

export default function CourageHeader() {
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const overHero = location.pathname === '/';

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    if (!menuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const closeMenu = () => setMenuOpen(false);
  const solid = !overHero || scrolled || menuOpen;
  const headerClass = [
    'cc-brand-header',
    'z-50 w-full',
    overHero ? 'cc-brand-header--over-hero' : '',
    solid ? 'cc-brand-header--solid' : 'cc-brand-header--transparent',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <>
    <header className={headerClass} aria-label="Caiden's Courage header">
      <div className="cc-brand-header__inner">
        <div className="cc-brand-header__start">
          <nav className="cc-brand-header__nav" aria-label="Caiden's Courage navigation">
            {PRIMARY_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={'end' in item ? item.end : false}
                className="cc-brand-header__link"
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <button
            type="button"
            className="cc-brand-header__menu"
            aria-expanded={menuOpen}
            aria-controls="courage-mobile-nav"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span className="sr-only">{menuOpen ? 'Close menu' : 'Open menu'}</span>
            {menuOpen ? (
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            )}
          </button>
        </div>

        <Link to="/" className="cc-brand-header__logo" aria-label="Caiden's Courage home">
          <img
            className="cc-brand-header__wordmark"
            src={COURAGE_WORDMARK_WHITE_SRC}
            alt="Caiden's Courage"
            decoding="async"
          />
          <img
            className="cc-brand-header__icon"
            src={COURAGE_CC_ICON_SRC}
            alt=""
            decoding="async"
          />
        </Link>

        <div className="cc-brand-header__end">
          <NavLink to={PORTAL_PATH} className="cc-brand-header__account">
            Account
          </NavLink>
        </div>
      </div>

      {menuOpen ? (
        <nav
          id="courage-mobile-nav"
          className="cc-brand-header__mobile"
          aria-label="Caiden's Courage mobile navigation"
        >
          <div className="cc-brand-header__mobile-list">
            {PRIMARY_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={'end' in item ? item.end : false}
                onClick={closeMenu}
              >
                {item.label}
              </NavLink>
            ))}
            <NavLink to={PORTAL_PATH} onClick={closeMenu}>
              Account
            </NavLink>
          </div>
        </nav>
      ) : null}
    </header>
    {overHero ? null : <div className="cc-brand-header__spacer" aria-hidden="true" />}
    </>
  );
}
