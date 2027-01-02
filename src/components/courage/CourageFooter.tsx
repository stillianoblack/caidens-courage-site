import React from 'react';
import { Link } from 'react-router-dom';
import { COURAGE_WORDMARK_WHITE_SRC } from '../../design-system/brand/brandLogos';
import {
  BMC_COLORING_PATH,
  BMC_RESET_TOOLS_PATH,
  BRAVE_MIND_CLUB_PATH,
  COURAGE_CLUB_GALLERY_PATH,
  COURAGE_CLUB_PATH,
  FOCUS_FLAME_LAB_PATH,
  PARENTS_PATH,
  STORE_PATH,
  SUPPORT_PATH,
  STORY_CHARACTERS_INTRO_PATH,
  STORY_PATH,
  TEACHERS_PATH,
  CAMPS_PATH,
  SCHOOLS_PATH,
} from '../../config/courageRoutes';
import FooterLinkItem from './FooterLinkItem';
import { ENABLE_PUBLIC_ARCHITECTURE_PREVIEW } from '../../config/publicArchitecturePreview';

type FooterLink = {
  label: string;
  href: string;
  external?: boolean;
  pilotInterest?: 'focus_flame_lab' | 'b4_tools' | 'general_pilot';
};

type FooterColumn = {
  title: string;
  links: FooterLink[];
};

const FOOTER_COLUMNS: FooterColumn[] = [
  {
    title: 'Story',
    links: [
      { label: 'Caiden Vale', href: STORY_PATH },
      { label: 'Books', href: STORE_PATH },
      { label: 'Characters', href: STORY_CHARACTERS_INTRO_PATH },
    ],
  },
  {
    title: 'Kids',
    links: [
      { label: ENABLE_PUBLIC_ARCHITECTURE_PREVIEW ? 'Courage Club' : 'Brave Mind Club', href: ENABLE_PUBLIC_ARCHITECTURE_PREVIEW ? COURAGE_CLUB_PATH : BRAVE_MIND_CLUB_PATH },
      ...(ENABLE_PUBLIC_ARCHITECTURE_PREVIEW
        ? [{ label: 'The Courage Gallery', href: COURAGE_CLUB_GALLERY_PATH }]
        : []),
      {
        label: 'Focus Flame Adventures',
        href: FOCUS_FLAME_LAB_PATH,
        pilotInterest: 'focus_flame_lab',
      },
      {
        label: 'B-4 Focus Tools',
        href: BMC_RESET_TOOLS_PATH,
        pilotInterest: 'b4_tools',
      },
      { label: 'Coloring Pages', href: BMC_COLORING_PATH },
    ],
  },
  {
    title: 'Educators',
    links: [
      { label: 'Parents', href: PARENTS_PATH },
      { label: 'Teachers', href: TEACHERS_PATH },
      { label: 'Camps', href: CAMPS_PATH },
      { label: 'Schools & Districts', href: SCHOOLS_PATH },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About', href: '/about' },
      { label: 'The Courage Fund', href: SUPPORT_PATH },
      { label: 'Contact', href: '/contact' },
      { label: 'Privacy Policy', href: '/privacy' },
      { label: 'Terms of Service', href: '/terms' },
    ],
  },
];

const FOOTER_SIGNATURE_SRC = '/images/caidenscourage/Heros/footer.webp';
const FOOTER_SIGNATURE_SRCSET = [
  '/images/caidenscourage/Heros/footer_960.webp 960w',
  '/images/caidenscourage/Heros/footer_1440.webp 1440w',
  '/images/caidenscourage/Heros/footer_1920.webp 1920w',
  `${FOOTER_SIGNATURE_SRC} 2800w`,
].join(', ');
const FOOTER_VECTOR_SRC = '/images/caidenscourage/Heros/bluecourage_gold.svg';

export default function CourageFooter({ navy = false }: { navy?: boolean }) {
  return (
    <footer className={`cc-brand-footer${navy ? ' cc-brand-footer--navy' : ''}`}>
      <div className="cc-brand-footer__nav">
        <div className="cc-brand-footer__inner">
          <div className="cc-brand-footer__brand">
            <Link
              to="/"
              className="courageFooterLogoLink inline-flex rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-golden-500/60"
              aria-label="Caiden's Courage home"
            >
              <img
                className="cc-brand-footer__wordmark"
                src={COURAGE_WORDMARK_WHITE_SRC}
                alt=""
              />
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-2 md:grid-cols-4 lg:gap-12">
            {FOOTER_COLUMNS.map((column) => (
              <div key={column.title}>
                <h3>{column.title}</h3>
                <ul className="mt-4 space-y-2.5">
                  {column.links.map((link) => (
                    <li key={link.label}>
                      <FooterLinkItem link={link} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <p className="cc-brand-footer__legal">
            © {new Date().getFullYear()} The Focus Engine, LLC. All rights reserved.
          </p>
        </div>
      </div>
      <div className="cc-brand-footer__close">
        {navy ? (
          <img
            className="cc-brand-footer__signature cc-brand-footer__signature--vector"
            src={FOOTER_VECTOR_SRC}
            alt=""
            width={3260}
            height={1091}
            loading="lazy"
            decoding="async"
          />
        ) : (
          <img
            className="cc-brand-footer__signature"
            src={FOOTER_SIGNATURE_SRC}
            srcSet={FOOTER_SIGNATURE_SRCSET}
            sizes="100vw"
            alt=""
            width={2800}
            height={786}
            loading="lazy"
            decoding="async"
          />
        )}
      </div>
    </footer>
  );
}
