import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { PilotAccessProvider } from '../../components/courage/PilotAccessProvider';
import CourageHomeGallery from '../../components/courage/CourageHomeGallery';
import CourageClubPage from '../../pages/CourageClubPage';
import CourageGalleryPage from '../../pages/CourageGalleryPage';
import CourageGalleryArtworkPage from '../../pages/CourageGalleryArtworkPage';
import CourageFooter from '../../components/courage/CourageFooter';
import {
  COURAGE_GALLERY_ARTWORK,
  getDisplayableCourageGalleryArtwork,
  listDisplayableCourageGalleryArtwork,
  listFeaturedCourageGalleryArtwork,
  listPublishedCourageGalleryCollections,
} from '../../config/courageGallery';
import fs from 'fs';
import path from 'path';

function renderGallery(route = '/courage-club/gallery') {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <PilotAccessProvider>
        <Routes>
          <Route path="/courage-club" element={<CourageClubPage />} />
          <Route path="/courage-club/gallery" element={<CourageGalleryPage />} />
          <Route path="/courage-club/gallery/:artworkId" element={<CourageGalleryArtworkPage />} />
        </Routes>
      </PilotAccessProvider>
    </MemoryRouter>,
  );
}

describe('courage gallery', () => {
  test('keeps the public catalog separate from private student gallery records', () => {
    const galleryConfig = fs.readFileSync(path.join(process.cwd(), 'src/config/courageGallery.ts'), 'utf8');
    const galleryPage = fs.readFileSync(path.join(process.cwd(), 'src/pages/CourageGalleryPage.tsx'), 'utf8');
    const home = fs.readFileSync(path.join(process.cwd(), 'src/pages/Home.tsx'), 'utf8');

    expect(galleryConfig).not.toContain('studentGallery');
    expect(galleryConfig).not.toContain('/images/gallery/');
    expect(galleryPage).not.toContain('fetchCommunityGalleryItems');
    expect(galleryPage).not.toContain('student_gallery');
    expect(home.indexOf('cc-brand-characters')).toBeLessThan(home.indexOf('<CourageHomeGallery />'));
    expect(home.indexOf('<CourageHomeGallery />')).toBeLessThan(home.indexOf('cc-brand-club'));
    expect(COURAGE_GALLERY_ARTWORK.every((artwork) => !artwork.defaultImage.src.includes('/images/gallery/'))).toBe(true);
    expect(COURAGE_GALLERY_ARTWORK.every((artwork) => artwork.publicationStatus !== 'approved' || artwork.published)).toBe(true);
  });

  test('shows only displayable collections and the supplied Season of Courage artwork', () => {
    expect(listPublishedCourageGalleryCollections().map((collection) => collection.id)).toEqual([
      'season-of-courage',
    ]);
    expect(listFeaturedCourageGalleryArtwork()).toHaveLength(2);
    expect(listFeaturedCourageGalleryArtwork().every((artwork) => artwork.collection === 'season-of-courage')).toBe(true);
    expect(listDisplayableCourageGalleryArtwork('season-of-courage')).toHaveLength(2);
    expect(listDisplayableCourageGalleryArtwork('classroom-creations')).toHaveLength(0);
    expect(getDisplayableCourageGalleryArtwork('classroom-miranda-coloring-1')).toBeUndefined();
    expect(getDisplayableCourageGalleryArtwork('season-courage-coloring-1')?.defaultImage.src).toContain(
      'caiden_seasoncourage_coloring_1_800.webp',
    );
    expect(getDisplayableCourageGalleryArtwork('season-courage-coloring-1')?.defaultImage.srcSet).toContain('480w');
    expect(getDisplayableCourageGalleryArtwork('season-courage-coloring-1')?.processImage?.src).toContain(
      'caiden_seasoncourage_coloring_1_hover_800.webp',
    );
    expect(getDisplayableCourageGalleryArtwork('season-courage-coloring-2')?.processImage?.src).toContain(
      'caiden_seasoncourage_coloring_2_hover_800.webp',
    );
    expect(getDisplayableCourageGalleryArtwork('private-student-record')).toBeUndefined();
    expect(
      COURAGE_GALLERY_ARTWORK
        .filter((artwork) => artwork.collection !== 'classroom-creations')
        .every((artwork) => artwork.publicationStatus === 'approved' && artwork.published),
    ).toBe(true);
    expect(
      COURAGE_GALLERY_ARTWORK
        .filter((artwork) => artwork.collection === 'classroom-creations')
        .every((artwork) => artwork.publicationStatus === 'pending' && artwork.published === false),
    ).toBe(true);
  });

  test('places the homepage gallery between characters and the Courage Club invitation', () => {
    render(
      <MemoryRouter>
        <PilotAccessProvider>
          <CourageHomeGallery />
        </PilotAccessProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText('The Courage Gallery')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Extraordinary minds/ })).toBeInTheDocument();
    expect(screen.getByText('Celebrating the young minds bringing our world to life.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Explore the Gallery' })).toHaveAttribute('href', '/courage-club/gallery');
    expect(screen.getByRole('link', { name: 'Season of Courage coloring 01' })).toHaveAttribute(
      'href',
      '/courage-club/gallery/season-courage-coloring-1',
    );
    expect(screen.getByRole('link', { name: 'Season of Courage coloring 02' })).toHaveAttribute(
      'href',
      '/courage-club/gallery/season-courage-coloring-2',
    );
    expect(screen.queryByText('Marina')).not.toBeInTheDocument();
    expect(screen.queryByText('Miranda')).not.toBeInTheDocument();
    expect(screen.queryByText('Age 8')).not.toBeInTheDocument();
    expect(screen.queryByText(/Development placeholder/)).not.toBeInTheDocument();
  });

  test('presents the dedicated gallery, collection navigation, and density controls', () => {
    renderGallery('/courage-club/gallery');

    expect(screen.getByRole('heading', { level: 1, name: 'A world of imagination.' })).toBeInTheDocument();
    expect(screen.getByText('Every extraordinary mind sees the world differently. Discover the creativity of young artists bringing Courage to life.')).toBeInTheDocument();
    const clubNav = screen.getByRole('navigation', { name: 'Courage Club collections' });
    expect(within(clubNav).getByRole('link', { name: 'Gallery' })).toHaveAttribute('href', '/courage-club/gallery');
    expect(within(clubNav).getByRole('link', { name: 'Create' })).toHaveAttribute('href', '/courage-club#create');
    expect(within(clubNav).getByRole('link', { name: 'Wallpapers' })).toHaveAttribute('href', '/courage-club?type=wallpaper');
    const collections = screen.getByRole('navigation', { name: 'Gallery collections' });
    expect(within(collections).getByRole('link', { name: 'All Artwork' })).toHaveAttribute('href', '/courage-club/gallery');
    expect(within(collections).getByRole('link', { name: 'Season of Courage' })).toHaveAttribute(
      'href',
      '/courage-club/gallery?collection=season-of-courage',
    );
    expect(within(collections).queryByRole('link', { name: 'Classroom Collection' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Development placeholders/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Season of Courage coloring 01' })).toBeInTheDocument();
    expect(screen.queryByText('Classroom Collection')).not.toBeInTheDocument();
    expect(screen.queryByText('Miranda')).not.toBeInTheDocument();
    expect(screen.queryByText('Age 8')).not.toBeInTheDocument();
  });

  test('keeps Season of Courage density controls and leaves unpublished classroom artwork hidden', () => {
    renderGallery('/courage-club/gallery?collection=season-of-courage');
    fireEvent.click(screen.getByRole('button', { name: '4' }));
    expect(document.querySelector('.cc-gallery-grid--compact')).toBeTruthy();

    renderGallery('/courage-club/gallery?collection=classroom-creations');
    expect(screen.queryByRole('link', { name: 'Miranda, Classroom Collection, artwork 3' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'B-4, Classroom Collection, artwork 10' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Season of Courage coloring 01' }).length).toBeGreaterThan(0);
  });

  test('opens a larger artwork view with an accessible process-photo control', () => {
    renderGallery('/courage-club/gallery/season-courage-coloring-1');

    expect(screen.getByRole('heading', { level: 1, name: 'Season of Courage coloring 01' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'View creative process' }));
    expect(screen.getByRole('button', { name: 'View completed artwork' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByAltText(/A child coloring a Season of Courage page/)).toBeInTheDocument();
  });

  test('adds Gallery to Courage Club navigation and the Kids footer column', () => {
    render(
      <MemoryRouter initialEntries={['/courage-club']}>
        <PilotAccessProvider>
          <CourageClubPage />
        </PilotAccessProvider>
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Gallery' })).toHaveAttribute('href', '/courage-club/gallery');

    const footer = render(
      <MemoryRouter>
        <PilotAccessProvider>
          <CourageFooter navy />
        </PilotAccessProvider>
      </MemoryRouter>,
    );
    expect(within(footer.container).getByRole('link', { name: 'The Courage Gallery' })).toHaveAttribute(
      'href',
      '/courage-club/gallery',
    );
  });
});
