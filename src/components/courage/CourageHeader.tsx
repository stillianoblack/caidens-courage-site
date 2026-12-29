import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { COURAGE_LOGO_SRC } from '../../config/courageNav';
import {
  PORTAL_PATH,
  SCHOOLS_PATH,
  STORY_BOOKS_PATH,
  STORY_PATH,
} from '../../config/courageRoutes';

const PRIMARY_NAV = [
  { label: 'Home', to: '/', end: true },
  { label: 'Store', to: STORY_BOOKS_PATH },
  { label: 'Academy', to: SCHOOLS_PATH },
  { label: 'Story', to: STORY_PATH },
] as const;

export default function CourageHeader() {
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    if (!menuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [menuOpen]);

  const closeMenu = () => setMenuOpen(false);

  return (
    <header className="cc-brand-header sticky top-0 z-50 w-full" aria-label="Caiden's Courage header">
      <div className="cc-brand-header__inner">
        <Link to="/" className="cc-brand-header__logo" aria-label="Caiden's Courage home">
          <img src={COURAGE_LOGO_SRC} alt="Caiden's Courage" decoding="async" />
        </Link>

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
          <NavLink to={PORTAL_PATH} className="cc-brand-header__account">
            Account
          </NavLink>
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
  );
}
