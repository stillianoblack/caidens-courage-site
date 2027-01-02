import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import CourageHeader from '../components/courage/CourageHeader';
import CourageFooter from '../components/courage/CourageFooter';
import EditorialSectionNav from '../components/courage/EditorialSectionNav';
import PublicPageSeo from '../components/courage/PublicPageSeo';
import { COURAGE_CLUB_NAV } from '../config/courageClubNav';
import {
  courageGalleryArtworkPath,
  getDisplayableCourageGalleryArtwork,
} from '../config/courageGallery';
import { COURAGE_CLUB_GALLERY_PATH } from '../config/courageRoutes';
import '../styles/academy-2027.css';
import '../styles/courage-club.css';
import '../styles/editorial-nav.css';
import '../styles/courage-gallery.css';

export default function CourageGalleryArtworkPage() {
  const { artworkId } = useParams();
  const artwork = artworkId ? getDisplayableCourageGalleryArtwork(artworkId) : undefined;
  const [showProcess, setShowProcess] = useState(false);
  const image = showProcess && artwork?.processImage ? artwork.processImage : artwork?.defaultImage;

  if (!artwork || !image) {
    return (
      <div className="cc-brand-2027 cc-courage-club cc-courage-gallery min-h-screen">
        <CourageHeader />
        <main className="cc-gallery-intro">
          <h1>This gallery entry is not available.</h1>
          <Link to={COURAGE_CLUB_GALLERY_PATH} className="cc-brand-link">
            Return to the Gallery
          </Link>
        </main>
        <CourageFooter navy />
      </div>
    );
  }

  return (
    <div className="cc-brand-2027 cc-courage-club cc-courage-gallery min-h-screen">
      <PublicPageSeo
        title={`${artwork.title} | The Courage Gallery`}
        description={artwork.defaultImage.alt}
        path={courageGalleryArtworkPath(artwork.id)}
      />
      <CourageHeader />
      <main>
        <EditorialSectionNav
          items={[...COURAGE_CLUB_NAV]}
          ariaLabel="Courage Club collections"
          activeId="gallery"
        />
        <article className="cc-gallery-entry">
          <img
            src={image.src}
            srcSet={image.srcSet}
            sizes={image.sizes || '(max-width: 900px) 92vw, 720px'}
            alt={image.alt}
            width={image.width}
            height={image.height}
            loading="lazy"
            decoding="async"
          />
          <h1>{artwork.title}</h1>
          {artwork.caption ? <p>{artwork.caption}</p> : null}
          {artwork.attribution ? <p>{artwork.attribution}</p> : null}
          {artwork.processImage ? (
            <button
              type="button"
              className="cc-gallery-process-toggle"
              aria-pressed={showProcess}
              onClick={() => setShowProcess((current) => !current)}
            >
              {showProcess ? 'View completed artwork' : 'View creative process'}
            </button>
          ) : null}
          <Link to={COURAGE_CLUB_GALLERY_PATH} className="cc-brand-link">
            Back to the Gallery
          </Link>
        </article>
      </main>
      <CourageFooter navy />
    </div>
  );
}
