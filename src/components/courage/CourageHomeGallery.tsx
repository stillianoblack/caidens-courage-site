import React from 'react';
import { Link } from 'react-router-dom';
import CourageGalleryArtwork from './CourageGalleryArtwork';
import { COURAGE_CLUB_GALLERY_PATH } from '../../config/courageRoutes';
import { listFeaturedCourageGalleryArtwork } from '../../config/courageGallery';
import '../../styles/courage-gallery.css';

export default function CourageHomeGallery() {
  const featured = listFeaturedCourageGalleryArtwork(2);

  return (
    <section className="cc-brand-gallery" aria-labelledby="courage-gallery-heading">
      <div className="cc-brand-gallery__inner">
        <div className="cc-brand-gallery__copy">
          <p className="cc-brand-kicker cc-brand-kicker--ink">The Courage Gallery</p>
          <h2 id="courage-gallery-heading">
            Extraordinary minds.
            <br />
            Endless imagination.
          </h2>
          <p>Celebrating the young minds bringing our world to life.</p>
          <Link to={COURAGE_CLUB_GALLERY_PATH} className="cc-brand-link">
            Explore the Gallery
          </Link>
        </div>
        {featured.map((artwork) => (
          <CourageGalleryArtwork key={artwork.id} artwork={artwork} />
        ))}
      </div>
    </section>
  );
}
