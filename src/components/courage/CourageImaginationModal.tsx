import React, { useEffect, useId, useRef } from 'react';
import { Link } from 'react-router-dom';
import { STORE_PATH } from '../../config/courageRoutes';
import '../../styles/imagination-modal.css';

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

type CourageImaginationModalProps = {
  open: boolean;
  onClose: () => void;
  imageSrc: string;
  imageSrcSet?: string;
  imageAlt: string;
  imageWidth: number;
  imageHeight: number;
};

export default function CourageImaginationModal({
  open,
  onClose,
  imageSrc,
  imageSrcSet,
  imageAlt,
  imageWidth,
  imageHeight,
}: CourageImaginationModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return undefined;

    previouslyFocused.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key !== 'Tab' || !dialogRef.current) return;

      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (element) => !element.hasAttribute('disabled') && element.tabIndex !== -1,
      );
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused.current?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="cc-imagination-modal" role="presentation" onClick={onClose}>
      <div
        ref={dialogRef}
        className="cc-imagination-modal__dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <button
          ref={closeRef}
          type="button"
          className="cc-imagination-modal__close"
          onClick={onClose}
          aria-label="Close"
        >
          ×
        </button>
        <div className="cc-imagination-modal__media">
          <img
            src={imageSrc}
            srcSet={imageSrcSet}
            sizes="(min-width: 768px) 48vw, 100vw"
            alt={imageAlt}
            width={imageWidth}
            height={imageHeight}
          />
        </div>
        <div className="cc-imagination-modal__copy">
          <p className="cc-brand-kicker cc-brand-kicker--ink">Behind the Imagination</p>
          <h2 id={titleId}>A World Beyond the Pages.</h2>
          <p>Caiden was never meant to live only inside a book.</p>
          <p>
            By bringing hand-drawn characters into real-world environments, we blur the line between imagination and
            everyday life. It&apos;s a surrealist approach to storytelling that allows Caiden to experience the same
            culture, friendships, interests and adventures as the children who discover his story.
          </p>
          <p>
            Inside the graphic novel, Caiden explores extraordinary worlds. Beyond the pages, he becomes part of ours.
          </p>
          <p>It&apos;s a reminder that imagination has no boundaries — and neither does courage.</p>
          <Link to={STORE_PATH} className="cc-brand-btn cc-imagination-modal__cta">
            Explore the Store
          </Link>
        </div>
      </div>
    </div>
  );
}
