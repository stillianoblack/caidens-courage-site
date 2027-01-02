import React, { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import CourageHeader from '../components/courage/CourageHeader';
import CourageFooter from '../components/courage/CourageFooter';
import EditorialSectionNav from '../components/courage/EditorialSectionNav';
import PublicPageSeo from '../components/courage/PublicPageSeo';
import CourageGalleryArtwork from '../components/courage/CourageGalleryArtwork';
import { COURAGE_CLUB_NAV } from '../config/courageClubNav';
import {
  courageGalleryCollectionFromSearch,
  courageGalleryCollectionPath,
  listDisplayableCourageGalleryArtwork,
  listPublishedCourageGalleryCollections,
} from '../config/courageGallery';
import { COURAGE_CLUB_GALLERY_PATH } from '../config/courageRoutes';
import { ENABLE_PUBLIC_ARCHITECTURE_PREVIEW } from '../config/publicArchitecturePreview';
import '../styles/academy-2027.css';
import '../styles/courage-club.css';
import '../styles/editorial-nav.css';
import '../styles/courage-gallery.css';

type GridDensity = 'editorial' | 'compact';

export default function CourageGalleryPage() {
  const location = useLocation();
  const [density, setDensity] = useState<GridDensity>('editorial');
  const collection = courageGalleryCollectionFromSearch(location.search);
  const collections = listPublishedCourageGalleryCollections();
  const artwork = useMemo(
    () => listDisplayableCourageGalleryArtwork(collection),
    [collection],
  );
  const showingPlaceholders = artwork.some((item) => item.publicationStatus === 'development-placeholder');
  const classroomLayout = artwork.some((item) => item.collection === 'classroom-creations');
  const gridClass = classroomLayout
    ? 'cc-gallery-grid cc-gallery-grid--classroom'
    : `cc-gallery-grid${density === 'compact' ? ' cc-gallery-grid--compact' : ''}`;

  return (
    <div className="cc-brand-2027 cc-courage-club cc-courage-gallery min-h-screen">
      <PublicPageSeo
        title="The Courage Gallery | Caiden's Courage"
        description="Every extraordinary mind sees the world differently. Discover the creativity of young artists bringing Courage to life."
        path={COURAGE_CLUB_GALLERY_PATH}
      />
      <CourageHeader />
      <main>
        <EditorialSectionNav
          items={[...COURAGE_CLUB_NAV]}
          ariaLabel="Courage Club collections"
          activeId="gallery"
          trailing={classroomLayout ? undefined : (
            <div className="cc-editorial-nav__density" role="group" aria-label="Grid density">
              <button
                type="button"
                className={density === 'editorial' ? 'is-active' : undefined}
                aria-pressed={density === 'editorial'}
                onClick={() => setDensity('editorial')}
              >
                3
              </button>
              <button
                type="button"
                className={density === 'compact' ? 'is-active' : undefined}
                aria-pressed={density === 'compact'}
                onClick={() => setDensity('compact')}
              >
                4
              </button>
            </div>
          )}
        />

        <section className="cc-gallery-intro" aria-labelledby="courage-gallery-page-heading">
          <p className="cc-brand-kicker cc-brand-kicker--ink">The Courage Gallery</p>
          <h1 id="courage-gallery-page-heading">A world of imagination.</h1>
          <p>Every extraordinary mind sees the world differently. Discover the creativity of young artists bringing Courage to life.</p>
          {ENABLE_PUBLIC_ARCHITECTURE_PREVIEW && showingPlaceholders ? (
            <p className="cc-gallery-dev-note">
              Development placeholders. Approved Season of Courage artwork and process photography will replace these frames.
            </p>
          ) : null}
        </section>

        {collections.length ? (
          <nav className="cc-gallery-collections" aria-label="Gallery collections">
            <Link
              to={courageGalleryCollectionPath('all')}
              className={collection === 'all' ? 'is-active' : undefined}
              aria-current={collection === 'all' ? 'page' : undefined}
            >
              All Artwork
            </Link>
            {collections.map((item) => (
              <Link
                key={item.id}
                to={courageGalleryCollectionPath(item.id)}
                className={collection === item.id ? 'is-active' : undefined}
                aria-current={collection === item.id ? 'page' : undefined}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        ) : null}

        <section className="cc-gallery-library" aria-label="Gallery artwork">
          {artwork.length ? (
            <div className={gridClass}>
              {artwork.map((item) => (
                <CourageGalleryArtwork key={item.id} artwork={item} showTitle />
              ))}
            </div>
          ) : (
            <p className="cc-gallery-empty">Approved gallery artwork will appear here after publication review.</p>
          )}
        </section>
      </main>
      <CourageFooter navy />
    </div>
  );
}
