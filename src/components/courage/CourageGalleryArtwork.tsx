import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { CourageGalleryArtwork as CourageGalleryArtworkEntry } from '../../config/courageGallery';
import { courageGalleryArtworkPath } from '../../config/courageGallery';

function useHoverCapable() {
  const [hoverCapable, setHoverCapable] = useState(false);

  useEffect(() => {
    const media = window.matchMedia?.('(hover: hover) and (pointer: fine)');
    if (!media) return undefined;
    const update = () => setHoverCapable(Boolean(media.matches));
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  return hoverCapable;
}

export default function CourageGalleryArtwork({
  artwork,
  showTitle = false,
}: {
  artwork: CourageGalleryArtworkEntry;
  showTitle?: boolean;
}) {
  const hoverCapable = useHoverCapable();
  const [hoverReady, setHoverReady] = useState(false);
  const processImage = artwork.processImage;

  const prepareHover = () => {
    if (hoverCapable && processImage) setHoverReady(true);
  };

  return (
    <Link
      to={courageGalleryArtworkPath(artwork.id)}
      className={`cc-gallery-card${processImage ? '' : ' cc-gallery-card--scale'}`}
      aria-label={
        artwork.caption
          ? `${artwork.title}, ${artwork.caption}, artwork ${artwork.displayOrder}`
          : artwork.title
      }
      onMouseEnter={prepareHover}
      onFocus={prepareHover}
    >
      <span className="cc-gallery-card__media">
        <img
          className="cc-gallery-card__image"
          src={artwork.defaultImage.src}
          srcSet={artwork.defaultImage.srcSet}
          sizes={artwork.defaultImage.sizes}
          alt={artwork.defaultImage.alt}
          width={artwork.defaultImage.width}
          height={artwork.defaultImage.height}
          loading="lazy"
          decoding="async"
        />
        {hoverCapable && hoverReady && processImage ? (
          <img
            className="cc-gallery-card__image cc-gallery-card__image--hover"
            src={processImage.src}
            srcSet={processImage.srcSet}
            sizes={processImage.sizes}
            alt=""
            aria-hidden="true"
            width={processImage.width}
            height={processImage.height}
            loading="lazy"
            decoding="async"
          />
        ) : null}
      </span>
      {showTitle ? (
        artwork.caption ? (
          <span className="cc-gallery-card__caption">
            <span className="cc-gallery-card__title">{artwork.title}</span>
            <span className="cc-gallery-card__collection">{artwork.caption}</span>
          </span>
        ) : (
          <span className="cc-gallery-card__title">{artwork.title}</span>
        )
      ) : null}
    </Link>
  );
}
